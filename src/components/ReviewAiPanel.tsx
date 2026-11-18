import type { Choice } from "@/content/schema";
import type { Answer } from "@/rules/types";
import { ChoiceList } from "./ChoiceList";

type Verdict = "approve" | "request_changes";

export function ReviewAiPanel({
  questionId,
  choices,
  verdict,
  reasonId,
  onVerdict,
  onReason,
  disabled = false,
  correct,
}: {
  questionId: string;
  choices: Choice[];
  verdict?: Verdict;
  reasonId?: string;
  onVerdict: (v: Verdict) => void;
  onReason: (id: string) => void;
  disabled?: boolean;
  /** Set after submit to mark the right verdict and reason. */
  correct?: Answer;
}) {
  const key = correct?.kind === "review" ? correct : undefined;
  const verdicts: { id: Verdict; label: string }[] = [
    { id: "approve", label: "Approve" },
    { id: "request_changes", label: "Request changes" },
  ];
  return (
    <div className="review">
      <p className="bubble">Here&apos;s your function!</p>
      <div role="group" aria-label="Your verdict" className="verdicts">
        {verdicts.map((v) => {
          const cls = ["verdict"];
          if (verdict === v.id) cls.push("verdict-on");
          if (key?.verdict === v.id) cls.push("choice-correct");
          else if (key && verdict === v.id) cls.push("choice-incorrect");
          return (
            <button
              key={v.id}
              type="button"
              className={cls.join(" ")}
              aria-pressed={verdict === v.id}
              disabled={disabled}
              onClick={() => onVerdict(v.id)}
            >
              {v.label}
              {key?.verdict === v.id && <span className="choice-tag"><span className="sr-only"> — </span>Correct answer</span>}
              {key && verdict === v.id && key.verdict !== v.id && (
                <span className="choice-tag"><span className="sr-only"> — </span>Your answer</span>
              )}
            </button>
          );
        })}
      </div>
      {verdict === "request_changes" && (
        <ChoiceList
          name={`${questionId}-reason`}
          legend="What is wrong with it?"
          choices={choices}
          selectedId={reasonId}
          onSelect={onReason}
          disabled={disabled}
          correctId={key?.reasonId}
        />
      )}
    </div>
  );
}
