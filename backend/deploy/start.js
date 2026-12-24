const fs = require("node:fs");
const path = require("node:path");

async function start() {
  // During cutover, serve no local accounts or writable data on Render.
  const forward = process.env.RAILWAY_SERVICE_ID && process.env.FORWARD_TO_RENDER === "yes";
  if (forward || (process.env.RENDER && !process.env.TURSO_DATABASE_URL && !process.env.TURSO_AUTH_TOKEN)) {
    const origin = forward ? "https://skillfolio-trainers.onrender.com" : "https://skillfolio-web-production.up.railway.app";
    const app = require("express")();
    app.get("/healthz", (req,res) => res.json({mode:"redirect", databaseReady:false}));
    app.use((req,res) => {
      res.set("Cache-Control", "no-store");
      if (req.method !== "GET" && req.method !== "HEAD") return res.sendStatus(503);
      res.redirect(302, origin + req.originalUrl);
    });
    app.listen(process.env.PORT || 10000, "0.0.0.0");
    return;
  }
  if (process.env.NODE_ENV !== "production" ||
      !path.isAbsolute(process.env.DATABASE || "")) {
    throw Error("Set NODE_ENV=production and an absolute persistent DATABASE path.");
  }
  const directory = path.dirname(process.env.DATABASE);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (process.getuid?.() === 0) {
    // Docker volumes may initially belong to root. Use only the dedicated folder.
    if (directory !== "/data/skillfolio") throw Error("Unexpected container data directory.");
    process.setgroups([]);
    fs.chownSync(directory, 1000, 1000);
    process.setgid(1000);
    process.setuid(1000);
  }
  const db = require("../../database/db");
  if (!db.one("SELECT 1 FROM accounts LIMIT 1")) {
    if (process.env.RENDER || process.env.TURSO_DATABASE_URL)
      throw Error("Turso has no migrated accounts. Refusing to start an empty site.");
    if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD ||
        process.env.ADMIN_EMAIL.toLowerCase().endsWith("@example.com")) {
      throw Error("Set a real ADMIN_EMAIL and a private ADMIN_PASSWORD for first start.");
    }
    await require("../../database/seed")();
  }
  for (const key of ["ADMIN_EMAIL", "ADMIN_PASSWORD", "TRAINER_PASSWORD", "AUTHOR_PASSWORD", "STUDENT_PASSWORD"])
    delete process.env[key];
  if (!db.one("SELECT 1 FROM accounts WHERE active=1 AND role='admin'"))
    throw Error("No active administrator. Check the database before starting.");
  const port = Number(process.env.PORT || 3100);
  const server = require("../server").listen(port, process.env.HOST || "127.0.0.1",
    () => console.log("Application ready on port " + port));
  for (const signal of ["SIGTERM", "SIGINT"]) {
    process.once(signal, () => server.close());
  }
}

start().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
