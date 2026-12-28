import type { TiptapDocument, TiptapNode } from '../types/domain.ts';

function renderInline(nodes: TiptapNode[] | undefined): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '  \n';
      let text = node.text ?? '';
      const marks = node.marks ?? [];
      for (const mark of marks) {
        switch (mark.type) {
          case 'code':
            text = `\`${text}\``;
            break;
          case 'bold':
            text = `**${text}**`;
            break;
          case 'italic':
            text = `*${text}*`;
            break;
          case 'strike':
            text = `~~${text}~~`;
            break;
          case 'underline':
            text = `<u>${text}</u>`;
            break;
          default:
            break;
        }
      }
      return text;
    })
    .join('');
}

function renderBlocks(nodes: TiptapNode[] | undefined, indent = ''): string {
  if (!nodes || nodes.length === 0) return '';
  const parts: string[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'heading': {
        const level = Number(node.attrs?.level ?? 1);
        const hashes = '#'.repeat(Math.min(Math.max(level, 1), 6));
        parts.push(`${hashes} ${renderInline(node.content)}`);
        break;
      }
      case 'paragraph': {
        parts.push(`${indent}${renderInline(node.content)}`);
        break;
      }
      case 'bulletList': {
        const items = (node.content ?? []).map((item) => {
          const text = renderBlocks(item.content, `${indent}  `).trimStart();
          return `${indent}- ${text}`;
        });
        parts.push(items.join('\n'));
        break;
      }
      case 'orderedList': {
        const start = Number(node.attrs?.start ?? 1);
        const items = (node.content ?? []).map((item, idx) => {
          const text = renderBlocks(item.content, `${indent}   `).trimStart();
          return `${indent}${start + idx}. ${text}`;
        });
        parts.push(items.join('\n'));
        break;
      }
      case 'blockquote': {
        const inner = renderBlocks(node.content)
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n');
        parts.push(inner);
        break;
      }
      case 'codeBlock': {
        const lang = typeof node.attrs?.language === 'string' ? node.attrs.language : '';
        const body = (node.content ?? []).map((n) => n.text ?? '').join('');
        parts.push(`\`\`\`${lang}\n${body}\n\`\`\``);
        break;
      }
      case 'horizontalRule': {
        parts.push('---');
        break;
      }
      default: {
        if (node.content) {
          parts.push(renderBlocks(node.content, indent));
        }
        break;
      }
    }
  }

  return parts.join('\n\n');
}

export function tiptapToMarkdown(doc: TiptapDocument): string {
  return renderBlocks(doc.content).trim() + '\n';
}

export function downloadDocumentAsMarkdown(title: string, doc: TiptapDocument): void {
  const safeBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'draftspace-document';

  const markdown = tiptapToMarkdown(doc);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeBase}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
