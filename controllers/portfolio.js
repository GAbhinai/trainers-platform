const db = require("../models/db");
const mail = require("../models/mail");
const {
  sections,
  profile,
  email,
  password,
  contact,
  validate,
} = require("../models/forms");
const { hash } = require("../models/password");
const missing = (res) =>
  res.status(404).render("notice", { title: "Page not found" });
function directory(req, res) {
  const home = req.path === "/";
  const trainers = db.directory();
  if (home) {
    return res.render("directory", {
      photos: require("../models/website").photos(),
      title: "Home", home, trainers: trainers.slice(0, 3),
    });
  }
  const { q, city, mode, sort } = req.query;
  res.render("directory", {
    title: "Trainers", home,
    ...require("../models/directory")(trainers, { q, city, mode, sort }),
  });
}
function show(req, res) {
  const t = db.profile(req.params.id);
  const editing = req.managing === true;
  if (!t || (!editing && !t.active)) return missing(res);
  const history = {};
  for (const key of Object.keys(sections)) {
    const order =
      key === "training"
        ? "year DESC,"
        : key === "freelance"
          ? "start DESC,"
          : "";
    history[key] = db.all(
      "SELECT * FROM " + key + " WHERE trainer=? ORDER BY " + order + "id DESC",
      t.id,
    );
  }
  const learning = editing ? require("../models/learning").overview(t.id) : [];
  res.render("profile", {
    title: t.name,
    t,
    editing,
    sections,
    history,
    learning,
  });
}
function dashboard(req, res) {
  if (req.session.role === "trainer")
    return res.redirect("/manage/" + req.session.account);
  res.render("dashboard", {
    title: "Admin dashboard",
    mail: mail.status(),
    queued: req.query.queued === "1",
    passwordChanged: req.query.passwordChanged === "1",
    ...require("../models/dashboard").overview(req.query),
  });
}
function owner(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return missing(res);
  if (req.session.role !== "admin" && req.session.account !== id)
    return res.sendStatus(403);
  req.trainer = db.profile(id);
  if (!req.trainer) return missing(res);
  next();
}
function trainers(req,res) {
  res.render("manage-trainers", {
    title: "Trainers",
    reset: req.query.reset === "1",
    requests: db.all("SELECT * FROM inquiries WHERE instr(message,?)=1 ORDER BY id DESC","Trainer join request\n"),
    mail: mail.status(),
    ...require("../models/dashboard").roster(req.query),
  });
}
function resetTrainer(req,res) {
  const t = req.trainer;
  return form(req,res,{
    title:"Reset trainer password", fields:{password}, authorAccount:"trainer",
    hint:"Set a new password for " + t.name + ". This signs the trainer out on all devices.",
    submit:"Reset password", back:"/manage/trainers",
  }, async data => {
    const replacement = await hash(data.password);
    return db.transaction(()=>{
      const result = db.run(`UPDATE accounts SET hash=? WHERE id=? AND role='trainer'
        AND EXISTS (SELECT 1 FROM sessions WHERE token=? AND account=? AND expires>?)`,
        replacement,t.id,req.session.token,req.session.account,Date.now());
      if (!result.changes) return "/admin/login";
      db.run("DELETE FROM sessions WHERE account=?",t.id);
      return "/manage/trainers?reset=1";
    });
  });
}
function toggle(req, res) {
  const id = req.trainer.id;
  db.transaction(() => {
    db.run(
      "UPDATE accounts SET active=1-active WHERE id=? AND role=?",
      id,
      "trainer",
    );
    db.run("DELETE FROM sessions WHERE account=?", id);
  });
  res.redirect(303, req.body.from === "trainers" ? "/manage/trainers" : "/manage");
}
async function form(req, res, options, commit) {
  const { fields, values = {} } = options;
  let error;
  if (req.method === "POST") {
    const result = validate(fields, req.body);
    error = options.photoError || result.error;
    if (!error) {
      try {
        const target = await commit(result.data);
        return res.redirect(303, target);
      } catch (e) {
        if (!e.message.includes("UNIQUE constraint failed: accounts.email"))
          throw e;
        error = "This email address already belongs to an account.";
      }
    }
    res.status(422);
  }
  res.render("form", {
    back: "/manage",
    hint: "",
    submit: "Save changes",
    ...options,
    error,
    values: req.body || values,
  });
}
function photo(req, res) {
  const row = db.one(
    "SELECT image FROM trainer_photos JOIN accounts ON accounts.id=trainer WHERE trainer=? AND active=1",
    req.params.id,
  );
  if (!row) return missing(res);
  res.type("image/webp").send(Buffer.from(row.image));
}
function savePortrait(id, image, remove) {
  if (image) {
    db.run(
      "INSERT OR REPLACE INTO trainer_photos(trainer,image) VALUES (?,?)",
      id,
      image,
    );
    db.run(
      "UPDATE trainers SET photo=?,portrait=? WHERE id=?",
      "",
      "/trainers/" + id + "/photo?v=" + Date.now(),
      id,
    );
  } else if (remove) {
    db.run("DELETE FROM trainer_photos WHERE trainer=?", id);
    db.run("UPDATE trainers SET portrait=NULL WHERE id=?", id);
  }
}
async function edit(req, res) {
  const t = req.trainer;
  const admin = req.session.role === "admin";
  const reviewing = !t && admin && req.query.request !== undefined;
  const applicant = reviewing && db.one(
    "SELECT * FROM inquiries WHERE id=? AND instr(message,?)=1",
    String(req.query.request), "Trainer join request\n");
  if (reviewing && !applicant) return missing(res);
  if (applicant && req.method === "POST" &&
      (req.body.email !== applicant.email || req.body.requestCreated !== applicant.created))
    return res.status(409).render("notice",{title:"Request changed. Please review it again."});
  const fields = { ...profile };
  let image, photoError;
  const upload = req.body?.upload;
  if (upload) {
    try {
      if (
        typeof upload !== "string" ||
        upload.length > 1000000 ||
        !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(upload)
      )
        throw Error();
      const source = require("sharp")(
        Buffer.from(upload.split(",")[1], "base64"),
        { limitInputPixels: 1024 * 1024 },
      );
      if ((await source.metadata()).format !== "jpeg") throw Error();
      image = await source
        .resize(512, 512, { withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer();
    } catch {
      photoError = "Choose a valid photo and try again.";
      req.body.upload = "";
    }
  }
  const remove = req.body?.removePhoto === "yes";
  if (image || remove) req.body.photo = "";
  if (admin) fields.email = email;
  fields.password = t
    ? { ...password, label: "New password", optional: true }
    : password;
  const values = t
    ? {
        ...t,
        email: db.one("SELECT email FROM accounts WHERE id=?", t.id).email,
      }
    : {};
  return form(
    req,
    res,
    {
      title: applicant ? "Review trainer request" : t ? "Edit profile" : "Add trainer",
      currentPhoto: t?.portrait || "",
      photoError,
      fields,
      values: applicant ? {name:applicant.name,email:applicant.email} : values,
      back: t ? "/manage/" + t.id : "/manage/trainers",
      ...(applicant ? {requestEmail:applicant.email, applicant, submit:"Approve and create account"} : {}),
      ...(!t ? {authorAccount:"trainer"} : {}),
      hint: "Profile details are public. Email and password stay private." +
        (applicant ? " Verify the applicant before approval. " + (mail.enabled()?"Approval sends an email without the password.":"Email delivery is off.") : ""),
    },
    async ({ email, password, ...details }) => {
      const credentials = {};
      if (email) credentials.email = email;
      if (password) credentials.hash = await hash(password);
      return db.transaction(() => {
        if (
          !db.one(
            "SELECT 1 FROM sessions WHERE token=? AND expires>?",
            req.session.token,
            Date.now(),
          )
        )
          throw new Error("Expired");
        if (!t) {
          if (applicant) {
            const removed = db.run("DELETE FROM inquiries WHERE id=? AND email=? AND message=? AND created=?",
              applicant.id, applicant.email, applicant.message, applicant.created);
            if (!removed.changes) return "/manage/trainers";
            mail.decision(email, true, res.locals.contactEmail, "Trainer");
          }
          const id = db.save("accounts", { ...credentials, role: "trainer" });
          db.save("trainers", { ...details, id });
          savePortrait(id, image, false);
          return "/manage/" + id;
        }
        if (Object.keys(credentials).length)
          db.save("accounts", credentials, t.id);
        if (password)
          db.run(
            "DELETE FROM sessions WHERE account=? AND token<>?",
            t.id,
            req.session.token,
          );
        db.save("trainers", details, t.id);
        savePortrait(t.id, image, remove || !!details.photo);
        return "/manage/" + t.id;
      });
    },
  );
}
function record(req, res) {
  const { kind, row } = req.params;
  if (!Object.hasOwn(sections, kind)) return missing(res);
  const { fields, item } = sections[kind],
    trainer = req.trainer.id;
  const id = row === "new" ? null : row;
  const values = id
    ? db.one("SELECT * FROM " + kind + " WHERE id=? AND trainer=?", id, trainer)
    : {};
  if (!values) return missing(res);
  const back = "/manage/" + trainer + "#" + kind;
  if (req.path.replace(/\/$/, "").endsWith("/delete") && id) {
    db.run("DELETE FROM " + kind + " WHERE id=? AND trainer=?", id, trainer);
    return res.redirect(303, back);
  }
  return form(
    req,
    res,
    {
      title:
        (id ? "Edit " : "Add ") +
        (kind === "courses" ? "profile offering" : item),
      fields,
      back,
      values,
      hint:
        "Fields to collect for " +
        req.trainer.name +
        " · Visible on the public profile",
    },
    (data) => {
      db.save(kind, { trainer, ...data }, id, trainer);
      return back;
    },
  );
}
function inquiry(req, res) {
  if (req.query.type === "student") {
    return form(req, res, {
      title: "Student join request",
      contactPage: true,
      joining: true,
      hint: "Request a student login for courses, tests and the leaderboard. The admin will review your details. Please do not include passwords.",
      submit: "Send join request",
      fields: require("../models/forms").joinRequest,
    }, ({ name, email, college, course, message }) => {
      db.transaction(() => {
        const result = db.run(`INSERT INTO join_requests(name,email,college,course,message)
              VALUES(?,?,?,?,?) ON CONFLICT(email) DO NOTHING`,
        name, email, college, course, message);
        if (result.changes) mail.notifyAdmin("student join request", {name,email,college,course,message});
      });
      return "/thanks?type=student";
    });
  }
  const applying = req.query.type === "trainer";
  const trainer = !applying && typeof req.query.trainer === "string" && db.profile(req.query.trainer);
  return form(
    req,
    res,
    {
      title: "Get in touch",
      contactPage: true,
      applying,
      hint: applying ? "Tell the admin about your skills, location and availability. Do not include passwords." : "Tell us about your audience, preferred dates and goals.",
      submit: applying ? "Send trainer request" : "Send inquiry",
      fields: applying ? { ...contact, message: { ...contact.message, label: "Training experience and skills" } } : contact,
      values: {
        message: trainer?.active
          ? "I’d like to arrange training with " + trainer.name + ". "
          : "",
      },
    },
    (data) => {
      db.transaction(() => {
        db.save("inquiries", applying ? {...data, message: "Trainer join request\n" + data.message} : data);
        mail.notifyAdmin(applying ? "trainer join request" : "training inquiry", data);
      });
      return "/thanks";
    },
  );
}
module.exports = {
  trainers, resetTrainer,
  directory,
  photo,
  show,
  dashboard,
  owner,
  toggle,
  edit,
  record,
  inquiry,
  missing,
};
