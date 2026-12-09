import { useEffect, useState } from 'react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import ImageExtension from '@tiptap/extension-image';
import LinkExtension from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
} from 'lucide-react';
import { toPersianDigits } from '@/lib/formatters';
import {
  estimateReadingMinutesFromTiptap,
  isSafeHref,
  isSafeImageSrc,
  normalizeTiptapDoc,
  type TiptapDoc,
} from '@/lib/richText';

interface PersianRichTextEditorProps {
  readonly value: TiptapDoc;
  readonly onChange: (nextDoc: TiptapDoc) => void;
  readonly readOnly?: boolean;
  readonly placeholder?: string;
  readonly onOpenMediaPicker?: (onPick: (url: string, alt: string) => void) => void;
}

export function PersianRichTextEditor({
  value,
  onChange,
  readOnly = false,
  placeholder = 'متن مقاله یا تحلیل حقوقی را اینجا بنویسید...',
  onOpenMediaPicker,
}: PersianRichTextEditorProps) {
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const [imageBarOpen, setImageBarOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
      }),
      LinkExtension.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer nofollow',
        },
      }),
      ImageExtension.configure({
        allowBase64: false,
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
        defaultAlignment: 'right',
      }),
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder,
      }),
    ],
    content: normalizeTiptapDoc(value) as JSONContent,
    editorProps: {
      attributes: {
        dir: 'rtl',
        class:
          'min-h-[300px] px-5 py-4 text-sm leading-8 text-ink focus:outline-none [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-primary [&_p]:mb-3 [&_ul]:list-disc [&_ul]:ps-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:ps-6 [&_ol]:mb-3 [&_blockquote]:my-4 [&_blockquote]:rounded-[var(--radius-sm)] [&_blockquote]:border [&_blockquote]:border-border [&_blockquote]:bg-surface-subtle [&_blockquote]:px-4 [&_blockquote]:py-3 [&_a]:text-primary [&_a]:underline [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_th]:border [&_th]:border-border [&_th]:bg-canvas [&_th]:px-3 [&_th]:py-2 [&_th]:font-semibold [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_img]:max-w-full [&_img]:rounded-[var(--radius-sm)] [&_img]:border [&_img]:border-border [&_img]:my-3',
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      const normalized = normalizeTiptapDoc(activeEditor.getJSON());
      onChange(normalized);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!readOnly);
  }, [editor, readOnly]);

  const readingMinutes = estimateReadingMinutesFromTiptap(value);

  function handleApplyLink() {
    if (!editor) return;
    setLinkError(null);
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkBarOpen(false);
      return;
    }
    if (!isSafeHref(trimmed)) {
      setLinkError('نشانی پیوند باید با https://، http://، mailto:، tel: یا / شروع شود.');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    setLinkBarOpen(false);
    setLinkUrl('');
  }

  function handleInsertImage() {
    if (!editor) return;
    setImageError(null);
    const trimmed = imageUrl.trim();
    if (!isSafeImageSrc(trimmed)) {
      setImageError('نشانی تصویر معتبر نیست (فقط https://، http:// یا مسیر محلی مجاز است).');
      return;
    }
    editor.chain().focus().setImage({ src: trimmed, alt: imageAlt.trim() }).run();
    setImageBarOpen(false);
    setImageUrl('');
    setImageAlt('');
  }

  if (!editor) {
    return (
      <div className="rounded-[var(--radius-sm)] border border-border bg-surface p-6 text-xs text-ink-muted">
        در حال بارگذاری ویرایشگر متن فارسی...
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[var(--radius-sm)] border border-border-strong bg-surface shadow-subtle focus-within:border-primary">
      {/* Toolbar */}
      {!readOnly && (
        <div
          role="toolbar"
          aria-label="ابزارهای قالب‌بندی متن"
          className="flex flex-wrap items-center gap-1 border-b border-border bg-canvas/75 p-2"
        >
          <ToolBtn
            label="پاراگراف"
            active={editor.isActive('paragraph')}
            onClick={() => editor.chain().focus().setParagraph().run()}
          >
            <Pilcrow className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="تیتر اصلی (H2)"
            active={editor.isActive('heading', { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="تیتر فرعی (H3)"
            active={editor.isActive('heading', { level: 3 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 className="h-3.5 w-3.5" />
          </ToolBtn>

          <Divider />

          <ToolBtn
            label="ضخیم (Bold)"
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="مورب (Italic)"
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="زیرخط (Underline)"
            active={editor.isActive('underline')}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <UnderlineIcon className="h-3.5 w-3.5" />
          </ToolBtn>

          <Divider />

          <ToolBtn
            label="فهرست نقطه‌ای"
            active={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="فهرست شماره‌دار"
            active={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="نقل‌قول حقوقی"
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="h-3.5 w-3.5" />
          </ToolBtn>

          <Divider />

          <ToolBtn
            label="راست‌چین"
            active={editor.isActive({ textAlign: 'right' })}
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
          >
            <AlignRight className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="وسط‌چین"
            active={editor.isActive({ textAlign: 'center' })}
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="چپ‌چین"
            active={editor.isActive({ textAlign: 'left' })}
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="تراز دوطرفه"
            active={editor.isActive({ textAlign: 'justify' })}
            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
          >
            <AlignJustify className="h-3.5 w-3.5" />
          </ToolBtn>

          <Divider />

          <ToolBtn
            label="درج یا ویرایش پیوند"
            active={editor.isActive('link') || linkBarOpen}
            onClick={() => {
              setImageBarOpen(false);
              setLinkError(null);
              const existing = editor.getAttributes('link').href;
              setLinkUrl(typeof existing === 'string' ? existing : '');
              setLinkBarOpen((prev) => !prev);
            }}
          >
            <Link2 className="h-3.5 w-3.5" />
          </ToolBtn>
          {editor.isActive('link') && (
            <ToolBtn
              label="حذف پیوند"
              active={false}
              onClick={() => editor.chain().focus().unsetLink().run()}
            >
              <Unlink className="h-3.5 w-3.5" />
            </ToolBtn>
          )}

          <ToolBtn
            label="درج تصویر"
            active={imageBarOpen}
            onClick={() => {
              setLinkBarOpen(false);
              setImageError(null);
              setImageBarOpen((prev) => !prev);
            }}
          >
            <ImagePlus className="h-3.5 w-3.5" />
          </ToolBtn>

          <ToolBtn
            label="درج جدول ۳×۳"
            active={editor.isActive('table')}
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
          >
            <TableIcon className="h-3.5 w-3.5" />
          </ToolBtn>

          {editor.isActive('table') && (
            <>
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="rounded-[4px] border border-border bg-surface px-2 py-1 text-[11px] text-ink hover:bg-surface-subtle"
              >
                + سطر
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="rounded-[4px] border border-border bg-surface px-2 py-1 text-[11px] text-ink hover:bg-surface-subtle"
              >
                + ستون
              </button>
              <ToolBtn
                label="حذف جدول"
                active={false}
                onClick={() => editor.chain().focus().deleteTable().run()}
              >
                <Trash2 className="h-3.5 w-3.5 text-red-700" />
              </ToolBtn>
            </>
          )}

          <Divider />

          <ToolBtn
            label="واگرد (Undo)"
            active={false}
            disabled={!editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </ToolBtn>
          <ToolBtn
            label="از نو (Redo)"
            active={false}
            disabled={!editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </ToolBtn>
        </div>
      )}

      {/* Inline Link Input Panel */}
      {linkBarOpen && !readOnly && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-subtle/60 px-3 py-2.5 text-xs">
          <input
            type="url"
            dir="ltr"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com یا /practice-areas/corporate"
            className="min-w-[220px] flex-1 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-left text-base text-ink sm:text-xs"
          />
          <button
            type="button"
            onClick={handleApplyLink}
            className="rounded-[var(--radius-sm)] bg-primary px-3 py-1.5 text-xs font-medium text-ink-inverse hover:bg-primary-hover"
          >
            ثبت پیوند
          </button>
          <button
            type="button"
            onClick={() => setLinkBarOpen(false)}
            className="rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 py-1.5 text-xs text-ink"
          >
            بستن
          </button>
          {linkError && <p className="w-full text-[11px] text-red-800">{linkError}</p>}
        </div>
      )}

      {/* Inline Image Input Panel */}
      {imageBarOpen && !readOnly && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-subtle/60 px-3 py-2.5 text-xs">
          <input
            type="url"
            dir="ltr"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="نشانی تصویر (https://...)"
            className="min-w-[200px] flex-1 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-left text-base text-ink sm:text-xs"
          />
          <input
            type="text"
            value={imageAlt}
            onChange={(e) => setImageAlt(e.target.value)}
            placeholder="متن جایگزین تصویر (Alt)"
            className="min-w-[160px] flex-1 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2.5 py-1.5 text-base text-ink sm:text-xs"
          />
          {onOpenMediaPicker && (
            <button
              type="button"
              onClick={() =>
                onOpenMediaPicker((pickedUrl, pickedAlt) => {
                  editor.chain().focus().setImage({ src: pickedUrl, alt: pickedAlt }).run();
                  setImageBarOpen(false);
                })
              }
              className="rounded-[var(--radius-sm)] border border-primary/40 bg-surface px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/5"
            >
              انتخاب از کتابخانه رسانه
            </button>
          )}
          <button
            type="button"
            onClick={handleInsertImage}
            className="rounded-[var(--radius-sm)] bg-primary px-3 py-1.5 text-xs font-medium text-ink-inverse hover:bg-primary-hover"
          >
            درج تصویر
          </button>
          <button
            type="button"
            onClick={() => setImageBarOpen(false)}
            className="rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 py-1.5 text-xs text-ink"
          >
            بستن
          </button>
          {imageError && <p className="w-full text-[11px] text-red-800">{imageError}</p>}
        </div>
      )}

      {/* Editor Canvas */}
      <EditorContent editor={editor} />

      {/* Footer Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-canvas/50 px-4 py-2 text-[11px] text-ink-soft">
        <span>ذخیره‌سازی امن به‌صورت JSON ساختاریافته</span>
        <span className="tabular-nums font-medium text-ink-muted">
          زمان تقریبی مطالعه: {toPersianDigits(readingMinutes)} دقیقه
        </span>
      </div>
    </div>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />;
}

function ToolBtn({
  label,
  active,
  disabled = false,
  onClick,
  children,
}: {
  readonly label: string;
  readonly active: boolean;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-[4px] border text-xs transition-colors disabled:opacity-40 sm:h-8 sm:w-8 ${
        active
          ? 'border-primary bg-primary text-ink-inverse shadow-subtle'
          : 'border-transparent text-ink-muted hover:border-border hover:bg-surface hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
