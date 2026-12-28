import { z } from 'zod';
import {
  ALLOWED_IMPORT_EXTENSIONS,
  ALLOWED_IMPORT_MIME_TYPES,
  MAX_IMPORT_BYTES,
  type TiptapDocument,
  type TiptapNode,
} from '../types/domain.ts';

const tiptapMarkSchema = z.object({
  type: z.enum(['bold', 'italic', 'underline', 'strike', 'code', 'link']),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

// Recursive ProseMirror / Tiptap node validation with strict allowlist of node types
const ALLOWED_NODE_TYPES = [
  'doc',
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'hardBreak',
  'text',
] as const;

export const tiptapNodeSchema: z.ZodType<TiptapNode> = z.lazy(() =>
  z.object({
    type: z.enum(ALLOWED_NODE_TYPES),
    attrs: z.record(z.string(), z.unknown()).optional(),
    marks: z.array(tiptapMarkSchema).optional(),
    text: z.string().optional(),
    content: z.array(tiptapNodeSchema).optional(),
  })
);

export const tiptapDocumentSchema: z.ZodType<TiptapDocument> = z.object({
  type: z.literal('doc'),
  content: z.array(tiptapNodeSchema).default([{ type: 'paragraph' }]),
}) as z.ZodType<TiptapDocument>;

export const switchSessionSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.'),
});

export const createDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Document title cannot be empty.')
    .max(160, 'Document title must be 160 characters or fewer.')
    .optional(),
  content: tiptapDocumentSchema.optional(),
});

export const updateDocumentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Document title cannot be empty.')
      .max(160, 'Document title must be 160 characters or fewer.')
      .optional(),
    content: tiptapDocumentSchema.optional(),
    expectedVersion: z.number().int().positive().optional(),
  })
  .refine((value) => value.title !== undefined || value.content !== undefined, {
    message: 'Provide a title or content update.',
  });

export const toggleStarSchema = z.object({
  starred: z.boolean(),
});

export const shareRoleSchema = z.enum(['viewer', 'commenter', 'editor']);

export const createShareSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Enter a valid collaborator email address.'),
  role: shareRoleSchema,
});

export const updateShareSchema = z.object({
  role: shareRoleSchema,
});

export const presenceHeartbeatSchema = z.object({
  mode: z.enum(['viewing', 'editing']).default('viewing'),
});

export const createCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty.')
    .max(2000, 'Comment must be 2,000 characters or fewer.'),
});

export const updateCommentSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, 'Comment cannot be empty.')
      .max(2000, 'Comment must be 2,000 characters or fewer.')
      .optional(),
    resolved: z.boolean().optional(),
  })
  .refine((val) => val.body !== undefined || val.resolved !== undefined, {
    message: 'Provide comment text or resolved status.',
  });

export const createVersionSchema = z.object({
  reason: z.string().trim().min(1).max(80).optional(),
});

export const importDocumentSchema = z.object({
  filename: z.string().trim().min(1, 'File name is required.').max(255),
  mimeType: z.string().trim().max(120).optional().default(''),
  size: z
    .number()
    .int()
    .nonnegative('Invalid file size.')
    .max(MAX_IMPORT_BYTES, 'File exceeds the 2 MB size limit.'),
  content: z.string(),
});

export function getFileExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx === -1) return '';
  return filename.slice(dotIdx).toLowerCase();
}

export function validateImportFileMeta(filename: string, mimeType: string, size: number): string | null {
  const ext = getFileExtension(filename);
  if (!ALLOWED_IMPORT_EXTENSIONS.includes(ext as (typeof ALLOWED_IMPORT_EXTENSIONS)[number])) {
    return 'Only plain text (.txt) and Markdown (.md) files are supported.';
  }

  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();
  if (
    normalizedMime !== '' &&
    !ALLOWED_IMPORT_MIME_TYPES.includes(normalizedMime as (typeof ALLOWED_IMPORT_MIME_TYPES)[number])
  ) {
    return `Unsupported file type (${normalizedMime}). Please upload a .txt or .md file.`;
  }

  if (size <= 0) {
    return 'The selected file is empty.';
  }

  if (size > MAX_IMPORT_BYTES) {
    return 'File is too large. Maximum supported size is 2 MB.';
  }

  return null;
}
