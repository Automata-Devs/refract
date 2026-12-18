import { Fragment, type ReactNode } from "react";

/**
 * A small, safe subset of Markdown for text blocks: paragraphs, line breaks, **bold**, *italic*,
 * `code` and ~~strike~~. Rendered as React elements, never as HTML. Links are deliberately not
 * supported: every outbound URL goes through a link block, so the safety scanner sees it.
 */
const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|~~[^~\n]+~~)/g;

function inline(line: string, key: string): ReactNode[] {
  return line.split(INLINE).map((part, i) => {
    const k = `${key}-${i}`;
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={k}>{part.slice(2, -2)}</strong>;
    if (/^~~.+~~$/.test(part)) return <s key={k}>{part.slice(2, -2)}</s>;
    if (/^\*.+\*$/.test(part)) return <em key={k}>{part.slice(1, -1)}</em>;
    if (/^`.+`$/.test(part))
      return (
        <code key={k} className="rounded bg-(--p-item) px-1 py-0.5 font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    return <Fragment key={k}>{part}</Fragment>;
  });
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className={className}>
      {paragraphs.map((p, i) => (
        <p key={i} className="[&+p]:mt-3">
          {p.split("\n").map((line, j) => (
            <Fragment key={j}>
              {j > 0 ? <br /> : null}
              {inline(line, `${i}-${j}`)}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
