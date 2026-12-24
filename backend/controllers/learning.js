const { overview, grade } = require("../models/learning");
const db = require("../../database/db");
const { missing } = require("./portfolio");
const learner = (req) =>
  ["trainer", "student"].includes(req.session?.role)
    ? req.session.account
    : null;

function index(req, res) {
  const all = overview(learner(req));
  const categories = [...new Set(all.map((c) => c.category))];
  const topic = categories.includes(req.query.topic) ? req.query.topic : "";
  const q =
    typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const normalize = (value) => value.toLowerCase().replace(/[\s-]+/g, "");
  const courses = [];
  for (const c of all) {
    if (topic && c.category !== topic) continue;
    if (!q || normalize(c.title).includes(normalize(q))) courses.push(c);
    else {
      const index = c.lessons.findIndex(
        (l) =>
          normalize(l.title).includes(normalize(q)) ||
          l.topics?.some((t) => normalize(t.title).includes(normalize(q))),
      );
      if (index >= 0) courses.push({ ...c, match: index + 1 });
    }
  }
  if (learner(req))
    courses.sort(
      (a, b) =>
        Number(!!b.done.length && b.done.length < b.lessons.length) -
        Number(!!a.done.length && a.done.length < a.lessons.length),
    );
  res.render("catalog", { title: "Courses", courses, categories, topic, q });
}
function load(req, res, next) {
  const trainer = learner(req);
  const course = overview(trainer).find((c) => c.slug === req.params.slug);
  if (!course) return missing(res);
  const pairedSlug = { "java-dsa": "python-dsa", "python-dsa": "java-dsa" }[
    course.slug
  ];
  const paired =
    pairedSlug && overview(null).find((c) => c.slug === pairedSlug);
  Object.assign(res.locals, {
    paired,
    editUrl: require("../models/learning").canEdit(req.session, course)
      ? "/manage/library/" + (course.builtin || course.id) + "/edit"
      : null,
    course,
    trainer,
    base: "/courses/" + course.slug,
  });
  if (
    req.method === "POST" &&
    req.body.revision !== undefined &&
    req.body.revision !== String(course.revision || 0)
  ) {
    return res.status(409).render("notice", {
      title:
        "This course has changed. Please reopen the latest lesson or test.",
    });
  }
  next();
}
function reader(req, res) {
  const { course, trainer } = res.locals;
  const next =
    course.lessons.findIndex((_, i) => !course.done.includes(i + 1)) + 1;
  const number =
    req.query.lesson === undefined ? next || 1 : Number(req.query.lesson);
  if (!Number.isInteger(number) || !course.lessons[number - 1])
    return missing(res);
  const history = trainer
    ? db.all(
        "SELECT id,score,total,submitted FROM skill_attempts WHERE trainer=? AND course=? ORDER BY id DESC LIMIT 5",
        trainer,
        course.slug,
      )
    : [];
  const basicExample = require("../models/curriculum/basic");
  const scenarios = require("../models/scenarios");
  const lesson = course.lessons[number - 1];
  res.render("reader", {
    title: course.title,
    number,
    lesson: { ...lesson, basic: basicExample(course.slug, lesson.title) },
    scenarios: scenarios(course.slug, lesson.title),
    history,
  });
}
function complete(req, res) {
  const { course, trainer, base } = res.locals;
  if (!trainer) return res.sendStatus(403);
  const number = Number(req.body.lesson);
  if (!Number.isInteger(number) || !course.lessons[number - 1])
    return res.sendStatus(422);
  db.run(
    "INSERT INTO lesson_progress(trainer,course,lesson) VALUES (?,?,?) ON CONFLICT DO NOTHING",
    trainer,
    course.slug,
    number,
  );
  const remaining = course.lessons.findIndex(
    (_, i) => number !== i + 1 && !course.done.includes(i + 1),
  );
  res.redirect(
    303,
    base +
      (remaining < 0
        ? course.questions.length
          ? "/test"
          : ""
        : "?lesson=" + (remaining + 1)),
  );
}
function test(req, res) {
  const { course, trainer, base } = res.locals;
  if (!course.questions.length) return missing(res);
  const title = course.title + " · Skill test";
  if (req.method === "GET")
    return res.render("assessment", { title, error: false, answers: [] });
  const answers = course.questions.map((q, i) => {
    const value = req.body["q" + i];
    return typeof value === "string" &&
      q.options.some((_, j) => String(j) === value)
      ? Number(value)
      : null;
  });
  if (answers.includes(null))
    return res
      .status(422)
      .render("assessment", { title, error: true, answers });
  const result = grade(course, answers);
  if (!trainer) return res.render("result", { title, result });
  const id = db.save("skill_attempts", {
    trainer,
    course: course.slug,
    answers: JSON.stringify(answers),
    score: result.score,
    total: result.total,
  });
  res.redirect(303, base + "/results/" + id);
}
function result(req, res) {
  const { course, trainer } = res.locals;
  const attempt = db.one(
    "SELECT answers FROM skill_attempts WHERE id=? AND trainer=? AND course=?",
    req.params.id,
    trainer,
    course.slug,
  );
  if (!attempt) return missing(res);
  const saved = JSON.parse(attempt.answers);
  const snapshot = Array.isArray(saved)
    ? course
    : { ...course, questions: saved.questions };
  res.render("result", {
    title: course.title + " · Results",
    course: snapshot,
    canRetry: course.questions.length > 0,
    result: grade(snapshot, Array.isArray(saved) ? saved : saved.answers),
  });
}
module.exports = { index, load, reader, complete, test, result };
