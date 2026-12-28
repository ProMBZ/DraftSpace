import type { TiptapDocument, TiptapNode } from '../types/domain.ts';

/**
 * Extracts readable plain text from a Tiptap JSON document without using HTML serialization.
 */
export function extractPlainText(doc: TiptapDocument | null | undefined): string {
  if (!doc || !Array.isArray(doc.content)) return '';

  const chunks: string[] = [];

  const walk = (node: TiptapNode) => {
    if (node.text) {
      chunks.push(node.text);
    }
    if (node.type === 'hardBreak') {
      chunks.push(' ');
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
    if (
      node.type === 'paragraph' ||
      node.type === 'heading' ||
      node.type === 'listItem' ||
      node.type === 'blockquote'
    ) {
      chunks.push(' ');
    }
  };

  for (const node of doc.content) {
    walk(node);
  }

  return chunks.join('').replace(/\s+/g, ' ').trim();
}

export function getPreviewText(doc: TiptapDocument | null | undefined, maxLen = 140): string {
  const plain = extractPlainText(doc);
  if (!plain) return 'Empty document';
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trimEnd()}…`;
}

export function countWords(doc: TiptapDocument | null | undefined): number {
  const plain = extractPlainText(doc);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

export function formatRelativeTime(isoString: string, now = Date.now()): string {
  const timestamp = new Date(isoString).getTime();
  if (Number.isNaN(timestamp)) return 'Unknown';

  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSeconds < 45) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: new Date(timestamp).getFullYear() !== new Date(now).getFullYear() ? 'numeric' : undefined,
  });
}

export function formatReadingTime(wordCount: number): string {
  if (wordCount <= 0) return '0 min read';
  const minutes = Math.max(1, Math.ceil(wordCount / 220));
  return `${minutes} min read`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
