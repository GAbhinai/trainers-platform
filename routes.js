const express = require("express");
const { rateLimit } = require("express-rate-limit");
const auth = require("./controllers/auth");
const website = require("./controllers/website");
const c = require("./controllers/portfolio");
const db = require("./models/db");
const router = express.Router({ caseSensitive: true });
const limit = (n) =>
  rateLimit({
    windowMs: 900000,
    limit: n,
    standardHeaders: true,
    legacyHeaders: false,
  });
router.use((req, res, next) => {
  res.locals.siteName = require("./models/website").name();
  res.locals.contactEmail = db.one("SELECT email FROM public_contact WHERE id=1")?.email
    ?? "abhinaigonuguntla@gmail.com";
  next();
});
router.use(auth.session);
router.get("/homepage-images/:slot", website.image);
router.use((req, res, next) => {
  if (
    req.session?.role !== "student" ||
    /^\/courses(?:\/|$)/.test(req.path) ||
    req.path === "/leaderboard" ||
    req.path === "/logout"
  )
    return next();
  if (
    req.method === "GET" &&
    ["/", "/login", "/student/login"].includes(req.path)
  )
    return res.redirect("/courses");
  return res.sendStatus(403);
});
router.get("/leaderboard", auth.protect, require("./controllers/leaderboard"));
const learn = require("./controllers/learning");
router.get("/courses", learn.index);
router.use("/courses/:slug", learn.load);
router.get("/courses/:slug", learn.reader);
router.post("/courses/:slug/complete", auth.protect, learn.complete);
router.get("/courses/:slug/test", learn.test);
router.post("/courses/:slug/test", limit(60), learn.test);
router.get("/courses/:slug/results/:id", auth.protect, learn.result);
router.get(["/", "/trainers"], c.directory);
router.get("/trainers/:id", c.show);
router.get("/trainers/:id/photo", c.photo);
router.get("/thanks", (req, res) => {
  if (req.query.type === "trainer")
    return res.render("notice", { title: "Trainer application received", trainerRequest: true });
  if (req.query.type === "student")
    return res.render("notice", { title: "Student request received", studentRequest: true });
  res.render("notice", { title: "Thank you. We received your inquiry." });
});
router.get("/contact", c.inquiry);
const contactLimit=limit(10), trainerLimit=limit(8);
router.post("/contact", (req,res,next) =>
  (req.query.type==="trainer" ? trainerLimit : contactLimit)(req,res,next), c.inquiry);
const loginLimit = limit(
  process.env.NODE_ENV === "test" && process.env.DATABASE === ":memory:"
    ? 30
    : 12,
);
const signIn = auth.login(null);
router.route("/login").get(signIn).post(loginLimit, signIn);
for (const role of ["admin", "trainer", "author", "student"]) {
  const login = auth.login(role);
  router
    .route("/" + role + "/login")
    .get(login)
    .post(loginLimit, login);
}
router.post("/logout", auth.logout);
const recovery = require("./controllers/recovery");
router.route("/admin/forgot-password").get(recovery.reset).post(limit(5), recovery.reset);
router.use("/manage", auth.protect);
router.route("/manage/recovery").all(auth.admin).get(recovery.codes).post(limit(5), recovery.codes);
router.route("/manage/email").all(auth.admin).get(auth.emailSettings).post(limit(10), auth.emailSettings);
router.route("/manage/website").all(auth.admin).get(website.settings).post(limit(30), website.settings);
router
  .route("/manage/password")
  .all(auth.admin)
  .get(auth.changePassword)
  .post(limit(10), auth.changePassword);
router.get("/manage", (req, res) =>
  req.session.role === "author"
    ? res.redirect("/manage/library")
    : c.dashboard(req, res),
);
const authors = require("./controllers/authors");
const mail = require("./models/mail");
router.post("/manage/mail/test", auth.admin, limit(3), (req, res) => {
  const admin = db.one("SELECT email FROM accounts WHERE id=? AND active=1 AND role='admin'", req.session.account);
  if (!admin) return res.sendStatus(403);
  const queued = mail.queue(admin.email, res.locals.contactEmail,
    "Test email from " + res.locals.siteName,
    "This is a test of your website's email notifications. New trainer and student requests will go to the admin inbox.");
  res.redirect(303, queued ? "/manage/email?saved=test" : "/manage/email");
});
router.post("/manage/reply/:kind/:id", auth.admin, limit(30), (req, res) => {
  const { kind, id } = req.params;
  if (!["student", "inquiry"].includes(kind)) return c.missing(res);
  const item = db.one(kind === "student" ? "SELECT email FROM join_requests WHERE id=?" :
    "SELECT email FROM inquiries WHERE id=?", id);
  if (!item || item.email !== req.body.recipient) return c.missing(res);
  const text = typeof req.body.message === "string" ? req.body.message.trim() : "";
  if (!text || text.length > 3000) return res.status(422).render("notice", {title:"Enter a reply of 1 to 3,000 characters."});
  if (!mail.queue(item.email, res.locals.contactEmail, "Response to your request", text))
    return res.status(503).render("notice", {title:"Email is not configured. Use your email app to reply."});
  res.redirect(303, "/manage?queued=1#" + (kind === "student" ? "join-requests" : "inbox"));
});
router.post("/manage/join-requests/:requestId/remind", auth.admin, limit(5), (req,res) => {
  if (!mail.remind(req.params.requestId)) return res.sendStatus(404);
  res.redirect(303, "/manage/email?saved=reminder");
});
router.post("/manage/mail/retry", auth.admin, limit(5), (req, res) => {
  if (mail.enabled()) db.run("UPDATE outgoing_mail SET attempts=0,next_try=0 WHERE attempts>=4");
  res.redirect(303, "/manage");
});
router.route("/manage/join-requests/:requestId")
  .all(auth.admin).get(authors.students.account).post(authors.students.account);
router.post("/manage/join-requests/:requestId/delete", auth.admin, (req, res) => {
  db.transaction(() => {
    const item = db.one("DELETE FROM join_requests WHERE id=? RETURNING email", req.params.requestId);
    if (item) mail.decision(item.email, false, res.locals.contactEmail);
  });
  res.redirect(303, "/manage#join-requests");
});
const students = require("./controllers/students");
router.get("/manage/students", (req, res, next) =>
  req.session.role === "trainer" ? students.list(req, res) : next(),
);
router.get("/manage/students/:id", (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return next();
  if (!["admin", "trainer"].includes(req.session.role))
    return res.sendStatus(403);
  return students.detail(req, res);
});
router.use("/manage/students", auth.admin);
const imports = require("./controllers/importStudents");
router.get("/manage/trainers/template.csv", auth.admin, imports.template);
router.route("/manage/trainers/import").all(auth.admin).get(imports.trainers).post(imports.trainers);
router.route("/manage/students/import").get(imports.bulk).post(imports.bulk);
router
  .route("/manage/students/:id/college")
  .get(imports.assign)
  .post(imports.assign);
router.get("/manage/students", authors.students.list);
router
  .route("/manage/students/new")
  .get(authors.students.account)
  .post(authors.students.account);
router
  .route("/manage/students/:id/reset")
  .get(authors.students.account)
  .post(authors.students.account);
router.post("/manage/students/:id/status", authors.students.toggle);
router.use("/manage/authors", auth.admin);
router.get("/manage/authors", authors.list);
router.route("/manage/authors/new").get(authors.account).post(authors.account);
router
  .route("/manage/authors/:id/reset")
  .get(authors.account)
  .post(authors.account);
router.post("/manage/authors/:id/status", authors.toggle);
router.get("/manage/activity", auth.admin, authors.history);
const library = require("./controllers/library");
router.use("/manage/library", (req, res, next) =>
  ["admin", "author"].includes(req.session.role) ? next() : res.sendStatus(403),
);
router.get("/manage/library", library.list);
router.route("/manage/library/new").get(library.create).post(library.create);
router
  .route("/manage/library/:id/edit")
  .get(library.create)
  .post(library.create);
router.post("/manage/library/:id/visibility", auth.admin, library.visibility);
router.route("/manage/library/:id/delete").all(auth.admin).get(library.remove).post(library.remove);
router.use("/manage", (req, res, next) =>
  req.session.role === "author" ? res.sendStatus(403) : next(),
);
router.get("/manage/trainers", auth.admin, c.trainers);
router.route("/manage/trainers/:id/reset").all(auth.admin,c.owner).get(c.resetTrainer).post(c.resetTrainer);
const applications = require("./controllers/applications");
const trainerForm = (req,res) => req.query.request !== undefined ? applications.review(req,res) : c.edit(req,res);
router.route("/manage/new").all(auth.admin).get(trainerForm).post(limit(30),trainerForm);
router.post("/manage/messages/:mid/delete", auth.admin, (req, res) => {
  db.run("DELETE FROM inquiries WHERE id=? AND instr(message,?)<>1", req.params.mid, "Trainer join request\n");
  res.redirect(303, "/manage#inbox");
});
router.use("/manage/:id", c.owner);
router.get("/manage/:id", (req, res) => {
  req.managing = true;
  return c.show(req, res);
});
router.post("/manage/:id/status", auth.admin, c.toggle);
router.route("/manage/:id/edit").get(c.edit).post(c.edit);
router.route("/manage/:id/:kind/:row").get(c.record).post(c.record);
router.post("/manage/:id/:kind/:row/delete", c.record);
router.use((req, res) => c.missing(res));
module.exports = router;
