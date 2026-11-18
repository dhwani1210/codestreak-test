import { splitInlineCode } from "@/lib/inline-code";

/** Renders text with `backtick` spans as <code>. React escapes everything; no HTML is parsed. */
export function InlineCode({ text }: { text: string }) {
  return (
    <>
      {splitInlineCode(text).map((s, i) =>
        s.code ? (
          <code key={i} className="inline-code">
            {s.text}
          </code>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}
