const { randomBytes, createHash } = require("node:crypto");
const db = require("../../database/db");

function digest(code) {
  return createHash("sha256").update(code.trim()).digest("hex");
}

function generate(account, expires = null) {
  const code = randomBytes(18).toString("base64url");
  db.run("INSERT INTO admin_recovery(account,digest,expires) VALUES (?,?,?)",
    account, digest(code), expires);
  return code;
}

function replace(session, savedHash) {
  return db.transaction(() => {
    if (!db.one(`SELECT 1 FROM accounts a JOIN sessions s ON s.account=a.id
        WHERE a.id=? AND a.role='admin' AND a.active=1 AND a.hash=? AND s.token=? AND s.expires>?`,
      session.account, savedHash, session.token, Date.now())) return null;
    db.run("DELETE FROM admin_recovery WHERE account=?", session.account);
    return Array.from({ length: 5 }, () => generate(session.account));
  });
}

function redeem(email, code, replacement) {
  return db.transaction(() => {
    const found = db.one(`SELECT a.id FROM accounts a JOIN admin_recovery r ON a.id=r.account
      WHERE a.email=? AND a.role='admin' AND a.active=1 AND r.digest=?
      AND (r.expires IS NULL OR r.expires>?)`, email, digest(code), Date.now());
    if (!found) return false;
    db.run("DELETE FROM admin_recovery WHERE account=? AND (digest=? OR expires IS NOT NULL)", found.id, digest(code));
    db.run("UPDATE accounts SET hash=? WHERE id=?", replacement, found.id);
    db.run("DELETE FROM sessions WHERE account=?", found.id);
    return true;
  });
}
module.exports = { generate, replace, redeem };

// Emergency recovery requires access to the actual server and its private database.
if (require.main === module) {
  const email = process.argv[2] || "";
  const admin = db.one("SELECT id FROM accounts WHERE email=? AND active=1 AND role='admin'", email);
  if (!admin) throw Error("Provide the active administrator email.");
  const code = db.transaction(() => {
    db.run("DELETE FROM admin_recovery WHERE account=? AND expires IS NOT NULL", admin.id);
    return generate(admin.id, Date.now() + 10 * 60 * 1000);
  });
  console.log("Single-use code valid for ten minutes:", code);
}
