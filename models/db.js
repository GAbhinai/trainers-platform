const db = require("./storage").open();
const schema = require("node:fs").readFileSync(
  __dirname + "/../schema.sql",
  "utf8",
);
if (!db.cloud) db.exec(schema);
else db.exec(schema.match(/CREATE TABLE IF NOT EXISTS trainer_applications [^;]+;/)[0]);
if (
  !db
    .prepare("PRAGMA table_info(students)")
    .all()
    .some((c) => c.name === "college_id")
)
  db.exec(
    "ALTER TABLE students ADD COLUMN college_id INTEGER REFERENCES colleges(id)",
  );
db.exec("CREATE INDEX IF NOT EXISTS student_college ON students(college_id)");
const one = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
// SQLite requires rebuilding the old accounts table to extend its role constraint.
if (
  !one("SELECT sql FROM sqlite_master WHERE name='accounts'").sql.includes(
    "'student'",
  )
) {
  db.exec("PRAGMA foreign_keys=OFF");
  try {
    transaction(() => {
      const ddl = schema.match(/CREATE TABLE IF NOT EXISTS accounts [^;]+;/)[0];
      db.exec(ddl.replace("IF NOT EXISTS accounts", "accounts_new"));
      db.exec(`INSERT INTO accounts_new(id,email,hash,role,active)
    SELECT id,email,hash,role,active FROM accounts;
    DROP TABLE accounts;
    ALTER TABLE accounts_new RENAME TO accounts;`);
      // Preserve IDs and test snapshots while widening learner references to accounts.
      for (const table of ["lesson_progress", "skill_attempts"]) {
        const start = schema.indexOf(
          "CREATE TABLE IF NOT EXISTS " + table + " (",
        );
        const create = schema.slice(start, schema.indexOf(";", start));
        db.exec(create.replace("IF NOT EXISTS " + table, table + "_new"));
        db.exec(
          "INSERT INTO " +
            table +
            "_new SELECT * FROM " +
            table +
            "; DROP TABLE " +
            table +
            "; ALTER TABLE " +
            table +
            "_new RENAME TO " +
            table,
        );
      }
      db.exec(
        "CREATE INDEX trainer_attempts ON skill_attempts(trainer,course,id)",
      );
      if (one("PRAGMA foreign_key_check"))
        throw Error("Account migration failed integrity check");
    });
  } finally {
    db.exec("PRAGMA foreign_keys=ON");
  }
}
const trainerColumns = new Set(
  all("PRAGMA table_info(trainers)").map((c) => c.name),
);
for (const column of ["portfolio", "linkedin", "instagram", "delivery_mode"]) {
  if (!trainerColumns.has(column))
    db.exec(
      "ALTER TABLE trainers ADD COLUMN " + column + " TEXT NOT NULL DEFAULT ''",
    );
}
// Table and field names come exclusively from the form definitions.
function save(table, data, id, trainer) {
  const keys = Object.keys(data),
    values = Object.values(data);
  if (id)
    return run(
      "UPDATE " +
        table +
        " SET " +
        keys.map((k) => k + "=?").join(",") +
        " WHERE id=?" +
        (trainer ? " AND trainer=?" : ""),
      ...values,
      id,
      ...(trainer ? [trainer] : []),
    );
  return run(
    "INSERT INTO " +
      table +
      " (" +
      keys.join(",") +
      ") VALUES (" +
      keys.map(() => "?").join(",") +
      ")",
    ...values,
  ).lastInsertRowid;
}
const base = "SELECT t.*,a.active FROM trainers t JOIN accounts a ON a.id=t.id";
const directory = () => all(base + " WHERE a.active=1 ORDER BY t.id");
const profile = (id) => one(base + " WHERE t.id=?", id);
module.exports = { one, all, run, transaction, save, base, directory, profile };
