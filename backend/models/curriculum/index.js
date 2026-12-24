const fs = require("node:fs");
const path = require("node:path");

// One topic per line. Tildes separate fields and ¶ represents a code line break.
function readCourse(slug) {
  const lines = fs
    .readFileSync(path.join(__dirname, slug + ".txt"), "utf8")
    .trim()
    .split(/\r?\n/);
  const [id, title, category, mark, summary] = lines.shift().split("~");
  if (id !== slug || !summary) throw Error("Invalid course header: " + slug);
  const lessons = [],
    questions = [];
  let stage;
  for (const line of lines) {
    if (line.startsWith("# ")) {
      stage = line.slice(2);
      continue;
    }
    const fields = line.replaceAll("¶", "\n").split("~");
    if (fields.length !== 5 || fields.some((s) => !s.trim()) || !stage)
      throw Error(slug + " invalid row: " + line);
    if (line.startsWith("?")) {
      const [prompt, key, a, b, why] = fields;
      const options = [a, b];
      const correct = (questions.length * 2 + slug.length) % 3;
      options.splice(correct, 0, key);
      questions.push({ prompt: prompt.slice(1), options, correct, why });
    } else {
      const [title, body, example, practice, answer] = fields;
      lessons.push({ stage, title, body, example, practice, answer });
    }
  }
  return {
    slug,
    title,
    category,
    mark,
    summary,
    lessons,
    questions,
    minutes: (lessons.length - 1) * 25 + 120,
  };
}
const courses = [
  "c-language",
  "java",
  "python-programming",
  "html",
  "css",
  "javascript",
  "mysql",
  "mongodb",
  "jdbc",
  "hibernate",
  "jsp",
  "spring",
  "spring-boot",
  "web-development",
  "java-full-stack",
  "python-full-stack",
].map(readCourse);
courses.splice(3, 0, ...require("./dsa"));
// Additional exercises stay attached to existing lesson numbers to retain saved progress.
let target;
for (const row of fs
  .readFileSync(path.join(__dirname, "topics.txt"), "utf8")
  .trim()
  .split(/\r?\n/)) {
  if (row.startsWith("# ")) {
    target = courses.find((c) => c.slug === row.slice(2));
    if (!target) throw Error("Unknown subject " + row);
    continue;
  }
  const fields = row.split("~");
  const [number, title, body, practice, answer] = fields;
  const lesson = target?.lessons[Number(number) - 1];
  if (!lesson || fields.length !== 5 || fields.some((f) => !f.trim()))
    throw Error("Invalid topic " + row);
  (lesson.topics ??= []).push({ title, body, practice, answer });
}
const prerequisites = {
  "java-dsa": ["java"],
  "python-dsa": ["python-programming"],
  css: ["html"],
  javascript: ["html"],
  jdbc: ["java", "mysql"],
  hibernate: ["jdbc"],
  jsp: ["java", "html"],
  spring: ["java", "jdbc"],
  "spring-boot": ["spring", "hibernate"],
  "web-development": ["html", "css", "javascript"],
  "java-full-stack": [
    "java",
    "html",
    "css",
    "javascript",
    "mysql",
    "spring-boot",
  ],
  "python-full-stack": [
    "python-programming",
    "html",
    "css",
    "javascript",
    "mysql",
  ],
};
for (const course of courses) {
  course.tasks = course.lessons.reduce(
    (n, l) => n + 1 + (l.topics?.length || 0),
    0,
  );
  course.minutes += (course.tasks - course.lessons.length) * 10;
  course.preparation = (prerequisites[course.slug] || []).map((id) => {
    const { slug, title } = courses.find((item) => item.slug === id);
    return { slug, title };
  });
}
module.exports = courses;
