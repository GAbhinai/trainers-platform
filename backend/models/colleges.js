const db = require("../../database/db");
const field = { label: "College name", type: "text", max: 140 };
const clean = (name) => name.trim().replace(/\s+/g, " ");
function id(name) {
  const value = clean(name);
  db.run("INSERT INTO colleges(name) VALUES (?) ON CONFLICT DO NOTHING", value);
  return db.one("SELECT id FROM colleges WHERE name=?", value).id;
}
function list(activeOnly = false) {
  return db.all(
    `SELECT c.id,c.name FROM colleges c ${activeOnly ? "WHERE EXISTS(SELECT 1 FROM students s JOIN accounts a ON s.id=a.id WHERE s.college_id=c.id AND a.active=1)" : ""} ORDER BY c.name COLLATE NOCASE`,
  );
}
function filter(value) {
  return typeof value === "string" && /^\d+$/.test(value)
    ? Number(value)
    : null;
}
module.exports = { field, clean, id, list, filter };
