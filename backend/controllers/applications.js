const db = require("../../database/db");
const mail = require("../models/mail");
const { profile, email, password } = require("../models/forms");
const { hash, random } = require("../models/password");
const { createHash } = require("node:crypto");
const prefix = "Trainer join request\n";
const digest = (value) => createHash("sha256").update(value).digest("hex");
const lookup = (id) =>
  db.one(
    "SELECT i.*,a.profile,a.password_hash,a.image,a.version FROM inquiries i LEFT JOIN trainer_applications a ON i.id=a.inquiry WHERE i.id=? AND instr(i.message,?)=1",
    id,
    prefix,
  );
const version = (item) =>
  item.version ||
  digest(JSON.stringify([item.id, item.created, item.email, item.message]));
const account = (address) =>
  db.one("SELECT 1 FROM accounts WHERE email=?", address);
const notice = (res, status, title) =>
  res.status(status).render("notice", { title });
const pending = (address) =>
  db.one(
    "SELECT 1 FROM trainer_applications a JOIN inquiries i ON a.inquiry=i.id WHERE i.email=? COLLATE NOCASE AND a.profile IS NOT NULL",
    address,
  );

function invited(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return;
  return db.one(
    "SELECT i.id,i.email,i.name FROM trainer_applications a JOIN inquiries i ON i.id=a.inquiry WHERE a.invite_digest=? AND a.expires>? AND a.profile IS NULL",
    digest(token),
    Date.now(),
  );
}

async function apply(req, res, { form, readPhoto }) {
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer");
  const token = req.query.invite;
  const prior = invited(token);
  if (token !== undefined && !prior)
    return notice(
      res,
      410,
      "This link has expired or was used. Contact the admin.",
    );
  const { image, photoError } = await readPhoto(req);
  const fields = {
    name: profile.name,
    email,
    ...profile,
    password,
    confirm: { ...password, label: "Confirm password" },
  };
  let error = photoError;
  if (req.method === "POST") {
    if (prior && req.body.email !== prior.email) return res.sendStatus(409);
    if (req.body.password !== req.body.confirm) error = "Passwords must match.";
    else if (
      typeof req.body.email === "string" &&
      (account(req.body.email.trim()) || pending(req.body.email.trim()))
    )
      error =
        "This email already has an account or pending application. Sign in or contact the admin.";
  }
  return form(
    req,
    res,
    {
      title: "Trainer application",
      contactPage: true,
      applying: true,
      fields,
      photoError: error,
      currentPhoto: "",
      requestEmail: prior?.email,
      values: prior ? { name: prior.name, email: prior.email } : {},
      hint: "Complete your profile for the admin to review. Your profile and photo will be public only after approval.",
      submit: "Submit trainer application",
    },
    async ({ email, password, confirm, ...details }) => {
      const password_hash = await hash(password);
      return db.transaction(() => {
        if (prior && !invited(token)) return "/contact?type=trainer";
        if (account(email) || pending(email)) return "/contact?type=trainer";
        const message =
          details.title + " · " + details.city + "\n" + details.skills;
        const row = { name: details.name, email, message: prefix + message };
        let inquiry;
        if (prior) {
          inquiry = prior.id;
          db.run(
            "UPDATE inquiries SET name=?,message=?,created=CURRENT_TIMESTAMP WHERE id=?",
            details.name,
            row.message,
            inquiry,
          );
          db.run("DELETE FROM trainer_applications WHERE inquiry=?", inquiry);
        } else inquiry = db.save("inquiries", row);
        db.save("trainer_applications", {
          inquiry,
          version: random(),
          profile: JSON.stringify(details),
          password_hash,
          image: image || null,
        });
        mail.notifyAdmin("trainer join request", {
          name: details.name,
          email,
          message,
        });
        return "/thanks?type=trainer";
      });
    },
  );
}

function review(req, res) {
  res.set("Cache-Control", "no-store");
  const id = Number(req.query.request);
  if (!Number.isSafeInteger(id) || id < 1) return res.sendStatus(404);
  const item = lookup(id);
  if (!item) return res.sendStatus(404);
  if (req.method !== "POST") {
    return res.render("application", {
      title: "Review trainer request",
      name: item.name,
      email: item.email,
      created: item.created,
      summary: item.message.slice(prefix.length),
      version: version(item),
      fields: profile,
      details: item.profile ? JSON.parse(item.profile) : null,
      image: item.image
        ? "data:image/webp;base64," + Buffer.from(item.image).toString("base64")
        : "",
      mailEnabled: mail.enabled(),
      sent: req.query.sent === "1",
      hasAccount: !!account(item.email),
    });
  }
  const result = db.transaction(() => {
    const current = lookup(id);
    if (!current || version(current) !== req.body.version) return 409;
    const action = req.body.decision;
    if (action === "invite" && !current.profile && mail.enabled()) {
      const token = random();
      const origin =
        process.env.RENDER_EXTERNAL_URL ||
        process.env.PUBLIC_URL ||
        (process.env.RENDER
          ? "https://skillfolio-trainers.onrender.com"
          : "http://127.0.0.1:" + (process.env.PORT || 3100));
      const link = new URL("/contact?type=trainer&invite=" + token, origin);
      db.run(
        "INSERT OR REPLACE INTO trainer_applications(inquiry,version,invite_digest,expires) VALUES(?,?,?,?)",
        id,
        random(),
        digest(token),
        Date.now() + 7 * 86400000,
      );
      mail.queue(
        current.email,
        res.locals.contactEmail,
        "Complete your trainer application",
        "Please complete your trainer profile and choose a password for admin review. This private link expires in 7 days.\n\n" +
          link,
      );
      return "/manage/new?request=" + id + "&sent=1";
    }
    if (action === "approve") {
      if (!current.profile || account(current.email)) return 409;
      const trainer = db.save("accounts", {
        role: "trainer",
        email: current.email,
        hash: current.password_hash,
      });
      db.save("trainers", { ...JSON.parse(current.profile), id: trainer });
      require("./portfolio").savePortrait(trainer, current.image, false);
    } else if (action !== "decline") return 400;
    db.run("DELETE FROM trainer_applications WHERE inquiry=?", id);
    db.run("DELETE FROM inquiries WHERE id=?", id);
    mail.decision(
      current.email,
      action === "approve",
      res.locals.contactEmail,
      "Trainer",
    );
    return "/manage/trainers?decision=" + action + "#trainer-requests";
  });
  if (typeof result === "number")
    return notice(
      res,
      result,
      "Request unavailable or changed. Reopen the request before deciding.",
    );
  return res.redirect(303, result);
}
module.exports = { apply, review };
