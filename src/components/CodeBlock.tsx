export type CodeBlockProps = {
  code: string;
  selectableLines?: boolean;
  selectedLine?: number;
  onSelectLine?: (line: number) => void;
  highlightLine?: number;
  disabled?: boolean;
};

export function CodeBlock({
  code,
  selectableLines = false,
  selectedLine,
  onSelectLine,
  highlightLine,
  disabled = false,
}: CodeBlockProps) {
  const lines = code.replace(/\n$/, "").split("\n");
  return (
    <div
      className="code-box"
      data-testid="code-box"
      {...(selectableLines ? {} : { tabIndex: 0, role: "region", "aria-label": "Code" })}
    >
      <div className="code-inner">
        {lines.map((text, i) => {
          const n = i + 1;
          const classes = ["code-line"];
          if (n === highlightLine) classes.push("code-line-correct");
          const submitted = highlightLine !== undefined;
          if (n === selectedLine) classes.push("code-line-selected");
          if (submitted && n === selectedLine && n !== highlightLine) classes.push("code-line-wrong");
          const notes: string[] = [];
          if (n === highlightLine) notes.push("correct line");
          if (submitted && n === selectedLine) notes.push("your answer");
          const label = `Line ${n}: ${text}${notes.length ? ` — ${notes.join(", ")}` : ""}`;
          const content = (
            <>
              <span className="code-num" aria-hidden="true">
                {n}
              </span>
              {/* The tag gets its own row under the code so it never covers any of it. */}
              <span className="code-body">
                <span className="code-text">{text || " "}</span>
                {n === highlightLine && <span className="code-tag">Correct line</span>}
                {n === selectedLine && n !== highlightLine && (
                  <span className="code-tag">Selected</span>
                )}
              </span>
            </>
          );
          return selectableLines ? (
            <button
              key={n}
              type="button"
              className={classes.join(" ")}
              aria-label={label}
              aria-pressed={n === selectedLine}
              disabled={disabled}
              onClick={() => onSelectLine?.(n)}
            >
              {content}
            </button>
          ) : (
            <div key={n} className={classes.join(" ")}>
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
}
