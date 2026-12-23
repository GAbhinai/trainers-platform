const db = require("./db");

function enabled() {
  return !!process.env.BREVO_API_KEY?.trim() &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.MAIL_FROM || "");
}

function queue(recipient, replyTo, subject, body) {
  if (!enabled()) return false;
  db.save("outgoing_mail", {
    recipient, reply_to: replyTo, subject, body,
  });
  return true;
}

function notifyAdmin(type, data) {
  const admin = db.one("SELECT email FROM accounts WHERE role='admin' AND active=1 ORDER BY id LIMIT 1");
  if (!admin) return;
  const body = [
    "A new " + type + " was submitted.",
    "Name: " + data.name,
    "Email: " + data.email,
    data.college && "College: " + data.college,
    data.course && "Course: " + data.course,
    data.message && "\nMessage from the requester:\n" + data.message,
    "\nOpen the admin dashboard to review and respond.",
  ].filter(Boolean).join("\n");
  queue(admin.email, data.email, "New " + type, body);
}

function decision(email, approved, contact, role="Student") {
  return queue(email, contact, role+" access request update",
    approved
      ? "Your "+role.toLowerCase()+" request was approved. The admin will share your login privately. You can then sign in through "+role+" Login."
      : "Your "+role.toLowerCase()+" request was declined. Reply to this email if you have questions.");
}

// Claim a single item before awaiting the provider. Delete accepted payloads.
async function deliver(send = fetch) {
  if (!enabled()) return;
  const now = Date.now();
  // Read locally first so an idle Render service never polls Turso with writes.
  if (!db.one("SELECT 1 FROM outgoing_mail WHERE attempts<4 AND next_try<=? LIMIT 1", now)) return;
  const job = db.one(`UPDATE outgoing_mail SET attempts=attempts+1, next_try=?
    WHERE id=(SELECT id FROM outgoing_mail WHERE attempts<4 AND next_try<=? ORDER BY id LIMIT 1)
    RETURNING *`, now + 60000, now);
  if (!job) return;
  try {
    const response = await send("https://api.brevo.com/v3/smtp/email", {
      method: "POST", signal: AbortSignal.timeout(10000), redirect: "error",
      headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { email: process.env.MAIL_FROM }, to: [{ email: job.recipient }],
        replyTo: { email: job.reply_to }, subject: job.subject, textContent: job.body,
      }),
    });
    if (response.ok) {
      db.run("DELETE FROM outgoing_mail WHERE id=?", job.id);
      return;
    }
    if (response.status < 500 && response.status !== 429) {
      db.run("UPDATE outgoing_mail SET attempts=4 WHERE id=?", job.id);
      return;
    }
  } catch {
    // Keep request bodies, addresses and credentials out of logs.
  }
  db.run("UPDATE outgoing_mail SET next_try=? WHERE id=?",
    Date.now() + 30000 * 4 ** (job.attempts - 1), job.id);
}

function status() {
  return {
    enabled: enabled(),
    pending: db.one("SELECT count(*) AS n FROM outgoing_mail WHERE attempts<4").n,
    failed: db.one("SELECT count(*) AS n FROM outgoing_mail WHERE attempts>=4").n,
  };
}
module.exports = { enabled, queue, notifyAdmin, decision, deliver, status };
