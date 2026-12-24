// Run node tools/syllabus.js to rebuild the standalone, printable task list.
const fs = require("node:fs");
const courses = require("../backend/models/catalog");
const scenarios = require("../backend/models/scenarios");
function workedExamples(slug, title) {
  return scenarios(slug, title)
    .map(
      (item, i) =>
        '<details class="scenario"><summary>Scenario ' +
        (i + 1) +
        " · " +
        escape(item.question) +
        "</summary><p>" +
        escape(item.run) +
        "</p><b>" +
        (item.lang === "text" ? "Activity" : "Full code") +
        "</b><pre>" +
        escape(item.code) +
        '</pre><b>Expected output</b><pre class="result">' +
        escape(item.output) +
        "</pre><b>Explanation</b><p>" +
        escape(item.explanation) +
        "</p></details>",
    )
    .join("");
}
const basicExample = require("../backend/models/curriculum/basic");
function starter(slug, title) {
  const item = basicExample(slug, title);
  if (!item) return "";
  return (
    "<p><b>" +
    escape(item.label) +
    '</b></p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">' +
    escape(item.example) +
    "</pre><p>" +
    escape(item.why) +
    "</p>"
  );
}
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const tasks = courses.reduce(
  (total, c) => total + (c.tasks ?? c.lessons.length),
  0,
);
const scenarioCount = courses.reduce(
  (n, c) =>
    n + c.lessons.reduce((m, l) => m + scenarios(c.slug, l.title).length, 0),
  0,
);
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skillfolio | Course syllabus and practice tasks</title>
<style>
body{max-width:780px;margin:auto;padding:5%;font:17px/1.55 system-ui;color:#162641}
a{color:#164580}h1,h2{font: bold 2em Georgia;margin-bottom:.25em}h3{border-bottom:2px solid #c08b2f}
li{margin:.5em 0;break-inside:avoid}nav{columns:2}section{margin:4em 0}
.scenario{padding:.8em;margin:.7em 0;background:#f3f7fb;border-radius:.75em;overflow-wrap:anywhere}
.scenario summary{font-weight:bold;cursor:pointer;color:#174a78}
.scenario pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.87em;color:white;background:#13253d;padding:1em;border-radius:.5em}
.scenario .result{color:#125a49;background:#e0f3ec}
@media print{section{break-before:page;margin:0}body{font-size:10pt}a{text-decoration:none;color:inherit}h3{break-after:avoid}}
@media(max-width:540px){nav{columns:1}}
</style><header>SKILLFOLIO / TRAINER DEVELOPMENT</header>
<h1>Course syllabus and practice tasks</h1>
<p>${courses.length} courses · ${scenarioCount} worked examples · ${tasks} practice tasks</p>
<p>Open a question to see the full example, expected output and explanation. Try the practice task before revealing its solution.</p>
<nav>${courses.map((c) => '<div><a href="#' + c.slug + '">' + c.title + "</a></div>").join("")}</nav>
${courses
  .map((c) => {
    const url = "http://127.0.0.1:3100/courses/" + c.slug;
    return (
      '<section id="' +
      c.slug +
      '"><h2>' +
      c.title +
      "</h2>" +
      escape(c.summary) +
      (c.preparation?.length
        ? "<p>Recommended background in " +
          c.preparation.map((p) => p.title).join(", ") +
          "</p>"
        : "") +
      c.lessons
        .map(
          (l, i) =>
            (i === 0 || l.stage !== c.lessons[i - 1]?.stage
              ? (i ? "</ol>" : "") +
                "<h3>" +
                (l.stage || "Lessons") +
                '</h3><ol start="' +
                (i + 1) +
                '">'
              : "") +
            '<li><a href="' +
            url +
            "?lesson=" +
            (i + 1) +
            '"><b>' +
            escape(l.title) +
            "</b></a><br>" +
            starter(c.slug, l.title) +
            workedExamples(c.slug, l.title) +
            "<b>Practice task</b> " +
            escape(l.practice) +
            "<details><summary>Lesson and solution</summary><p>" +
            escape(l.body).replaceAll("\n\n", "</p><p>") +
            "</p>" +
            (l.setup ? escape(l.setup) : "") +
            '<pre style="white-space:pre-wrap;overflow-wrap:anywhere">' +
            escape(l.example) +
            "</pre>" +
            (l.output
              ? "Expected output <code>" + escape(l.output) + "</code>"
              : "") +
            "<p>" +
            escape(l.answer) +
            "</p></details>" +
            (l.topics || [])
              .map(
                (t) =>
                  "<p><b>" +
                  escape(t.title) +
                  "</b><br>" +
                  escape(t.practice) +
                  "</p><details><summary>Explanation and solution</summary><p>" +
                  escape(t.body) +
                  "</p><p>" +
                  escape(t.answer) +
                  "</p></details>",
              )
              .join("") +
            "</li>",
        )
        .join("") +
      '</ol><a href="' +
      url +
      '/test">Take the skill test</a></section>'
    );
  })
  .join("")}</html>`;
fs.writeFileSync("docs/Syllabus.html", html);
