const db = require("../../database/db");
const colleges = require("../models/colleges");
const mail = require("../models/mail");
const { hash } = require("../models/password");
const { email, password, validate } = require("../models/forms");
const { missing } = require("./portfolio");
function accounts(student) {
  const role = student ? "student" : "author";
  const table = student ? "students" : "authors";
  const path = "/manage/" + table;
  const selectAuthors = `SELECT a.id,a.email,a.active,u.name FROM ${table} u JOIN accounts a ON a.id=u.id WHERE a.role='${role}'`;
  function list(req, res) {
    if (student) {
      const selected = colleges.filter(req.query.college);
      const q =
        typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
      return res.render("authors", {
        student,
        q,
        selected,
        colleges: colleges.list(),
        title: "Students",
        authors: db.all(
          `SELECT a.id,a.email,a.active,u.name,c.name college
           FROM students u JOIN accounts a ON a.id=u.id LEFT JOIN colleges c ON c.id=u.college_id
           WHERE a.role='student' AND (? IS NULL OR coalesce(c.id,0)=?)
           AND instr(lower(u.name || ' ' || a.email),lower(?)) > 0
           ORDER BY c.name COLLATE NOCASE,u.name COLLATE NOCASE`,
          selected,
          selected,
          q,
        ),
      });
    }
    const authors = db.all(
      `SELECT a.*, (SELECT COUNT(*) FROM course_events e WHERE e.actor=a.id AND e.action='Created') AS courses FROM (${selectAuthors}) a ORDER BY a.id DESC`,
    );
    res.render("authors", { title: "Course authors", authors, student });
  }
  async function account(req, res) {
    const request = student && req.params.requestId &&
      db.one("SELECT * FROM join_requests WHERE id=?", req.params.requestId);
    if (req.params.requestId && !request) return missing(res);
    const existing =
      req.params.id && db.one(selectAuthors + " AND a.id=?", req.params.id);
    if (req.params.id && !existing) return missing(res);
    const fields = existing
      ? { password }
      : {
          name: {
            type: "text",
            label: student ? "Leaderboard display name" : "Author name",
            max: 80,
          },
          email,
          password,
        };
    if (student && !existing) fields.college = colleges.field;
    const values = req.body || request || {};
    let error;
    if (req.method === "POST") {
      const result = validate(fields, values);
      error = result.error;
      if (!error && request && result.data.email !== request.email)
        error = "Use the requested email address or create a separate student.";
      if (!error) {
        const data = result.data;
        const secret = await hash(data.password);
        if (
          !db.one(
            "SELECT 1 FROM sessions WHERE token=? AND expires>?",
            req.session.token,
            Date.now(),
          )
        )
          return res.sendStatus(403);
        if (
          !existing &&
          db.one("SELECT 1 FROM accounts WHERE email=?", data.email)
        )
          error =
            "This email already belongs to an account. Use a different email.";
        else {
          const saved = db.transaction(() => {
            if (request && !db.run("DELETE FROM join_requests WHERE id=?", request.id).changes)
              return false;
            if (request) mail.decision(request.email, true, res.locals.contactEmail);
            if (existing) {
              db.run(
                "UPDATE accounts SET hash=? WHERE id=? AND role=?",
                secret,
                existing.id,
                role,
              );
              db.run("DELETE FROM sessions WHERE account=?", existing.id);
            } else {
              const id = db.save("accounts", {
                role,
                email: data.email,
                hash: secret,
              });
              db.save(table, {
                id,
                name: data.name,
                ...(student ? { college_id: colleges.id(data.college) } : {}),
              });
            }
            return true;
          });
          if (!saved) return missing(res);
          return res.redirect(303, path);
        }
      }
      res.status(422);
    }
    res.render("form", {
      title: request ? "Review student request" : student
        ? existing
          ? "Reset student password"
          : "Add student"
        : existing
          ? "Reset author password"
          : "Add course author",
      fields,
      values,
      error,
      authorAccount: role,
      collegeOptions: student && !existing ? colleges.list() : null,
      hint: request
        ? "Verify the student and college. Copy the password and share the login privately. " +
          (mail.enabled() ? "Approval queues an email without the password." : "Email delivery is not configured.")
        : existing
        ? "Set a new password for " +
          existing.name +
          " (" +
          existing.email +
          "). This signs them out on all devices."
        : student
          ? "Choose a display name visible to other students. Email addresses stay private."
          : "Create a separate login for each person. Authors can publish courses and edit their own published material.",
      submit: request ? "Approve and create account" : existing ? "Reset password" : "Create " + role,
      back: request ? "/manage#join-requests" : path,
      requestEmail: request?.email,
    });
  }
  function toggle(req, res) {
    const person = db.one(selectAuthors + " AND a.id=?", req.params.id);
    if (!person) return missing(res);
    db.transaction(() => {
      db.run(
        "UPDATE accounts SET active=1-active WHERE id=? AND role=?",
        person.id,
        role,
      );
      db.run("DELETE FROM sessions WHERE account=?", person.id);
    });
    res.redirect(303, path);
  }
  return { list, account, toggle };
}
function history(req, res) {
  const id = Number(req.query.course) || null;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const events = db.all(
    `SELECT e.*,a.email,a.role,u.name FROM course_events e JOIN accounts a ON a.id=e.actor
 LEFT JOIN authors u ON u.id=e.actor WHERE (? IS NULL OR e.course=?) ORDER BY e.id DESC LIMIT 21 OFFSET ?`,
    id,
    id,
    Math.min(page - 1, 1e6) * 20,
  );
  res.render("activity", {
    title: "Course activity",
    events: events.slice(0, 20),
    more: events.length > 20,
    page,
    id,
  });
}
module.exports = { ...accounts(false), students: accounts(true), history };
