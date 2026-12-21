const catalog = require("./catalog");
const db = require("./db");
function library(includeHidden = false) {
  return db
    .all(
      `SELECT c.*, b.slug AS builtin,
 (SELECT MAX(id) FROM course_events WHERE course=c.id) AS revision,
 (SELECT actor FROM course_events WHERE course=c.id AND action='Created' ORDER BY id LIMIT 1) AS creator,
 (SELECT COALESCE(u.name,a.email) FROM course_events e JOIN accounts a ON e.actor=a.id LEFT JOIN authors u ON u.id=e.actor WHERE e.course=c.id AND action='Created' ORDER BY e.id LIMIT 1) AS authorName
 FROM library_courses c LEFT JOIN catalog_edits b ON b.course=c.id ` +
        (includeHidden ? "" : "WHERE published=1 ") +
        "ORDER BY id DESC",
    )
    .map((row) => ({
      ...row,
      slug: row.builtin || "course-" + row.id,
      lessons: JSON.parse(row.lessons),
      questions: JSON.parse(row.questions),
    }));
}
function courses(includeHidden = false) {
  const stored = library(includeHidden);
  const overrides = new Map(
    stored.filter((c) => c.builtin).map((c) => [c.slug, c]),
  );
  const all = [
    ...stored.filter((c) => !c.builtin),
    ...catalog.map((original) => ({
      ...original,
      builtin: original.slug,
      published: 1,
      ...overrides.get(original.slug),
    })),
  ];
  const bySlug = new Map(all.map((c) => [c.slug, c]));
  for (const c of all) {
    if (c.preparation)
      c.preparation = c.preparation.map((p) => ({
        ...p,
        title: bySlug.get(p.slug)?.title || p.title,
      }));
    if (c.mark)
      c.tasks = c.lessons.reduce(
        (n, l) => n + (l.practice ? 1 : 0) + (l.topics?.length || 0),
        0,
      );
  }
  return all;
}
function canEdit(user, c) {
  return (
    user?.role === "admin" ||
    (user?.role === "author" &&
      c.published === 1 &&
      user.account === c.creator &&
      !c.builtin)
  );
}
function overview(trainer) {
  const lessons = trainer
    ? db.all(
        "SELECT course,lesson FROM lesson_progress WHERE trainer=?",
        trainer,
      )
    : [];
  const attempts = trainer
    ? db.all(
        "SELECT course, COUNT(*) AS attempts, ROUND(MAX(100.0*score/total)) AS best FROM skill_attempts WHERE trainer=? GROUP BY course",
        trainer,
      )
    : [];
  return courses().map((c) => ({
    ...c,
    done: lessons.filter((l) => l.course === c.slug).map((l) => l.lesson),
    attempts: 0,
    ...attempts.find((a) => a.course === c.slug),
  }));
}
function grade(course, answers) {
  const score = course.questions.filter(
    (q, i) => q.correct === answers[i],
  ).length;
  const total = course.questions.length;
  return {
    score,
    total,
    answers,
    percent: Math.round((100 * score) / total),
    passed: score * 100 >= 80 * total,
  };
}
module.exports = { overview, grade, library, courses, canEdit };
