export function FeedbackPanel({
  correct,
  explanation,
}: {
  correct: boolean;
  explanation: string;
}) {
  return (
    <div
      className={`feedback ${correct ? "feedback-correct" : "feedback-incorrect"}`}
      role="status"
      aria-live="polite"
    >
      <p className="feedback-title">{correct ? "✓ Correct" : "✗ Not quite"}</p>
      <p>{explanation}</p>
    </div>
  );
}
