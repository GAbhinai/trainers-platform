const db = require("../../database/db");
const { log, preserveLearning } = require("../models/history");
const { courses, canEdit } = require("../models/learning");
const { validate } = require("../models/forms");
const { missing } = require("./portfolio");

function list(req, res) {
  const all = courses(true);
  res.render("library", {
    title: "Shared courses",
    courses: all.filter((c) => !c.builtin && canEdit(req.session, c)),
    catalog: all.filter((c) => c.builtin && (c.published || req.session.role === "admin")),
  });
}
function findCourse(key) {
  return courses(true).find(c => String(c.builtin || c.id) === key);
}

// SQLite may otherwise reuse the last deleted course's URL.
function insertCourse(data) {
  const { id } = db.one(`SELECT coalesce(max(n),0)+1 AS id FROM (
    SELECT max(id) AS n FROM library_courses UNION ALL SELECT max(former_id) FROM removed_courses
  )`);
  return db.save("library_courses", { id, ...data });
}

function visibility(req, res) {
  if (!["0", "1"].includes(req.body.published)) return res.sendStatus(422);
  const row = findCourse(req.params.id);
  if (!row) return missing(res);
  const state = Number(req.body.published);
  if (state !== row.published)
    db.transaction(() => {
      let id = row.id;
      if (!id) {
        const { title, category, summary, minutes, lessons, questions } = row;
        id = insertCourse({ title, category, summary, minutes, published: state,
          lessons: JSON.stringify(lessons), questions: JSON.stringify(questions) });
        db.save("catalog_edits", { slug: row.slug, course: id });
      } else db.run("UPDATE library_courses SET published=? WHERE id=?", state, id);
      log(
        req.session.account,
        id,
        state ? "Published" : "Unpublished",
        row,
        row,
      );
    });
  res.redirect(303, "/manage/library");
}
function remove(req, res) {
  const course = findCourse(req.params.id);
  if (!course) return missing(res);
  if (req.method === "GET")
    return res.render("remove-course", { title: "Delete course", course });
  if (req.body.confirm !== "delete" || req.body.revision !== String(course.revision || 0))
    return res.status(409).render("notice", { title: "Review the latest course before deleting it." });
  db.transaction(() => {
    db.save("removed_courses", {
      slug: course.slug, former_id: course.id ?? null, actor: req.session.account,
    });
    db.run("DELETE FROM lesson_progress WHERE course=?", course.slug);
    db.run("DELETE FROM skill_attempts WHERE course=?", course.slug);
    if (course.id) {
      db.run("DELETE FROM course_events WHERE course=?", course.id);
      db.run("DELETE FROM library_courses WHERE id=?", course.id);
    }
  });
  res.redirect(303, "/manage/library");
}
const field = (label, max, optional = false) => ({
  label,
  type: "text",
  max,
  optional,
});
const main = {
  title: field("Course title", 100),
  category: field("Category", 50),
  minutes: { type: "number", label: "Duration", min: 1, max: 10080 },
  summary: field("Summary", 350),
};
const lessonFields = {
  topic: field("Lesson title", 140),
  content: field("Lesson content", 8000),
  example: field("Example", 2000, true),
  stage: field("Chapter", 140, true),
  practice: field("Practice task", 3000, true),
  answer: field("Solution", 3000, true),
  setup: field("Setup instructions", 1000, true),
  output: field("Expected output", 1500, true),
  subTitle: field("Subtopic title", 140, true),
  subBody: field("Subtopic explanation", 4000, true),
  subTask: field("Subtopic task", 3000, true),
  subAnswer: field("Subtopic solution", 3000, true),
};
const testFields = {
  prompt: field("Question", 500),
  optionA: field("Option A", 250),
  optionB: field("Option B", 250),
  optionC: field("Option C", 250),
  optionD: field("Option D", 250, true),
  correct: { label: "Correct answer", type: ["0", "1", "2", "3"], max: 1 },
  why: field("Explanation", 1000, true),
};
// Repeated controls arrive as arrays. Validate every group before writing the course.
function rows(fields, body) {
  const array = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
  const keys = Object.keys(fields);
  return array(body[keys[0]]).map((_, i) =>
    Object.fromEntries(
      keys.map((key) => {
        const value = array(body[key])[i] ?? "";
        return [
          key,
          typeof value === "string" ? value.replace(/\r\n?/g, "\n") : value,
        ];
      }),
    ),
  );
}
function create(req, res) {
  const editing = !!req.params.id;
  const current = editing
    ? findCourse(req.params.id)
    : null;
  if (editing && !current) return missing(res);
  if (current && !canEdit(req.session, current)) return res.sendStatus(403);
  const preload = editing && req.method === "GET";
  const body = preload ? current : req.body || {};
  const lessons = preload
    ? current.lessons.map((l) => ({
        topic: l.title,
        content: l.body,
        example: l.example,
        stage: l.stage,
        practice: l.practice,
        answer: l.answer,
        setup: l.setup,
        output: l.output,
        subTitle: l.topics?.[0]?.title,
        subBody: l.topics?.[0]?.body,
        subTask: l.topics?.[0]?.practice,
        subAnswer: l.topics?.[0]?.answer,
      }))
    : rows(lessonFields, body);
  const questions = preload
    ? current.questions.map((q) => ({
        prompt: q.prompt,
        optionA: q.options[0],
        optionB: q.options[1],
        optionC: q.options[2],
        optionD: q.options[3],
        correct: String(q.correct),
        why: q.why,
      }))
    : rows(testFields, body);
  function show(error = "") {
    return res.status(error ? 422 : 200).render("author", {
      title: editing ? "Edit course" : "Add course",
      editing,
      revision: current?.revision || 0,
      values: body,
      lessons: lessons.length ? lessons : [{}],
      questions,
      error,
    });
  }
  if (req.method === "GET") return show();
  if (editing && String(current.revision || 0) !== body.revision)
    return res.status(409).render("notice", {
      title:
        "This course changed while you were editing. Open it again to see the latest version.",
    });
  const info = validate(main, body);
  if (info.error) return show(info.error);
  if (!lessons.length || lessons.length > 50 || questions.length > 30)
    return show("Include 1 to 50 lessons and up to 30 questions.");
  const units = [],
    quiz = [];
  for (const [index, lesson] of lessons.entries()) {
    const { error, data } = validate(lessonFields, lesson);
    if (error) return show("Lesson " + (index + 1) + " — " + error);
    const extra = {};
    for (const key of ["stage", "practice", "answer", "setup", "output"])
      if (data[key]) extra[key] = data[key];
    if (data.answer && !data.practice)
      return show(
        "Add a practice task for the solution in lesson " + (index + 1) + ".",
      );
    if (data.subTitle || data.subBody || data.subTask || data.subAnswer) {
      if (!data.subTitle || !data.subBody || !data.subTask || !data.subAnswer)
        return show(
          "Complete all four subtopic fields in lesson " + (index + 1) + ".",
        );
      extra.topics = [
        {
          title: data.subTitle,
          body: data.subBody,
          practice: data.subTask,
          answer: data.subAnswer,
        },
      ];
    }
    units.push({
      ...extra,
      title: data.topic,
      body: data.content,
      example: data.example,
    });
  }
  for (const [index, question] of questions.entries()) {
    const { error, data } = validate(testFields, question);
    if (error) return show("Question " + (index + 1) + " — " + error);
    const options = [data.optionA, data.optionB, data.optionC];
    if (data.optionD) options.push(data.optionD);
    if (+data.correct >= options.length)
      return show(
        "Enter option D or choose another answer for question " +
          (index + 1) +
          ".",
      );
    if (
      new Set(options.map((text) => text.toLowerCase())).size !== options.length
    )
      return show("Give question " + (index + 1) + " different options.");
    quiz.push({
      prompt: data.prompt,
      options,
      correct: Number(data.correct),
      why: data.why,
    });
  }
  if (
    courses(true).some(
      (c) =>
        c.builtin &&
        c.slug !== current?.builtin &&
        c.title.toLowerCase() === info.data.title.toLowerCase(),
    ) ||
    db.one(
      "SELECT id FROM library_courses WHERE title=? AND id<>?",
      info.data.title,
      current?.id || 0,
    )
  )
    return show("That course title is already in use. Choose another title.");
  const next = {
    ...info.data,
    lessons: JSON.stringify(units),
    questions: JSON.stringify(quiz),
  };
  db.transaction(() => {
    const previous = current?.id
      ? db.one("SELECT * FROM library_courses WHERE id=?", current.id)
      : editing
        ? {
            ...current,
            questions: JSON.stringify(current.questions),
            lessons: JSON.stringify(current.lessons),
          }
        : null;
    if (current?.builtin) previous.builtin = current.builtin;
    if (previous) preserveLearning(previous, next);
    const saved = current?.id ? db.save("library_courses", next, current.id) : insertCourse(next);
    if (current?.builtin && !current.id)
      db.save("catalog_edits", { slug: current.slug, course: saved });
    log(
      req.session.account,
      current?.id || saved,
      editing ? "Edited" : "Created",
      previous,
      next,
    );
  });
  res.redirect(303, "/manage/library");
}
module.exports = { list, visibility, create, remove };
