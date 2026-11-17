import type { SupabaseClient } from "@supabase/supabase-js";
import type { LoadedCourse } from "./schema";
import type { PoolQuestion } from "./schema";
import { validateCourse } from "./validate";

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return (res.data ?? []) as T;
}

/**
 * Copies a validated course into Supabase. Only rows belonging to the course's
 * levels (and the units/lessons/questions beneath them) are ever touched.
 * Positions are 1-based, following file order.
 */
export async function syncCourse(
  db: SupabaseClient,
  loaded: LoadedCourse,
): Promise<{ upserted: number; deleted: number }> {
  const { course, lessons, placement, levelTests } = loaded;
  const errors = validateCourse(loaded);
  if (errors.length > 0) throw new Error(`invalid content: ${errors.join("; ")}`);

  const levels = course.levels.map((l) => ({ number: l.number, title: l.title }));
  const units: { id: string; level_number: number; position: number; title: string }[] = [];
  const lessonRows: { id: string; unit_id: string; position: number; title: string }[] = [];
  const questions: Record<string, unknown>[] = [];
  const keys: Record<string, unknown>[] = [];

  for (const level of course.levels) {
    level.units.forEach((unit, ui) => {
      units.push({ id: unit.id, level_number: level.number, position: ui + 1, title: unit.title });
      unit.lessons.forEach((lessonId, li) => {
        const lesson = lessons.get(lessonId)!;
        lessonRows.push({ id: lessonId, unit_id: unit.id, position: li + 1, title: lesson.title });
        lesson.questions.forEach((q, qi) => {
          questions.push({
            id: q.id,
            lesson_id: lessonId,
            pool: "lesson",
            level_number: null,
            position: qi + 1,
            type: q.type,
            prompt: q.prompt,
            code: q.code,
            choices: q.choices ?? null,
          });
          keys.push({ question_id: q.id, answer: q.answer, explanation: q.explanation });
        });
      });
    });
  }

  const poolQuestion = (q: PoolQuestion, pool: "placement" | "level_test", levelNumber: number, qi: number) => {
    questions.push({
      id: q.id,
      lesson_id: null,
      pool,
      level_number: levelNumber,
      position: qi + 1,
      type: q.type,
      prompt: q.prompt,
      code: q.code,
      choices: q.choices ?? null,
    });
    keys.push({ question_id: q.id, answer: q.answer, explanation: q.explanation });
  };
  placement?.questions.forEach((q, qi) => poolQuestion(q, "placement", q.level, qi));
  for (const test of levelTests.values()) {
    test.questions.forEach((q, qi) => poolQuestion(q, "level_test", q.level, qi));
  }

  // Work out what to delete before writing anything, so a refusal changes nothing.
  const levelNumbers = levels.map((l) => l.number);
  const dbUnits = check<{ id: string }[]>(
    await db.from("units").select("id").in("level_number", levelNumbers),
  );
  const dbUnitIds = dbUnits.map((u) => u.id);
  const dbLessons = dbUnitIds.length
    ? check<{ id: string }[]>(await db.from("lessons").select("id").in("unit_id", dbUnitIds))
    : [];
  const dbLessonIds = dbLessons.map((l) => l.id);
  const dbLessonQuestions = dbLessonIds.length
    ? check<{ id: string }[]>(await db.from("questions").select("id").in("lesson_id", dbLessonIds))
    : [];
  const dbPoolQuestions = check<{ id: string }[]>(
    await db
      .from("questions")
      .select("id")
      .in("pool", ["placement", "level_test"])
      .in("level_number", levelNumbers),
  );
  const dbQuestions = [...dbLessonQuestions, ...dbPoolQuestions];

  const keepUnits = new Set(units.map((u) => u.id));
  const keepLessons = new Set(lessonRows.map((l) => l.id));
  const keepQuestions = new Set(questions.map((q) => q.id as string));

  const goneQuestions = dbQuestions.map((q) => q.id).filter((id) => !keepQuestions.has(id));
  const goneLessons = dbLessonIds.filter((id) => !keepLessons.has(id));
  const goneUnits = dbUnitIds.filter((id) => !keepUnits.has(id));

  if (goneQuestions.length) {
    const answered = check<{ question_id: string }[]>(
      await db.from("attempt_answers").select("question_id").in("question_id", goneQuestions),
    );
    if (answered.length) throw new Error(`cannot remove answered question ${answered[0].question_id}`);
  }
  if (goneQuestions.length) {
    const reviewed = check<{ question_id: string }[]>(
      await db.from("review_answers").select("question_id").in("question_id", goneQuestions),
    );
    if (reviewed.length) throw new Error(`cannot remove answered question ${reviewed[0].question_id}`);
  }
  if (goneLessons.length) {
    const attempted = check<{ lesson_id: string }[]>(
      await db.from("lesson_attempts").select("lesson_id").in("lesson_id", goneLessons),
    );
    if (attempted.length) throw new Error(`cannot remove attempted lesson ${attempted[0].lesson_id}`);
  }

  const upsert = async (table: string, rows: Record<string, unknown>[]) => {
    if (rows.length === 0) return;
    const { error } = await db.from(table).upsert(rows);
    if (error) throw new Error(`${table}: ${error.message}`);
  };
  await upsert("levels", levels);
  await upsert("units", units);
  await upsert("lessons", lessonRows);
  await upsert("questions", questions);
  await upsert("question_keys", keys);

  const remove = async (table: string, col: string, ids: string[]) => {
    if (ids.length === 0) return;
    const { error } = await db.from(table).delete().in(col, ids);
    if (error) throw new Error(`${table}: ${error.message}`);
  };
  await remove("questions", "id", goneQuestions); // question_keys cascade
  await remove("lessons", "id", goneLessons);
  await remove("units", "id", goneUnits);

  return {
    upserted: levels.length + units.length + lessonRows.length + questions.length + keys.length,
    deleted: goneQuestions.length + goneLessons.length + goneUnits.length,
  };
}
