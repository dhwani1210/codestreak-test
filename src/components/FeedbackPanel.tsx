import { InlineCode } from "./InlineCode";

export function FeedbackPanel({
  correct,
  explanation,
  panelRef,
}: {
  correct: boolean;
  explanation: string;
  panelRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      className={`feedback ${correct ? "feedback-correct" : "feedback-incorrect"}`}
      ref={panelRef}
      tabIndex={-1}
      role="status"
      aria-live="polite"
    >
      <p className="feedback-title">{correct ? "✓ Correct" : "✗ Not quite"}</p>
      <p>
        <InlineCode text={explanation} />
      </p>
    </div>
  );
}
