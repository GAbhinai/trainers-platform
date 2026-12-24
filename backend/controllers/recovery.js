const db = require("../../database/db");
const recovery = require("../models/recovery");
const { hash, verify } = require("../models/password");
const { email, password, validate } = require("../models/forms");

async function codes(req, res) {
  const show = (list = null, error = "") =>
    res.status(error ? 422 : 200).render("recovery", {
      title: "Admin recovery codes", list, error, manage: true,
    });
  if (req.method === "GET") return show();
  const admin = db.one("SELECT hash FROM accounts WHERE id=? AND role='admin' AND active=1",req.session.account);
  const current = req.body.current;
  if (!admin || typeof current !== "string" || current.length > 128 ||
      !(await verify(current, admin.hash))) return show(null, "Check your current password.");
  const list = recovery.replace(req.session, admin.hash);
  if (!list) return res.sendStatus(403);
  return show(list);
}

async function reset(req, res) {
  const show = (error = "", done = false) =>
    res.status(error ? 422 : 200).render("recovery", {
      title: done ? "Password updated" : "Reset admin password",
      error, done, manage: false,
    });
  if (req.method === "GET") return show();
  const result = validate({email,password},req.body);
  if (result.error) return show(result.error);
  if (req.body.confirm !== result.data.password) return show("The new passwords do not match.");
  const code = req.body.code;
  const invalid = "Check the admin email and use an unused recovery code.";
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{24}$/.test(code.trim())) return show(invalid);
  const changed = recovery.redeem(result.data.email,code,await hash(result.data.password));
  if (!changed) return show(invalid);
  return show("",true);
}
module.exports = { codes, reset };
