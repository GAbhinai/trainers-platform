// Run only with trusted, bundled examples. No database or author submissions are executed.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "lessons-"));
const opts = { cwd: dir, encoding: "utf8", timeout: 60000 };
const classes = [];
let count = 0;
try {
  for (const slug of [
    "java",
    "java-dsa",
    "python-programming",
    "python-dsa",
    "python",
    "javascript",
    "web-development",
    "python-full-stack",
  ]) {
    const file = path.join(__dirname, "../backend/models/scenarios", slug + ".json");
    if (!fs.existsSync(file)) continue;
    for (const pair of Object.values(
      JSON.parse(fs.readFileSync(file, "utf8")),
    )) {
      for (const { code, output, lang, question } of pair) {
        if (lang === "java") {
          const name = "Task" + classes.length;
          fs.writeFileSync(
            path.join(dir, name + ".java"),
            code.replace("class Main", "class " + name),
          );
          classes.push({ name, output, question });
        } else if (lang === "python" || lang === "js") {
          const actual = execFileSync(
            lang === "python" ? "python" : "node",
            ["-"],
            { ...opts, input: code },
          );
          assert.equal(actual.trim().replaceAll("\r", ""), output, question);
          count++;
        }
      }
    }
  }
  if (classes.length) {
    const launcher =
      "class Run { public static void main(String[] args) throws Exception {\n" +
      classes
        .map(({ name }) => name + '.main(args); System.out.println("@@");')
        .join("\n") +
      "\n}}";
    fs.writeFileSync(path.join(dir, "Run.java"), launcher);
    execFileSync(
      "javac",
      [
        "-encoding",
        "UTF-8",
        "--release",
        "17",
        "Run.java",
        ...classes.map((c) => c.name + ".java"),
      ],
      opts,
    );
    const results = execFileSync("java", ["Run"], opts).split("@@");
    classes.forEach(({ output, question }, i) =>
      assert.equal(results[i].trim().replaceAll("\r", ""), output, question),
    );
    count += classes.length;
  }
  console.log(count + " scenario outputs verified.");
} finally {
  for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
  fs.rmdirSync(dir);
}
