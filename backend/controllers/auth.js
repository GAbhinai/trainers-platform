const { one, run, transaction } = require("../../database/db");
const { random, verify, hash } = require("../models/password");
const { email, password, validate } = require("../models/forms");
const digest = (v) =>
  require("node:crypto").createHash("sha256").update(v).digest("hex");
const secure = process.env.NODE_ENV === "production";
const cookie = secure ? "__Host-session" : "sid";
function issue(res, id = null) {
  const token = random(),
    csrf = random(),
    maxAge = id ? 28800000 : 3600000;
  run("DELETE FROM sessions WHERE expires<=?", Date.now());
  run(
    "INSERT INTO sessions VALUES (?,?,?,?)",
    digest(token),
    id,
    csrf,
    Date.now() + maxAge,
  );
  res.cookie(cookie, token, {
    secure,
    httpOnly: true,
    sameSite: "lax",
    maxAge,
  });
  res.locals.csrf = csrf;
}
function session(req, res, next) {
  res.set("Cache-Control", "no-store");
  const raw = req.headers.cookie
    ?.split(/; */)
    .find((x) => x.startsWith(cookie + "="))
    ?.slice(cookie.length + 1);
  const s =
    raw &&
    one(
      "SELECT s.*,a.role FROM sessions s LEFT JOIN accounts a ON a.id=s.account WHERE token=? AND expires>? AND (account IS NULL OR active=1)",
      digest(raw),
      Date.now(),
    );
  res.locals.user = s?.account ? s : null;
  res.locals.csrf = s?.csrf;
  res.locals.path = req.path;
  req.session = s;
  if (req.method === "POST" && (!s || s.csrf !== req.body?.csrf))
    return res.status(403).render("notice", {
      title: "Session expired. Reload the form and try again.",
    });
  if (
    !s &&
    (/^\/courses\/[a-z0-9-]+\/test\/?$/.test(req.path) ||
      [
        "/login",
        "/trainer/login",
        "/admin/login",
        "/admin/forgot-password",
        "/author/login",
        "/student/login",
        "/contact",
      ].includes(req.path.replace(/\/$/, "")))
  )
    issue(res);
  next();
}
function protect(req, res, next) {
  if (!req.session?.account) return res.redirect("/login");
  next();
}
function admin(req, res, next) {
  if (req.session.role !== "admin") return res.sendStatus(403);
  next();
}
const login = (role) => async (req, res) => {
  const label = {
    admin: "Admin",
    trainer: "Trainer",
    author: "Course author",
    student: "Student",
  }[role];
  const values = req.body || {};
  if (req.method === "POST") {
    const a = one(
      "SELECT * FROM accounts WHERE email=? AND role=COALESCE(?,role)",
      String(values.email).trim(),
      role,
    );
    if (
      (await verify(String(values.password).slice(0, 129), a?.hash)) &&
      a.active &&
      one(
        "SELECT 1 FROM accounts WHERE id=? AND active=1 AND hash=? AND email=?",
        a.id,
        a.hash,
        a.email,
      )
    ) {
      logoutSession(req);
      issue(res, a.id);
      return res.redirect(
        303,
        a.role === "student"
          ? "/courses"
          : a.role === "author"
            ? "/manage/library"
            : "/manage",
      );
    }
    res.status(401);
  }
  res.render("login", {
    title: label ? label + " login" : "Login",
    role,
    label,
    email: values.email || "",
    error:
      req.method === "POST"
        ? "Check your email and password or contact the administrator."
        : null,
  });
};
function logoutSession(req) {
  run("DELETE FROM sessions WHERE token=?", req.session.token);
}
function logout(req, res) {
  logoutSession(req);
  res.clearCookie(cookie, { secure });
  res.redirect(303, "/");
}
async function changePassword(req, res) {
  const show = (error = null) =>
    res.status(error ? 422 : 200).render("password", {
      title: "Change admin password",
      error,
    });
  if (req.method === "GET") return show();
  const { current, confirm } = req.body;
  const result = validate({ password }, req.body);
  if (result.error) return show(result.error);
  const nextPassword = result.data.password;
  if (nextPassword !== confirm) return show("The new passwords do not match.");
  if (nextPassword === current) return show("Choose a different password.");
  const { account, token } = req.session;
  const saved = one(
    "SELECT hash FROM accounts WHERE id=? AND role='admin' AND active=1",
    account,
  );
  if (
    typeof current !== "string" ||
    current.length > 128 ||
    !saved ||
    !(await verify(current, saved.hash))
  ) {
    return show("The current password is incorrect.");
  }
  const replacement = await hash(nextPassword);
  const changed = transaction(() => {
    // The session or password may have changed while hashing.
    const update = run(
      `UPDATE accounts SET hash=? WHERE id=? AND role='admin' AND active=1 AND hash=?
       AND EXISTS (SELECT 1 FROM sessions WHERE token=? AND account=? AND expires>?)`,
      replacement,
      account,
      saved.hash,
      token,
      account,
      Date.now(),
    );
    if (!update.changes) return false;
    run("DELETE FROM sessions WHERE account=?", account);
    issue(res, account);
    return true;
  });
  if (!changed)
    return res.status(403).render("notice", {
      title: "Your session changed. Sign in again.",
    });
  res.redirect(303, "/manage?passwordChanged=1");
}
async function emailSettings(req, res) {
  const { account, token } = req.session;
  const admin = one("SELECT email,hash FROM accounts WHERE id=? AND active=1 AND role='admin'", account);
  if (!admin) return res.sendStatus(403);
  const mail = require("../models/mail");
  const activity = req.method === "GET" && process.env.NODE_ENV !== "test" ? await mail.report(admin.email) : "";
  const show = (error = "") => res.status(error ? 422 : 200).render("email", {
    title: "Email settings", loginEmail: admin.email, error,
    mailEnabled: mail.enabled(), queue: mail.status(), activity,
    saved: error ? "" : req.query.saved,
  });
  if (req.method === "GET") return show();
  const { kind, current, confirm } = req.body;
  const result = validate({ email }, req.body);
  const address = result.data?.email;
  if (result.error || !/^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address))
    return show("Enter a valid email address.");
  if (kind === "contact") {
    run("INSERT OR REPLACE INTO public_contact(id,email) VALUES(1,?)", address);
    return res.redirect(303, "/manage/email?saved=contact");
  }
  if (kind !== "login") return res.sendStatus(400);
  if (typeof confirm !== "string" || confirm.trim().toLowerCase() !== address.toLowerCase())
    return show("The new login email addresses do not match.");
  if (typeof current !== "string" || current.length > 128 || !(await verify(current, admin.hash)))
    return show("Check your current password.");
  const changed = transaction(() => {
    if (one("SELECT 1 FROM accounts WHERE email=?", address)) return "taken";
    const update = run(
      `UPDATE accounts SET email=? WHERE id=? AND active=1 AND role='admin' AND hash=? AND email=?
       AND EXISTS (SELECT 1 FROM sessions WHERE token=? AND account=? AND expires>?)`,
      address, account, admin.hash, admin.email, token, account, Date.now(),
    );
    if (!update.changes) return false;
    run("DELETE FROM sessions WHERE account=?", account);
    issue(res, account);
    return true;
  });
  if (changed === "taken") return show("This address is already used for a login. Choose another email.");
  if (!changed) return res.sendStatus(403);
  res.redirect(303, "/manage/email?saved=login");
}
module.exports = { login, logout, session, protect, admin, changePassword, emailSettings };
