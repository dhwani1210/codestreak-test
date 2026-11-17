import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";
import {
  courseSchema,
  lessonSchema,
  poolSchema,
  type LessonFile,
  type LoadedCourse,
  type PoolFile,
} from "./schema";

async function readOptional(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

function parsePool(name: string, raw: string): PoolFile {
  try {
    return poolSchema.parse(parse(raw));
  } catch (err) {
    throw new Error(`${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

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

  const placementRaw = await readOptional(path.join(dir, "placement.yaml"));
  const placement = placementRaw === null ? null : parsePool("placement.yaml", placementRaw);

  const levelTests = new Map<number, PoolFile>();
  const testsDir = path.join(dir, "level-tests");
  const testEntries = await readdir(testsDir).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") return [] as string[];
    throw err;
  });
  for (const file of testEntries.filter((f) => f.endsWith(".yaml")).sort()) {
    const pool = parsePool(`level-tests/${file}`, await readFile(path.join(testsDir, file), "utf8"));
    if (pool.kind !== "level_test" || pool.level === undefined) {
      throw new Error(`level-tests/${file}: must have kind level_test and a level`);
    }
    if (levelTests.has(pool.level)) throw new Error(`level-tests/${file}: duplicate level ${pool.level}`);
    levelTests.set(pool.level, pool);
  }
  return { course, lessons, placement, levelTests };
}
