import { Fragment } from 'react';
import {
  normalizeTiptapDoc,
  type AllowedTextAlign,
  type TiptapNode,
} from '@/lib/richText';

interface RichTextPreviewProps {
  readonly doc: unknown;
  readonly className?: string;
}

function alignClass(align?: AllowedTextAlign): string {
  switch (align) {
    case 'center':
      return 'text-center';
    case 'left':
      return 'text-left';
    case 'justify':
      return 'text-justify';
    default:
      return 'text-right';
  }
}

function renderInline(nodes: readonly TiptapNode[] | undefined) {
  if (!nodes || nodes.length === 0) return null;

  return nodes.map((child, idx) => {
    if (child.type === 'hardBreak') {
      return <br key={idx} />;
    }

    const text = child.text ?? '';
    const marks = child.marks ?? [];
    const isBold = marks.some((m) => m.type === 'bold');
    const isItalic = marks.some((m) => m.type === 'italic');
    const isUnderline = marks.some((m) => m.type === 'underline');
    const linkMark = marks.find((m) => m.type === 'link');

    const cls = [
      isBold ? 'font-bold text-ink' : '',
      isItalic ? 'italic' : '',
      isUnderline ? 'underline underline-offset-4' : '',
    ]
      .filter(Boolean)
      .join(' ');

    if (linkMark?.attrs?.href) {
      return (
        <a
          key={idx}
          href={linkMark.attrs.href}
          target={linkMark.attrs.target}
          rel={linkMark.attrs.rel}
          className={`text-primary underline decoration-accent/60 underline-offset-4 hover:text-accent ${cls}`}
        >
          {text}
        </a>
      );
    }

    return cls ? (
      <span key={idx} className={cls}>
        {text}
      </span>
    ) : (
      <Fragment key={idx}>{text}</Fragment>
    );
  });
}

function renderNode(node: TiptapNode, key: number) {
  switch (node.type) {
    case 'heading': {
      const level = node.attrs?.level ?? 2;
      const cls = alignClass(node.attrs?.textAlign);
      if (level === 2) {
        return (
          <h2
            key={key}
            className={`border-b border-border/70 pb-2.5 pt-5 text-xl font-bold text-ink ${cls}`}
          >
            {renderInline(node.content)}
          </h2>
        );
      }
      if (level === 3) {
        return (
          <h3 key={key} className={`pt-4 text-lg font-bold text-primary ${cls}`}>
            {renderInline(node.content)}
          </h3>
        );
      }
      return (
        <h4 key={key} className={`pt-3 text-base font-bold text-ink ${cls}`}>
          {renderInline(node.content)}
        </h4>
      );
    }

    case 'paragraph':
      return (
        <p key={key} className={`leading-8 text-ink-secondary ${alignClass(node.attrs?.textAlign)}`}>
          {renderInline(node.content)}
        </p>
      );

    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="my-5 border-y border-border bg-surface-subtle px-5 py-4 text-sm font-medium leading-8 text-ink"
        >
          {(node.content ?? []).map((child, idx) => renderNode(child, idx))}
        </blockquote>
      );

    case 'bulletList':
      return (
        <ul key={key} className="list-disc space-y-2 ps-6 text-ink-secondary">
          {(node.content ?? []).map((item, idx) => (
            <li key={idx} className="leading-8">
              {(item.content ?? []).map((child, cIdx) => (
                <Fragment key={cIdx}>{renderInline(child.content)}</Fragment>
              ))}
            </li>
          ))}
        </ul>
      );

    case 'orderedList':
      return (
        <ol key={key} className="list-decimal space-y-2 ps-6 text-ink-secondary">
          {(node.content ?? []).map((item, idx) => (
            <li key={idx} className="leading-8">
              {(item.content ?? []).map((child, cIdx) => (
                <Fragment key={cIdx}>{renderInline(child.content)}</Fragment>
              ))}
            </li>
          ))}
        </ol>
      );

    case 'image':
      if (!node.attrs?.src) return null;
      return (
        <figure key={key} className="my-5 border border-border bg-surface p-2">
          <img
            src={node.attrs.src}
            alt={node.attrs.alt ?? ''}
            className="h-auto max-h-[420px] w-full object-cover"
          />
          {node.attrs.title && (
            <figcaption className="px-2 pt-2 text-xs text-ink-muted">
              {node.attrs.title}
            </figcaption>
          )}
        </figure>
      );

    case 'table':
      return (
        <div key={key} className="my-5 overflow-x-auto border border-border bg-surface">
          <table className="w-full border-collapse text-start text-sm">
            <tbody>
              {(node.content ?? []).map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-border last:border-b-0">
                  {(row.content ?? []).map((cell, cIdx) => {
                    const CellTag = cell.type === 'tableHeader' ? 'th' : 'td';
                    return (
                      <CellTag
                        key={cIdx}
                        colSpan={cell.attrs?.colspan}
                        rowSpan={cell.attrs?.rowspan}
                        className={`border-e border-border px-3.5 py-2.5 last:border-e-0 ${
                          cell.type === 'tableHeader'
                            ? 'bg-canvas/70 font-semibold text-ink'
                            : 'text-ink-secondary'
                        }`}
                      >
                        {(cell.content ?? []).map((p, pIdx) => (
                          <p key={pIdx} className="leading-7">
                            {renderInline(p.content)}
                          </p>
                        ))}
                      </CellTag>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case 'horizontalRule':
      return <hr key={key} className="my-5 border-border" />;

    default:
      return null;
  }
}

/**
 * Safe React preview renderer for whitelisted Tiptap JSON documents.
 * Uses zero raw HTML injection.
 */
export function RichTextPreview({ doc, className = '' }: RichTextPreviewProps) {
  const normalized = normalizeTiptapDoc(doc);
  return (
    <div dir="rtl" className={`space-y-4 text-sm leading-8 ${className}`}>
      {normalized.content.map((node, idx) => renderNode(node, idx))}
    </div>
  );
}
