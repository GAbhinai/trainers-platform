const db = require("../../database/db");
const { courses } = require("../models/learning");
module.exports = function leaderboard(req, res) {
  if (req.session.role !== "student") return res.sendStatus(403);
  const options = courses().filter((c) => c.questions.length);
  const selected = options.find((c) => c.slug === req.query.course);
  const ids = selected ? [selected.slug] : options.map((c) => c.slug);
  const college = db.one(
    "SELECT c.id,c.name FROM students s JOIN colleges c ON c.id=s.college_id WHERE s.id=?",
    req.session.account,
  );
  const rows = db.all(
    `
    WITH best AS (
      SELECT trainer, course, max(round(100.0*score/total)) points
      FROM skill_attempts WHERE course IN (SELECT value FROM json_each(?))
      GROUP BY trainer, course
    ), totals AS (
      SELECT s.id, s.name, count(*) tests, cast(sum(b.points) as integer) points
      FROM best b JOIN students s ON s.id=b.trainer JOIN accounts a ON a.id=s.id
      WHERE a.active=1 AND a.role='student' AND (s.college_id=? OR s.id=?) GROUP BY s.id
    )
    SELECT *,rank() OVER(ORDER BY points DESC) place FROM totals
    ORDER BY points DESC,name COLLATE NOCASE,id
  `,
    JSON.stringify(ids),
    college?.id ?? null,
    req.session.account,
  );
  const me = rows.find((row) => row.id === req.session.account);
  res.render("leaderboard", {
    title: "Leaderboard",
    college,
    rows,
    options,
    selected,
    me,
  });
};
