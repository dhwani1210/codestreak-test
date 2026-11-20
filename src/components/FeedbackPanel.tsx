import { InlineCode } from "./InlineCode";
import { Icon } from "@/components/Icon";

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
      <span className="feedback-badge" aria-hidden="true">
        <Icon name={correct ? "check" : "close"} size={24} />
      </span>
      <div className="feedback-body">
        <p className="feedback-title">
          {correct ? (
            <>
              <span className="sr-only">✓ </span>Correct
              <span className="feedback-cheer"> — nice catch!</span>
            </>
          ) : (
            <>
              <span className="sr-only">✗ </span>Not quite
            </>
          )}
        </p>
        <p className="feedback-text">
          <InlineCode text={explanation} />
        </p>
      </div>
    </div>
  );
}
