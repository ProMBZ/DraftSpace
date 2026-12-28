import { marked, type Token, type Tokens } from 'marked';
import type { TiptapDocument, TiptapMark, TiptapNode } from '../types/domain.ts';
import { getFileExtension } from './validation.ts';

/**
 * Derives a clean document title from an uploaded filename or first heading.
 */
export function deriveTitleFromFilename(filename: string): string {
  const base = filename
    .replace(/[/\\]/g, '')
    .replace(/\.(md|markdown|txt)$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!base) return 'Imported Document';
  return base.slice(0, 140);
}

/**
 * Converts inline marked tokens into safe Tiptap text nodes with marks.
 * Uses pure token traversal — never parses or injects raw HTML.
 */
function convertInlineTokens(tokens: Token[] | undefined, activeMarks: TiptapMark[] = []): TiptapNode[] {
  if (!tokens || tokens.length === 0) return [];

  const nodes: TiptapNode[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case 'text': {
        const textToken = token as Tokens.Text;
        if (textToken.tokens && textToken.tokens.length > 0) {
          nodes.push(...convertInlineTokens(textToken.tokens, activeMarks));
        } else if (textToken.text) {
          pushTextNode(nodes, textToken.text, activeMarks);
        }
        break;
      }
      case 'escape': {
        const esc = token as Tokens.Escape;
        if (esc.text) pushTextNode(nodes, esc.text, activeMarks);
        break;
      }
      case 'strong': {
        const strong = token as Tokens.Strong;
        nodes.push(...convertInlineTokens(strong.tokens, [...activeMarks, { type: 'bold' }]));
        break;
      }
      case 'em': {
        const em = token as Tokens.Em;
        nodes.push(...convertInlineTokens(em.tokens, [...activeMarks, { type: 'italic' }]));
        break;
      }
      case 'del': {
        const del = token as Tokens.Del;
        nodes.push(...convertInlineTokens(del.tokens, [...activeMarks, { type: 'strike' }]));
        break;
      }
      case 'codespan': {
        const code = token as Tokens.Codespan;
        if (code.text) {
          pushTextNode(nodes, code.text, [...activeMarks, { type: 'code' }]);
        }
        break;
      }
      case 'br': {
        nodes.push({ type: 'hardBreak' });
        break;
      }
      case 'link': {
        const link = token as Tokens.Link;
        // Render link text safely as text without executing arbitrary URL schemes
        if (link.tokens && link.tokens.length > 0) {
          nodes.push(...convertInlineTokens(link.tokens, activeMarks));
        } else if (link.text) {
          pushTextNode(nodes, link.text, activeMarks);
        }
        break;
      }
      default: {
        const raw = 'text' in token && typeof token.text === 'string' ? token.text : token.raw;
        if (raw) {
          pushTextNode(nodes, raw, activeMarks);
        }
        break;
      }
    }
  }

  return nodes;
}

function pushTextNode(target: TiptapNode[], text: string, marks: TiptapMark[]) {
  if (!text) return;
  const node: TiptapNode = { type: 'text', text };
  if (marks.length > 0) {
    // Deduplicate marks by type
    const seen = new Set<string>();
    const uniqueMarks: TiptapMark[] = [];
    for (const mark of marks) {
      if (!seen.has(mark.type)) {
        seen.add(mark.type);
        uniqueMarks.push(mark);
      }
    }
    node.marks = uniqueMarks;
  }
  target.push(node);
}

function convertBlockTokens(tokens: Token[]): TiptapNode[] {
  const blocks: TiptapNode[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case 'space':
        break;
      case 'heading': {
        const heading = token as Tokens.Heading;
        const level = Math.min(Math.max(heading.depth, 1), 2);
        const content = convertInlineTokens(heading.tokens);
        blocks.push({
          type: 'heading',
          attrs: { level },
          content: content.length > 0 ? content : undefined,
        });
        break;
      }
      case 'paragraph': {
        const paragraph = token as Tokens.Paragraph;
        const content = convertInlineTokens(paragraph.tokens);
        if (content.length > 0) {
          blocks.push({ type: 'paragraph', content });
        }
        break;
      }
      case 'list': {
        const list = token as Tokens.List;
        const listType = list.ordered ? 'orderedList' : 'bulletList';
        const items: TiptapNode[] = [];

        for (const item of list.items) {
          const itemBlocks = convertListItem(item);
          if (itemBlocks.length > 0) {
            items.push({
              type: 'listItem',
              content: itemBlocks,
            });
          }
        }

        if (items.length > 0) {
          blocks.push({
            type: listType,
            attrs: list.ordered && typeof list.start === 'number' && list.start !== 1
              ? { start: list.start }
              : undefined,
            content: items,
          });
        }
        break;
      }
      case 'blockquote': {
        const quote = token as Tokens.Blockquote;
        const inner = convertBlockTokens(quote.tokens);
        if (inner.length > 0) {
          blocks.push({
            type: 'blockquote',
            content: inner,
          });
        }
        break;
      }
      case 'code': {
        const code = token as Tokens.Code;
        blocks.push({
          type: 'codeBlock',
          attrs: code.lang ? { language: code.lang } : undefined,
          content: code.text ? [{ type: 'text', text: code.text }] : undefined,
        });
        break;
      }
      case 'hr': {
        blocks.push({ type: 'horizontalRule' });
        break;
      }
      case 'text': {
        const textToken = token as Tokens.Text;
        const content = textToken.tokens
          ? convertInlineTokens(textToken.tokens)
          : textToken.text
            ? [{ type: 'text', text: textToken.text }]
            : [];
        if (content.length > 0) {
          blocks.push({ type: 'paragraph', content });
        }
        break;
      }
      default: {
        if ('text' in token && typeof token.text === 'string' && token.text.trim()) {
          blocks.push({
            type: 'paragraph',
            content: [{ type: 'text', text: token.text.trim() }],
          });
        }
        break;
      }
    }
  }

  return blocks;
}

function convertListItem(item: Tokens.ListItem): TiptapNode[] {
  const blocks = convertBlockTokens(item.tokens);
  if (blocks.length === 0) {
    return [{ type: 'paragraph' }];
  }
  // Tiptap listItems must start with a block like paragraph
  if (blocks[0].type !== 'paragraph' && blocks[0].type !== 'heading') {
    return [{ type: 'paragraph', content: [{ type: 'text', text: item.text.split('\n')[0] || '' }] }, ...blocks];
  }
  return blocks;
}

/**
 * Converts Markdown content into a safe, structured Tiptap JSON document.
 */
export function markdownToTiptap(markdown: string): TiptapDocument {
  const normalized = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const tokens = marked.lexer(normalized, { gfm: true, breaks: false });
  const content = convertBlockTokens(tokens);

  if (content.length === 0) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };
  }

  return {
    type: 'doc',
    content,
  };
}

/**
 * Converts plain text (.txt) content into paragraph nodes, preserving blank-line breaks
 * and single line breaks inside paragraphs.
 */
export function plainTextToTiptap(rawText: string): TiptapDocument {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };
  }

  const paragraphs = normalized.split(/\n{2,}/);
  const content: TiptapNode[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    const lines = trimmed.split('\n');
    const inlineNodes: TiptapNode[] = [];
    lines.forEach((line, idx) => {
      if (line.length > 0) {
        inlineNodes.push({ type: 'text', text: line });
      }
      if (idx < lines.length - 1) {
        inlineNodes.push({ type: 'hardBreak' });
      }
    });

    if (inlineNodes.length > 0) {
      content.push({
        type: 'paragraph',
        content: inlineNodes,
      });
    }
  }

  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  };
}

/**
 * Parses an imported file (.md or .txt) into a document title and Tiptap JSON content.
 */
export function parseImportedFile(filename: string, rawContent: string): {
  title: string;
  content: TiptapDocument;
} {
  const cleanedContent = rawContent.replace(/^\uFEFF/, ''); // strip UTF-8 BOM
  if (!cleanedContent.trim()) {
    throw new Error('The uploaded file contains no readable text.');
  }

  const ext = getFileExtension(filename);
  const content = ext === '.md' ? markdownToTiptap(cleanedContent) : plainTextToTiptap(cleanedContent);

  // Prefer the first H1 heading from Markdown files as the title if present, otherwise filename
  let title = deriveTitleFromFilename(filename);
  if (ext === '.md' && content.content[0]?.type === 'heading' && content.content[0]?.attrs?.level === 1) {
    const headingText = (content.content[0].content ?? [])
      .map((n) => n.text ?? '')
      .join('')
      .trim();
    if (headingText) {
      title = headingText.slice(0, 140);
    }
  }

  return { title, content };
}
