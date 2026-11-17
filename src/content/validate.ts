import { ANSWER_KIND } from "../rules/types";
import type { LoadedCourse } from "./schema";

const CHOICE_TYPES = ["predict_output", "pick_fix", "breaking_input", "review_ai"];

function countLines(code: string): number {
  const body = code.endsWith("\n") ? code.slice(0, -1) : code;
  return body === "" ? 0 : body.split("\n").length;
}

export function validateCourse({ course, lessons }: LoadedCourse): string[] {
  const errors: string[] = [];

  const listed = new Set<string>();
  for (const level of course.levels) {
    for (const unit of level.units) {
      for (const id of unit.lessons) {
        if (listed.has(id)) errors.push(`duplicate lesson id "${id}" in course.yaml`);
        listed.add(id);
        if (!lessons.has(id)) errors.push(`lesson "${id}" listed in course.yaml has no file`);
      }
    }
  }

  const seenQuestions = new Set<string>();
  for (const [name, lesson] of lessons) {
    if (lesson.id !== name) errors.push(`lesson file "${name}" has mismatched id "${lesson.id}"`);
    if (!listed.has(name)) errors.push(`lesson "${name}" has a file but is not listed in course.yaml`);
    if (lesson.questions.length !== 3) {
      errors.push(`lesson "${name}": lesson must have exactly 3 questions (found ${lesson.questions.length})`);
    }
    for (const q of lesson.questions) {
      const at = `question "${q.id}"`;
      if (seenQuestions.has(q.id)) errors.push(`${at}: duplicate question id`);
      seenQuestions.add(q.id);

      if (q.answer.kind !== ANSWER_KIND[q.type]) {
        errors.push(`${at}: answer kind ${q.answer.kind} does not match type ${q.type}`);
        continue;
      }

      if (CHOICE_TYPES.includes(q.type)) {
        const ids = (q.choices ?? []).map((c) => c.id);
        if (ids.length < 2) errors.push(`${at}: needs at least 2 choices`);
        if (new Set(ids).size !== ids.length) errors.push(`${at}: choice ids must be unique`);
        if (q.answer.kind === "choice" && !ids.includes(q.answer.choiceId)) {
          errors.push(`${at}: answer choice "${q.answer.choiceId}" not in choices`);
        }
        if (q.answer.kind === "review" && q.answer.verdict === "request_changes") {
          if (!q.answer.reasonId) {
            errors.push(`${at}: review_ai request_changes answer needs reasonId`);
          } else if (!ids.includes(q.answer.reasonId)) {
            errors.push(`${at}: reasonId "${q.answer.reasonId}" not in choices`);
          }
        }
      }

      if (q.answer.kind === "line") {
        const n = countLines(q.code);
        if (q.answer.line < 1 || q.answer.line > n) {
          errors.push(`${at}: line ${q.answer.line} out of range (${n} lines)`);
        }
      }
    }
  }
  return errors;
}
