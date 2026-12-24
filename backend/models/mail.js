const db = require("../../database/db");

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
  return queue(admin.email, data.email, "New " + type, body);
}

// Reuse the stored request, never a public resubmission's replacement details.
function remind(id) {
  if (!enabled()) return false;
  return db.transaction(() => {
    const item = db.one("SELECT * FROM join_requests WHERE id=?", id);
    if (!item) return false;
    const existing = db.one(`SELECT id FROM outgoing_mail WHERE subject='New student join request'
      AND reply_to=? COLLATE NOCASE AND recipient=(SELECT email FROM accounts
        WHERE active=1 AND role='admin' ORDER BY id LIMIT 1) ORDER BY id DESC LIMIT 1`, item.email);
    if (!existing) return notifyAdmin("student join request", item);
    db.run("UPDATE outgoing_mail SET attempts=0,next_try=0 WHERE id=? AND attempts>=4",existing.id);
    return true;
  });
}

function failure(status, message = "") {
  if (/unrecognised IP|unauthori[sz]ed IP|IP address/i.test(message)) return "Brevo blocked the server IP";
  if (status === 401) return "Brevo rejected authentication";
  if (status === 403) return "Brevo denied access";
  if (status === 429) return "Brevo rate limit reached";
  if (/sender|not verified/i.test(message)) return "Check sender verification in Brevo";
  return "Brevo HTTP " + status;
}

let lastFailure = "";
async function report(email, send = fetch, messageId = "") {
  if (!enabled()) return "Email is disabled";
  try {
    const query = new URLSearchParams({email,days:"1",limit:"100",sort:"desc"});
    const response = await send("https://api.brevo.com/v3/smtp/statistics/events?" + query, {
      headers: {"api-key":process.env.BREVO_API_KEY.trim()}, redirect:"error", signal:AbortSignal.timeout(5000)
    });
    const data = await response.json();
    if (!response.ok) return failure(response.status, data.message);
    // A provider may change the sender for free mailbox domains or strip ID brackets.
    const normalize = value => String(value || "").replace(/^<|>$/g,"");
    const events = (data.events || []).filter(e =>
      e.email?.toLowerCase() === email.toLowerCase() &&
      (!messageId || normalize(e.messageId || e["message-id"]) === normalize(messageId)));
    const names = ["delivered","blocked","invalid","deferred","hardBounce","softBounce","error","requests","request","hard_bounce","soft_bounce"];
    const summary = names.map(name => [name, events.filter(e=>e.event===name).length])
      .filter(([,count])=>count).map(([name,count])=>name+" "+count);
    // Brevo returns newest first. Only show troubleshooting advice for the latest outcome.
    const outcomes = events.filter(e=>names.includes(e.event) && !/^requests?$/.test(e.event));
    const latest = outcomes[0];
    if (latest) {
      summary.unshift("Latest outcome " + latest.event);
      if (/sender|not verified/i.test(latest.reason)) summary.push("Check sender verification");
      if (/suspended|not activated|not active/i.test(latest.reason)) summary.push("Check transactional account activation");
      if (/spf|dkim|dmarc/i.test(latest.reason)) summary.push("Check domain authentication");
    }
    if (!messageId) {
      const student = outcomes.find(e=>e.subject==="New student join request");
      if (student) summary.unshift("Latest student notification " + student.event);
    }
    return summary.join(", ") || "No matching delivery events";
  } catch {
    return "Brevo activity unavailable";
  }
}

async function checkNotifications() {
  const admin = db.one("SELECT email FROM accounts WHERE role='admin' AND active=1 ORDER BY id LIMIT 1");
  if (!admin) return;
  const counts = db.one(`SELECT count(*) AS requests,
    count(CASE WHEN created >= datetime('now','-1 hour') THEN 1 END) AS recent
    FROM join_requests`);
  const student = db.one(`SELECT count(*) AS unsent FROM outgoing_mail WHERE subject='New student join request'`);
  console.log("Mail health", JSON.stringify({...status(),...counts,...student,
    senderIsAdmin:admin.email.toLowerCase()===process.env.MAIL_FROM?.toLowerCase(),
    activity:await report(admin.email)}));
}

function decision(email, approved, contact, role="Student") {
  return queue(email, contact, role+" access request update",
    approved
      ? role==="Trainer" ? "Your trainer application was approved. Open Trainer Login and sign in with the email and password you used to apply."
        : "Your student request was approved. The admin will share your login privately. You can then sign in through Student Login."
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
      headers: { "api-key": process.env.BREVO_API_KEY.trim(), "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { email: process.env.MAIL_FROM }, to: [{ email: job.recipient }],
        replyTo: { email: job.reply_to }, subject: job.subject, textContent: job.body,
      }),
    });
    if (response.ok) {
      db.run("DELETE FROM outgoing_mail WHERE id=?", job.id);
      lastFailure = "";
      const label = job.subject === "New student join request" ? "Student notification" :
        job.subject.startsWith("Test email from ") ? "Admin test" : "";
      if (process.env.NODE_ENV === "production" && label) {
        console.log(label, "accepted by Brevo");
        const info = await response.json().catch(()=>null);
        if (info?.messageId) {
          const check = async (attempt) => {
            const result = await report(job.recipient, fetch, info.messageId);
            console.log(label, "status", result);
            if (attempt < 2 && !/Latest outcome (delivered|blocked|invalid|error|hardBounce|hard_bounce)/.test(result))
              setTimeout(check, attempt ? 120000 : 40000, attempt+1).unref();
          };
          setTimeout(check, 20000, 0).unref();
        }
      }
      return;
    }
    const detail = await response.json?.().catch(()=>null);
    lastFailure = failure(response.status,detail?.message);
    console.warn("Mail delivery", lastFailure);
    if (response.status < 500 && response.status !== 429) {
      db.run("UPDATE outgoing_mail SET attempts=4 WHERE id=?", job.id);
      return;
    }
  } catch {
    lastFailure = "Mail delivery interrupted";
    // Keep request bodies, addresses and credentials out of logs.
  }
  db.run("UPDATE outgoing_mail SET next_try=? WHERE id=?",
    Date.now() + 30000 * 4 ** (job.attempts - 1), job.id);
}

function status() {
  return {
    enabled: enabled(),
    lastFailure,
    pending: db.one("SELECT count(*) AS n FROM outgoing_mail WHERE attempts<4").n,
    failed: db.one("SELECT count(*) AS n FROM outgoing_mail WHERE attempts>=4").n,
  };
}
module.exports = { enabled, queue, notifyAdmin, decision, deliver, status, remind, report, checkNotifications };
