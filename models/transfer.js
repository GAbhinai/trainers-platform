const { DatabaseSync } = require("node:sqlite");
const { readFileSync } = require("node:fs");
const { isDeepStrictEqual } = require("node:util");
const schema = readFileSync(__dirname + "/../schema.sql", "utf8");
const tables = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)]
  .map(m => m[1]).filter(t => t !== "sessions" && t !== "trainer_photos");
tables.push("trainer_photos"); // Images reference trainers.

function values(row, keys) {
  return keys.map(k => row[k] instanceof Uint8Array ? Buffer.from(row[k]) : row[k]);
}

// Only run during a single-writer cutover, before accepting any web requests.
function transfer(source, target) {
  if (!source.prepare("SELECT 1 FROM accounts WHERE role='admin' AND active=1").get())
    throw Error("Missing source admin.");
  if (source.prepare("PRAGMA foreign_key_check").get() ||
      source.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
    throw Error("Source integrity check failed.");
  if (target.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get())
    throw Error("Migration requires an empty destination.");
  target.exec("CREATE TABLE migration_status (ready INTEGER NOT NULL)");
  target.exec("INSERT INTO migration_status VALUES (0)");
  target.exec(schema.replace(/^PRAGMA .*;$/gm, ""));
  let count = 0;
  for (const table of tables) {
    const keys = source.prepare("PRAGMA table_info(" + table + ")").all().map(c => c.name);
    if (!keys.length || keys.some(k => !/^\w+$/.test(k))) throw Error("Unexpected source schema.");
    const columns = keys.map(k => '"' + k + '"').join(",");
    const query = "SELECT " + columns + " FROM " + table + " ORDER BY rowid";
    const rows = source.prepare(query).all();
    const group = "(" + keys.map(() => "?").join(",") + ")";
    for (let i = 0; i < rows.length;) {
      const batch = rows.slice(i, i + (["trainer_photos","homepage_images","library_courses","course_events"].includes(table) ? 1 : 25));
      target.prepare("INSERT INTO " + table + " (" + columns + ") VALUES " +
        batch.map(() => group).join(",")).run(...batch.flatMap(r => values(r, keys)));
      i += batch.length;
    }
    const copied = target.prepare(query).all();
    if (copied.length !== rows.length ||
        rows.some((r,i) => !isDeepStrictEqual(values(r,keys),values(copied[i],keys))))
      throw Error("Transfer verification failed for " + table);
    count += rows.length;
  }
  if (target.prepare("PRAGMA foreign_key_check").get()) throw Error("Destination integrity check failed.");
  target.exec("UPDATE migration_status SET ready=1");
  return count;
}

function fromVolume(path, target) {
  const source = new DatabaseSync(path, {readOnly:true});
  try {
    source.exec("BEGIN");
    const count = transfer(source, target);
    console.log("Verified " + count + " records. Active sessions excluded.");
  } finally {
    source.close();
  }
}
module.exports = { transfer, fromVolume };
