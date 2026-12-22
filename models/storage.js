const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

function connect(url, token) {
  if (!/^libsql:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.turso\.io$/i.test(url) || !token?.trim())
    throw Error("Provide the Turso database URL and a database-scoped token.");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trainer-replica-"));
  const Database = require("libsql");
  const replica = new Database(path.join(dir, "replica.db"), {
    syncUrl: url, authToken: token, readYourWrites: true, offline: false,
  });
  replica.sync();
  return adapt(replica, true);
}

function clean(row) {
  if (row) delete row._metadata;
  return row;
}
function adapt(driver, cloud = false) {
  // Bind positional values as an array, including single buffers and nulls.
  return {
    cloud,
    exec: sql => driver.exec(sql),
    prepare(sql) {
      const stmt = driver.prepare(sql);
      const bind = args => args.map(v => v instanceof Uint8Array ? Buffer.from(v) : v);
      return {
        all: (...args) => stmt.all(bind(args)).map(clean),
        get: (...args) => clean(stmt.get(bind(args))),
        run: (...args) => stmt.run(bind(args)),
      };
    },
  };
}
function open() {
  if (process.env.NODE_ENV === "test" && process.env.DATABASE === ":memory:") {
    if (process.env.TEST_LIBSQL === "1") return adapt(new (require("libsql"))(":memory:"));
    return new DatabaseSync(":memory:");
  }
  if (process.env.TURSO_DATABASE_URL || process.env.TURSO_AUTH_TOKEN || process.env.RENDER)
    return connect(process.env.TURSO_DATABASE_URL, process.env.TURSO_AUTH_TOKEN);
  return new DatabaseSync(process.env.DATABASE || "portfolio.sqlite");
}
module.exports = { open, adapt, connect };
