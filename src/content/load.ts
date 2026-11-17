import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";
import { courseSchema, lessonSchema, type LessonFile, type LoadedCourse } from "./schema";

export async function loadCourse(dir = "content/python"): Promise<LoadedCourse> {
  const course = courseSchema.parse(parse(await readFile(path.join(dir, "course.yaml"), "utf8")));
  const lessons = new Map<string, LessonFile>();
  const lessonsDir = path.join(dir, "lessons");
  const entries = await readdir(lessonsDir).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") return [] as string[];
    throw err;
  });
  const files = entries.filter((f) => f.endsWith(".yaml")).sort();
  for (const file of files) {
    const raw = await readFile(path.join(lessonsDir, file), "utf8");
    try {
      lessons.set(file.slice(0, -".yaml".length), lessonSchema.parse(parse(raw)));
    } catch (err) {
      throw new Error(`${file}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { course, lessons };
}
