import type { Editor } from '@tiptap/react';
import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';

interface EditorToolbarProps {
  editor: Editor | null;
  readOnly: boolean;
}

interface ToolbarButtonProps {
  label: string;
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  title,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        // Keep editor focus and selection intact when clicking formatting buttons
        e.preventDefault();
      }}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={title}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 sm:h-8 sm:w-8 ${
        active
          ? 'bg-[#eef2ff] text-[#3730a3] ring-1 ring-[#c7d2fe]'
          : 'text-[#52524e] hover:bg-[#f3f3f0] hover:text-[#171717]'
      } disabled:pointer-events-none disabled:opacity-35`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-1.5 h-5 w-px shrink-0 bg-[#e4e4df]" />;
}

export function EditorToolbar({ editor, readOnly }: EditorToolbarProps) {
  const disabled = !editor || readOnly;

  return (
    <div
      role="toolbar"
      aria-label="Text formatting toolbar"
      className="flex items-center justify-start overflow-x-auto border-b border-[#e4e4df] bg-white px-3 py-2 sm:justify-center sm:px-6"
    >
      <div className="flex items-center gap-0.5">
        {/* History */}
        <ToolbarButton
          label="Undo"
          title="Undo (Ctrl/Cmd+Z)"
          disabled={disabled || !editor?.can().chain().focus().undo().run()}
          onClick={() => editor?.chain().focus().undo().run()}
        >
          <Undo2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Redo"
          title="Redo (Ctrl/Cmd+Shift+Z)"
          disabled={disabled || !editor?.can().chain().focus().redo().run()}
          onClick={() => editor?.chain().focus().redo().run()}
        >
          <Redo2 className="h-4 w-4" />
        </ToolbarButton>

        <ToolbarDivider />

        {/* Block Styles */}
        <ToolbarButton
          label="Normal paragraph"
          title="Normal text"
          active={Boolean(editor?.isActive('paragraph') && !editor?.isActive('heading'))}
          disabled={disabled}
          onClick={() => editor?.chain().focus().setParagraph().run()}
        >
          <Pilcrow className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 1"
          title="Heading 1 (Ctrl/Cmd+Alt+1)"
          active={Boolean(editor?.isActive('heading', { level: 1 }))}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 2"
          title="Heading 2 (Ctrl/Cmd+Alt+2)"
          active={Boolean(editor?.isActive('heading', { level: 2 }))}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-4 w-4" />
        </ToolbarButton>

        <ToolbarDivider />

        {/* Inline Marks */}
        <ToolbarButton
          label="Bold"
          title="Bold (Ctrl/Cmd+B)"
          active={Boolean(editor?.isActive('bold'))}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Italic"
          title="Italic (Ctrl/Cmd+I)"
          active={Boolean(editor?.isActive('italic'))}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Underline"
          title="Underline (Ctrl/Cmd+U)"
          active={Boolean(editor?.isActive('underline'))}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-4 w-4" />
        </ToolbarButton>

        <ToolbarDivider />

        {/* Lists */}
        <ToolbarButton
          label="Bulleted list"
          title="Bulleted list (Ctrl/Cmd+Shift+8)"
          active={Boolean(editor?.isActive('bulletList'))}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Numbered list"
          title="Numbered list (Ctrl/Cmd+Shift+7)"
          active={Boolean(editor?.isActive('orderedList'))}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>
      </div>
    </div>
  );
}
