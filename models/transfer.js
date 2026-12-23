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
  const started = target.prepare("SELECT 1 FROM sqlite_master WHERE name='migration_status'").get();
  if (started) {
    const state = target.prepare("SELECT ready FROM migration_status").all();
    if (state.length !== 1 || state[0].ready !== 0)
      throw Error("Migration requires an empty destination.");
    const admin = target.prepare("SELECT id,email FROM accounts WHERE role='admin' ORDER BY id LIMIT 1").get();
    if (admin && !source.prepare("SELECT 1 FROM accounts WHERE id=? AND email=? AND role='admin'").get(admin.id,admin.email))
      throw Error("Different migration source.");
  } else {
    if (target.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get())
      throw Error("Migration requires an empty destination.");
    target.exec("CREATE TABLE migration_status (ready INTEGER NOT NULL)");
    target.exec("INSERT INTO migration_status VALUES (0)");
  }
  target.exec(schema.replace(/^PRAGMA .*;$/gm, ""));
  let count = 0;
  for (const table of tables) {
    const keys = source.prepare("PRAGMA table_info(" + table + ")").all().map(c => c.name);
    if (!keys.length && table === "trainer_applications") continue; // Earlier installations
    if (!keys.length || keys.some(k => !/^\w+$/.test(k))) throw Error("Unexpected source schema.");
    const columns = keys.map(k => '"' + k + '"').join(",");
    const query = "SELECT " + columns + " FROM " + table + " ORDER BY rowid";
    const rows = source.prepare(query).all();
    // Use explicit aliases so driver metadata never supplies a column name.
    const projection = keys.map((k,i) => '"' + k + '" AS v' + i).join(",");
    const read = () => target.prepare("SELECT " + projection + " FROM " + table + " ORDER BY rowid").all()
      .map(r => Object.fromEntries(keys.map((k,i) => [k,r["v"+i]])));
    const same = (a,b) => isDeepStrictEqual(values(a,keys),values(b,keys));
    const complete = copied => copied.length === rows.length && rows.every((r,i) => same(r,copied[i]));
    if (started && complete(read())) {
      count += rows.length;
      continue;
    }
    const update = started ? " ON CONFLICT DO UPDATE SET " +
      keys.map(k => '"' + k + '"=excluded."' + k + '"').join(",") : "";
    const group = "(" + keys.map(() => "?").join(",") + ")";
    for (let i = 0; i < rows.length;) {
      const batch = rows.slice(i, i + (["trainer_photos","homepage_images","library_courses","course_events"].includes(table) ? 1 : 25));
      target.prepare("INSERT INTO " + table + " (" + columns + ") VALUES " +
        batch.map(() => group).join(",") + update).run(...batch.flatMap(r => values(r, keys)));
      i += batch.length;
    }
    let copied = read();
    if (!complete(copied)) {
      target.sync();
      copied = read();
      if (!complete(copied)) {
        const i = rows.findIndex((r,i) => !copied[i] || !same(r,copied[i]));
        const field = copied[i] && keys.find(k => !isDeepStrictEqual(values(rows[i],[k]),values(copied[i],[k])));
        const info = field === "action" ? [rows[i][field],copied[i][field]].map(v =>
          ["Created","Edited","Unpublished","Published"].includes(v) ? v : typeof v).join("/") : "";
        throw Error(`Mismatch in ${table} source=${rows.length} destination=${copied.length} row=${i} field=${field} ${info}`);
      }
    }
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
