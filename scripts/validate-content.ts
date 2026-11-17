import { loadCourse } from "../src/content/load";
import { validateCourse } from "../src/content/validate";

async function main() {
  const loaded = await loadCourse();
  const errors = validateCourse(loaded);
  if (errors.length > 0) {
    for (const e of errors) console.error(e);
    process.exit(1);
  }
  const questions = [...loaded.lessons.values()].reduce((n, l) => n + l.questions.length, 0);
  const placement = loaded.placement?.questions.length ?? 0;
  console.log(
    `Content OK: ${loaded.lessons.size} lessons, ${questions} questions, placement ${placement}, level tests ${loaded.levelTests.size}`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
