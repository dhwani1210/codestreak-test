"use client";

import { useState } from "react";
import { CodeBlock } from "@/components/CodeBlock";

const LONG = "total = " + "very_long_identifier_name + ".repeat(5) + "x";
const CODE = `def f(x):\n    ${LONG.padEnd(116, "_").slice(0, 116)}\n    return x\n`;

export function Demo() {
  const [line, setLine] = useState<number | undefined>();
  return (
    <>
      <CodeBlock code={CODE} selectableLines selectedLine={line} onSelectLine={setLine} />
      <p data-testid="selected">{line ? `Selected line ${line}` : "None"}</p>
    </>
  );
}
