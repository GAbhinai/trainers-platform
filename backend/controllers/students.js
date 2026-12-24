const db = require("../../database/db");
const colleges = require("../models/colleges");
const { courses, overview } = require("../models/learning");
const { missing } = require("./portfolio");

function list(req, res) {
  const selected = colleges.filter(req.query.college);
  const q =
    typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
  const published = JSON.stringify(courses().map((c) => c.slug));
  const students = db.all(
    `
    WITH visible AS (SELECT value FROM json_each(?))
    SELECT s.id,s.name,c.name college,
      (SELECT count(*) FROM lesson_progress p WHERE p.trainer=s.id AND p.course IN visible) lessons,
      (SELECT count(*) FROM skill_attempts t WHERE t.trainer=s.id AND t.course IN visible) attempts
    FROM students s JOIN accounts a ON s.id=a.id LEFT JOIN colleges c ON c.id=s.college_id
    WHERE a.active=1 AND a.role='student' AND (? IS NULL OR coalesce(c.id,0)=?) AND instr(lower(s.name),lower(?))>0
    ORDER BY c.name COLLATE NOCASE,s.name COLLATE NOCASE,s.id`,
    published,
    selected,
    selected,
    q,
  );
  res.render("students", {
    title: "Students",
    students,
    q,
    student: null,
    selected,
    colleges: colleges.list(true),
  });
}

function detail(req, res) {
  const student = db.one(
    `SELECT s.name,s.id,a.active,c.name college FROM students s JOIN accounts a ON s.id=a.id LEFT JOIN colleges c ON c.id=s.college_id
    WHERE s.id=? AND a.role='student' AND (a.active=1 OR ?='admin')`,
    req.params.id,
    req.session.role,
  );
  if (!student) return missing(res);
  const activity = overview(student.id).filter(
    (c) => c.done.length || c.attempts,
  );
  res.render("students", { title: "Student progress", student, activity });
}
module.exports = { list, detail };
