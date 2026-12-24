const db = require("../../database/db");
function fields(row) {
  if (!row) return {};
  const data = {
    "Course title": row.title,
    Category: row.category,
    Minutes: row.minutes,
    Summary: row.summary,
  };
  JSON.parse(row.lessons).forEach((l, i) => {
    const prefix = "Lesson " + (i + 1) + " · ";
    data[prefix + "Title"] = l.title;
    data[prefix + "Content"] = l.body;
    data[prefix + "Example"] = l.example;
    for (const key of ["stage", "practice", "answer", "setup", "output"])
      data[prefix + key] = l[key];
    for (const [key, value] of Object.entries(l.topics?.[0] || {}))
      data[prefix + "Subtopic " + key] = value;
  });
  JSON.parse(row.questions).forEach((q, i) => {
    const prefix = "Question " + (i + 1) + " · ";
    data[prefix + "Prompt"] = q.prompt;
    q.options.forEach((o, j) => (data[prefix + "Option " + "ABCD"[j]] = o));
    data[prefix + "Answer"] = "ABCD"[q.correct];
    data[prefix + "Explanation"] = q.why;
  });
  return data;
}
function log(actor, course, action, previous, current) {
  const changes = [];
  if (action === "Created" || action === "Edited") {
    const old = fields(previous),
      next = fields(current);
    for (const field of new Set([...Object.keys(old), ...Object.keys(next)])) {
      const before = String(old[field] ?? ""),
        after = String(next[field] ?? "");
      if (before !== after) changes.push({ field, before, after });
    }
    if (!changes.length) return;
  }
  db.save("course_events", {
    course,
    actor,
    action,
    title: current.title,
    changes: JSON.stringify(changes),
  });
}
// Keep feedback tied to the test a learner actually took, even after edits.
function preserveLearning(old, next) {
  const slug = old.builtin || "course-" + old.id;
  if (old.questions !== next.questions) {
    db.run(
      `UPDATE skill_attempts SET answers=json_object('answers',json(answers),'questions',json(?))
   WHERE course=? AND json_type(answers)='array'`,
      old.questions,
      slug,
    );
  }
  if (old.lessons !== next.lessons) {
    const previous = JSON.parse(old.lessons),
      units = JSON.parse(next.lessons);
    const seen = new Set();
    const progress = db.all(
      "SELECT * FROM lesson_progress WHERE course=?",
      slug,
    );
    db.run("DELETE FROM lesson_progress WHERE course=?", slug);
    previous.forEach((l, i) => {
      const index = units.findIndex(
        (unit, j) =>
          !seen.has(j) &&
          unit.body === l.body &&
          unit.title === l.title &&
          unit.example === l.example,
      );
      if (index < 0) return;
      seen.add(index);
      for (const record of progress)
        if (record.lesson === i + 1)
          db.save("lesson_progress", { ...record, lesson: index + 1 });
    });
  }
}
module.exports = { log, preserveLearning };
