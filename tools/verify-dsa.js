const { execFileSync } = require("node:child_process");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const assert = require("node:assert/strict");
const [java, python] = require("../backend/models/curriculum/dsa");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "skillfolio-"));
try {
  const javaFiles = [];
  const examples = java.lessons.slice(0, -1);
  examples.forEach((lesson, i) => {
    const other = python.lessons[i];
    assert.equal(lesson.title, other.title);
    const name = "Example" + i + ".java";
    fs.writeFileSync(
      path.join(work, name),
      lesson.example.replace("class Main", "class Example" + i),
    );
    javaFiles.push(name);
    assert.equal(
      execFileSync("python", ["-"], {
        cwd: work,
        input: other.example,
        encoding: "utf8",
      }).trim(),
      other.output,
      lesson.title,
    );
  });
  execFileSync("javac", ["--release", "17", ...javaFiles], { cwd: work });
  examples.forEach((lesson, i) =>
    assert.equal(
      execFileSync("java", ["Example" + i], {
        cwd: work,
        encoding: "utf8",
      }).trim(),
      lesson.output,
      lesson.title,
    ),
  );
  console.log(
    examples.length +
      " Java and " +
      examples.length +
      " Python examples passed.",
  );
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
