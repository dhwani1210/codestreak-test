import type { Choice } from "@/content/schema";
import { InlineCode } from "./InlineCode";

export function ChoiceList({
  name,
  legend,
  choices,
  selectedId,
  onSelect,
  disabled = false,
  correctId,
}: {
  name: string;
  legend: string;
  choices: Choice[];
  selectedId?: string;
  onSelect: (id: string) => void;
  disabled?: boolean;
  /** Set after submit to mark the right answer. */
  correctId?: string;
}) {
  return (
    <fieldset className="choices">
      <legend className="choices-legend">{legend}</legend>
      {choices.map((c) => {
        const isCorrect = correctId === c.id;
        const isWrongPick = correctId !== undefined && selectedId === c.id && !isCorrect;
        const cls = ["choice"];
        if (isCorrect) cls.push("choice-correct");
        if (isWrongPick) cls.push("choice-incorrect");
        return (
          <label key={c.id} className={cls.join(" ")}>
            <input
              type="radio"
              name={name}
              value={c.id}
              checked={selectedId === c.id}
              disabled={disabled}
              onChange={() => onSelect(c.id)}
            />
            <span className="choice-text"><InlineCode text={c.text} /></span>
            {isCorrect && <span className="choice-tag"><span className="sr-only"> — </span>Correct answer</span>}
            {isWrongPick && <span className="choice-tag"><span className="sr-only"> — </span>Your answer</span>}
          </label>
        );
      })}
    </fieldset>
  );
}
