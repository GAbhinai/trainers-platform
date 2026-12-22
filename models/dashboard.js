const db = require("./db");
const catalog = require("./catalog");

function overview({ q, status, page }) {
  const search = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const state = ["active", "inactive"].includes(status) ? status : "";
  const stats = db.one(
    `
    SELECT
      (SELECT COUNT(*) FROM trainers) AS trainers,
      (SELECT COUNT(*) FROM accounts WHERE role='trainer' AND active=1) AS active,
      (SELECT COUNT(*) FROM students) AS students,
      (SELECT COUNT(DISTINCT college_id) FROM students) AS colleges,
      (SELECT COUNT(*) FROM authors) AS authors,
      (SELECT COUNT(*) FROM library_courses WHERE published=0) AS drafts,
      ? - (SELECT COUNT(*) FROM catalog_edits)
        + (SELECT COUNT(*) FROM library_courses WHERE published=1) AS published
  `,
    catalog.length,
  );
  const from = ` FROM trainers t JOIN accounts a ON a.id=t.id
    WHERE (? = -1 OR a.active = ?)
    AND instr(lower(t.name || ' ' || t.title || ' ' || t.city || ' ' || t.skills || ' ' || a.email), lower(?)) > 0`;
  const active = state ? Number(state === "active") : -1;
  const args = [active, active, search];
  const total = db.one("SELECT COUNT(*) AS n" + from, ...args).n;
  const size = 10;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(pages, Math.max(1, Number.parseInt(page, 10) || 1));
  const trainers = db.all(
    "SELECT t.id,t.name,t.title,t.photo,t.portrait,a.active" +
      from +
      " ORDER BY t.id DESC LIMIT ? OFFSET ?",
    ...args,
    size,
    (current - 1) * size,
  );
  const messages = db.all("SELECT * FROM inquiries ORDER BY id DESC");
  const requests = db.all("SELECT * FROM join_requests ORDER BY id DESC");
  return { stats, trainers, messages, requests, search, state, total, pages, current };
}

module.exports = { overview };
