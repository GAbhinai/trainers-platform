const db = require("../../database/db");
const { courses } = require("./learning");

function roster({ q, status, page, city, mode }, grouped = true) {
  const search = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const state = ["active", "inactive"].includes(status) ? status : "";
  const modes = require("./forms").profile.delivery_mode.type;
  const cities = grouped ? db.all("SELECT DISTINCT city FROM trainers ORDER BY city COLLATE NOCASE").map(r=>r.city) : [];
  city = cities.includes(city) ? city : "";
  mode = grouped && modes.includes(mode) ? mode : "";
  const from = ` FROM trainers t JOIN accounts a ON a.id=t.id
    WHERE (? = -1 OR a.active = ?)
    AND (?='' OR t.city=?) AND (?='' OR t.delivery_mode=? OR EXISTS (
      SELECT 1 FROM courses WHERE trainer=t.id AND mode=?))
    AND instr(lower(t.name || ' ' || t.title || ' ' || t.city || ' ' || t.skills || ' ' || a.email), lower(?)) > 0`;
  const active = state ? Number(state === "active") : -1;
  const args = [active, active, city, city, mode, mode, mode, search];
  const total = db.one("SELECT COUNT(*) AS n" + from, ...args).n;
  const size = 10;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(pages, Math.max(1, Number.parseInt(page, 10) || 1));
  const order = grouped ? "t.city COLLATE NOCASE,t.city,t.name COLLATE NOCASE,t.id" : "t.id DESC";
  const trainers = db.all(
    "SELECT t.id,t.name,t.title,t.photo,t.portrait,t.city,t.delivery_mode,a.email,a.active" +
      from + " ORDER BY " + order + " LIMIT ? OFFSET ?", ...args, size, (current-1)*size);
  return { trainers, search, state, total, pages, current, city, cities, mode, modes };
}
function overview(query) {
  const stats = db.one(
    `
    SELECT
      (SELECT COUNT(*) FROM trainers) AS trainers,
      (SELECT COUNT(*) FROM accounts WHERE role='trainer' AND active=1) AS active,
      (SELECT COUNT(*) FROM students) AS students,
      (SELECT COUNT(DISTINCT college_id) FROM students) AS colleges,
      (SELECT COUNT(*) FROM authors) AS authors,
      (SELECT COUNT(*) FROM library_courses WHERE published=0) AS drafts,
      ? AS published
  `,
    courses().length,
  );
  const messages = db.all("SELECT * FROM inquiries ORDER BY id DESC");
  const requests = db.all("SELECT * FROM join_requests ORDER BY id DESC");
  return { stats, messages, requests, ...roster(query, false) };
}

module.exports = { overview, roster };
