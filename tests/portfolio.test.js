process.env.DATABASE = ":memory:";
process.env.NODE_ENV = "test";
delete process.env.BREVO_API_KEY;
delete process.env.MAIL_FROM;
const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../backend/server");
const db = require("../database/db");
const { hash } = require("../backend/models/password");
const password = "LocalTest-123456";
const profile = {
  name: "Test Trainer",
  title: "Engineer",
  city: "Pune",
  experience: "6",
  skills: "SQL",
  bio: "Developer",
  photo: "",
  email: "tester@example.com",
  password,
};

test("Portfolio workflows", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await require("node:events").once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  function client() {
    let cookie = "",
      csrf = "";
    return async (path, status = 200, data) => {
      const r = await fetch(origin + path, {
        headers: { cookie },
        redirect: "manual",
        ...(data
          ? {
              method: "POST",
              body: data instanceof FormData ? data : new URLSearchParams(
                Object.entries({ csrf, ...data }).flatMap(([key, value]) =>
                  [value].flat().map((item) => [key, item]),
                ),
              ),
            }
          : {}),
      });
      cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
      const html = await r.text();
      csrf = html.match(/name="csrf" value="([^"]+)"/)?.[1] || csrf;
      assert.equal(r.status, status, path + " " + html.slice(0, 80));
      return html;
    };
  }
  await t.test("Serve frontend assets and keep database files private", async () => {
    for (const asset of ["/font.woff2", "/design.css", "/site.js", "/mark.svg"]) {
      const response = await fetch(origin + asset);
      assert.equal(response.status, 200, asset);
      assert.ok((await response.arrayBuffer()).byteLength > 0);
    }
    assert.equal((await fetch(origin + "/database/schema.sql")).status, 404);
  });
  const admin = client(),
    trainer = client(),
    guest = client();
  const email = "admin@example.com";
  db.save("accounts", { email, hash: await hash(password), role: "admin" });
  await t.test(
    "Public contact channels and separate role sign-ins",
    async () => {
      const page = await guest("/contact");
      assert.match(page, /href="https:\/\/wa.me\/916309699353"/);
      assert.match(page, /mailto:admin1website1@gmail\.com/);
      assert.match(await guest("/trainer/login"), /Trainer email/);
      await guest("/trainer/login", 401, { email, password });
      await guest("/manage", 302);
    },
  );
  await t.test("Login, CSRF and protected routes", async () => {
    await guest("/manage", 302);
    const choices = await guest("/login");
    assert.doesNotMatch(choices, /type="password"/);
    for (const role of ["trainer", "author", "admin", "student"]) {
      const url = "/" + role + "/login";
      assert.ok(choices.includes('href="' + url + '"'));
      const page = await admin(url);
      assert.ok(page.includes('action="' + url + '"'));
      assert.match(page, /All login options/);
    }
    assert.match(await guest("/"), /href="\/login">Login <svg[^>]+><use href="#sign-in"\/><\/svg><\/a>/);
    const appearance = await guest("/courses");
    assert.match(appearance, /id="appearance-toggle"/);
    assert.doesNotMatch(appearance, /appearance-options|system-mode|data-mode=/);
    assert.match(appearance, /id="light-mode"/);
    assert.match(appearance, /id="dark-mode"/);
    await admin("/admin/login", 403, { csrf: "", email, password });
    await admin("/admin/login", 401, { email, password: "incorrect password" });
    await admin("/login", 303, { email, password });
    await admin("/manage");
  });
  await t.test("Account creation and ownership", async () => {
    assert.match(await admin("/manage/new"), /type="file"/);
    const jpeg = await require("sharp")("frontend/public/0.webp").jpeg().toBuffer();
    const upload = "data:image/jpeg;base64," + jpeg.toString("base64");
    await admin("/manage/new", 422, {
      ...profile,
      upload: "data:image/jpeg;base64,YWJj",
    });
    assert.match(await admin("/manage/new"), /Delivery mode[\s\S]*name="delivery_mode"/);
    await admin("/manage/new", 422, { ...profile, delivery_mode: "Unknown" });
    await admin("/manage/new", 303, { ...profile, upload, delivery_mode: "Online" });
    assert.match(await guest("/trainers?mode=Online"), /Delivery mode · Online/);
    assert.match(await guest("/trainers?mode=Hybrid"), /No trainers found/);
    assert.match(await admin("/manage/2/edit"), /selected>Online/);
    assert.match(await guest("/trainers/2"), /\/trainers\/2\/photo/);
    assert.match(await guest("/trainers/2/photo"), /^RIFF/);
    await guest("/admin/login", 401, { email: profile.email, password });
    await admin("/manage/new", 422, profile);
    await admin("/manage/new", 303, { ...profile, email: "other@example.com" });
    await trainer("/trainer/login");
    await trainer("/login", 303, { email: profile.email, password });
    await trainer("/manage/2");
    await trainer("/manage/3/edit", 403);
    await trainer("/manage/new", 403);
    await trainer("/manage/2/status", 403, {});
    assert.match(await trainer("/manage/2/edit"), /selected>Online/);
    await trainer("/manage/2/edit", 303, { ...profile, password: "", delivery_mode: "In person" });
    assert.match(await guest("/trainers/2"), /Delivery mode · In person/);
    assert.match(await guest("/trainers?mode=In+person&q=SQL"), /Test Trainer/);
    assert.match(await guest("/trainers?mode=Online"), /No trainers found/);
    await trainer("/manage/2/edit", 303, {
      ...profile,
      password: "",
      name: "Updated",
    });
    assert.match(await guest("/trainers?q=Updated"), /Updated/);
    assert.match(await guest("/trainers/2/photo"), /^RIFF/);
    const replacement = await require("sharp")("frontend/public/1.webp")
      .jpeg()
      .toBuffer();
    const before = await guest("/trainers/2/photo");
    await trainer("/manage/2/edit", 303, {
      ...profile,
      password: "",
      name: "Updated",
      upload: "data:image/jpeg;base64," + replacement.toString("base64"),
    });
    assert.notEqual(await guest("/trainers/2/photo"), before);
    await trainer("/manage/2/edit", 303, {
      ...profile,
      password: "",
      name: "Updated",
      removePhoto: "yes",
    });
    await guest("/trainers/2/photo", 404);
    const links = {
      portfolio: "https://example.com/work",
      linkedin: "https://www.linkedin.com/in/sample",
      instagram: "https://instagram.com/sample",
    };
    const edit = { ...profile, name: "Updated", password: "" };
    assert.match(
      await admin("/manage/new"),
      /Portfolio URL[\s\S]*LinkedIn URL[\s\S]*Instagram URL/,
    );
    await trainer("/manage/2/edit", 422, {
      ...edit,
      linkedin: "https://linkedin.com.example.com/test",
    });
    await trainer("/manage/2/edit", 422, {
      ...edit,
      instagram: "http://instagram.com/test",
    });
    await trainer("/manage/2/edit", 303, { ...edit, ...links });
    const page = await guest("/trainers/2");
    for (const link of Object.values(links))
      assert.ok(page.includes('href="' + link + '"'));
    await trainer("/manage/2/edit", 303, {
      ...edit,
      linkedin: "",
      portfolio: "",
      instagram: "",
    });
    assert.doesNotMatch(await guest("/trainers/2"), /profile-links/);
  });
  await t.test(
    "Course library, practice tests and saved progress",
    async () => {
      const courses = require("../backend/models/catalog");
      const listing = await guest("/courses");
      const tracks = courses.filter((c) => c.mark);
      assert.equal(tracks.length, 18);
      assert.equal(new Set(tracks.map((c) => c.slug)).size, 18);
      for (const slug of ["java-dsa", "python-dsa"]) {
        const dsa = tracks.find((c) => c.slug === slug);
        assert.ok(dsa.lessons.length >= 35);
        assert.match(await guest("/courses/" + slug), /Expected output/);
      }
      for (const course of tracks) {
        assert.ok(course.lessons.length >= 16);
        assert.equal(course.lessons.at(-1).stage, "Final project");
        assert.equal(course.questions.length, 5);
        for (const l of course.lessons)
          assert.ok(l.stage && l.body && l.example && l.practice && l.answer);
      }
      assert.match(
        await guest("/courses?q=springboot"),
        /href="\/courses\/spring-boot"/,
      );
      assert.match(
        await guest("/courses?q=closures&topic=Frontend"),
        /javascript\?lesson=/,
      );
      assert.doesNotMatch(
        await guest("/courses?topic=Databases"),
        /href="\/courses\/java"/,
      );
      for (const course of courses) {
        const base = "/courses/" + course.slug;
        assert.ok(listing.includes(course.title));
        for (const [i, lesson] of course.lessons.entries()) {
          assert.ok(
            (await guest(base + "?lesson=" + (i + 1))).includes(lesson.title),
          );
        }
        const quiz = await guest(base + "/test");
        const answers = {};
        course.questions.forEach((q, i) => {
          assert.ok(q.options[q.correct]);
          assert.ok(!quiz.includes(q.why));
          answers["q" + i] = q.correct;
        });
        assert.match(
          await guest(base + "/test", 200, answers),
          /100% · 5 of 5 correct/,
        );
        assert.match(
          await guest(base + "/test", 422, { ...answers, q0: "9" }),
          /Select one answer/,
        );
      }
      assert.equal(db.one("SELECT COUNT(*) n FROM skill_attempts").n, 0);
      await guest("/courses/unknown", 404);
      const url = "/courses/python";
      await trainer(url + "?lesson=0", 404);
      await admin(url + "/complete", 403, { lesson: 1 });
      await trainer(url + "/complete", 422, { lesson: 10 });
      for (const lesson of [1, 1, 2, 3])
        await trainer(url + "/complete", 303, { lesson });
      assert.match(await trainer(url), /3 of 3 lessons complete/);
      await trainer(url + "/test", 403, { csrf: "bad" });
      const answers = { q0: 2, q1: 0, q2: 2, q3: 1, q4: 0 };
      await trainer(url + "/test", 303, { ...answers, q0: 0, q1: 1 });
      assert.match(await trainer(url + "/results/1"), /60% · 3 of 5 correct/);
      await trainer(url + "/test", 303, { ...answers, q0: 0 });
      assert.match(await trainer(url + "/results/2"), /Passed/);
      await trainer("/courses/sql/results/2", 404);
      assert.match(await admin("/manage/2"), /Best score 80% · 2 attempts/);
      assert.doesNotMatch(await guest("/trainers/2"), /Best score/);
      await admin(url + "/results/1", 404);
      const other = client();
      await other("/trainer/login");
      await other("/trainer/login", 303, {
        email: "other@example.com",
        password,
      });
      assert.match(await other(url), /0 of 3 lessons complete/);
      await other(url + "/results/1", 404);
      await trainer("/logout", 303, {});
      await trainer("/trainer/login");
      await trainer("/trainer/login", 303, { email: profile.email, password });
      assert.match(await trainer(url), /Recent scores/);
      assert.match(await trainer(url), /3 of 3 lessons complete/);
    },
  );
  await t.test(
    "Admin publication reaches current and future trainers without enrollment",
    async () => {
      const form = "/manage/library/new";
      const course = {
        title: "Spreadsheets",
        category: "Business",
        minutes: "25",
        summary: "Learn budgeting",
        topic: ["Basics", "Reports"],
        content: ["Enter a value.", "Report totals."],
        example: ["", "SUM"],
        prompt: "Which adds values?",
        optionA: "SUM",
        optionB: "MIN",
        optionC: "MAX",
        correct: "0",
        why: "SUM adds its inputs.",
      };
      await trainer(form, 403);
      await trainer(form, 403, course);
      assert.match(await admin(form), /Publish course/);
      await admin(form, 422, { ...course, correct: "7" });
      await admin(form, 422, { ...course, content: ["", "Reports"] });
      await admin(form, 303, course);
      await admin(form, 422, course);
      assert.match(await admin("/manage/library"), /Spreadsheets/);
      const url = "/courses/course-1";
      assert.match(await trainer("/courses"), /Spreadsheets/);
      assert.match(await trainer("/manage/2"), /Spreadsheets/);
      assert.match(await trainer(url), /Enter a value/);
      await trainer(url + "/complete", 303, { lesson: 1 });
      assert.match(await trainer(url), /Report totals/);
      await trainer(url + "/test", 303, { q0: 0 });
      const visitor = client();
      await visitor(url + "/test");
      assert.match(await visitor(url + "/test", 200, { q0: 0 }), /100%/);
      const email = "future@example.com";
      await admin("/manage/new", 303, { ...profile, email });
      const future = client();
      await future("/trainer/login");
      await future("/trainer/login", 303, { email, password });
      assert.match(await future("/courses"), /Spreadsheets/);
      assert.match(await future(url), /0 of 2 lessons/);
      const toggle = "/manage/library/1/visibility";
      await trainer(toggle, 403, { published: 0 });
      await admin(toggle, 303, { published: 0 });
      await trainer(url, 404);
      assert.doesNotMatch(await future("/courses"), /Spreadsheets/);
      await admin(toggle, 303, { published: 1 });
      assert.match(await trainer(url), /1 of 2 lessons/);
      await admin(form, 303, {
        title: "Presentations",
        category: "Skills",
        minutes: 5,
        summary: "Speaking",
        topic: "Present",
        content: "Start with a story.",
      });
      assert.doesNotMatch(await future("/courses/course-2"), /Take skill test/);
      await future("/courses/course-2/complete", 303, { lesson: 1 });
      assert.match(await future("/courses/course-2"), /Course completed/);
      await future("/courses/course-2/test", 404);
    },
  );
  await t.test(
    "Bulk import handles lessons, spreadsheets, optional explanations and invalid answer keys",
    () => {
      const parse = require("../frontend/public/import");
      assert.equal(parse("## One\nIntro\n## Two\nNext", true).length, 2);
      const quiz = parse(
        "Question | One | Two | Three | B\nQ2\tOne\tTwo\tThree\tFour\tD\tReason",
        false,
      );
      assert.equal(quiz[0].correct, "1");
      assert.equal(quiz[1].why, "Reason");
      assert.throws(() => parse("Q | One | Two | Three | D", false));
    },
  );
  await t.test(
    "Named course authors, permissions, audit history and preserving past answers",
    async () => {
      const author = client(),
        mail = "writer@example.com";
      const team = "/manage/authors",
        lib = "/manage/library";
      await trainer(team, 403);
      await trainer(team + "/new", 403);
      await admin(team + "/new");
      await admin(team + "/new", 303, {
        name: "Uma Rao",
        email: mail,
        password,
      });
      const id = db.one("SELECT id FROM accounts WHERE email=?", mail).id;
      assert.match(await admin(team), /Uma Rao/);
      await author("/author/login");
      await author("/admin/login", 401, { email: mail, password });
      await author("/login", 303, { email: mail, password });
      assert.doesNotMatch(await author(lib), /Spreadsheets/);
      for (const route of [
        team,
        "/manage/new",
        "/manage/activity",
        "/manage/2",
        lib + "/1/edit",
      ])
        await author(route, 403);
      await author(lib + "/1/visibility", 403, { published: 0 });
      const draft = {
        title: "Budgeting 101",
        category: "Business",
        minutes: 10,
        summary: "Forecast costs",
        topic: "Planning",
        content: "Start with fixed costs.",
        prompt: "Choose the highest number",
        optionA: "1",
        optionB: "2",
        optionC: "3",
        optionD: "4",
        correct: "3",
      };
      await author(lib + "/new");
      await author(lib + "/new", 303, draft);
      const course = db.one(
        "SELECT id FROM library_courses WHERE title=?",
        draft.title,
      ).id;
      const url = "/courses/course-" + course,
        edit = lib + "/" + course + "/edit";
      assert.match(await guest("/courses"), /Budgeting 101/);
      assert.match(await author(edit), /Forecast costs/);
      assert.match(await author(url), /Edit this lesson/);
      assert.doesNotMatch(await trainer(url), /Edit this lesson/);
      await author("/manage/library/c-language/edit", 403);
      assert.match(await admin(lib), /Uma Rao/);
      const version = () =>
        db.one("SELECT MAX(id) AS v FROM course_events WHERE course=?", course)
          .v;
      const revision = version();
      await trainer(url + "/test", 303, { q0: "3", revision });
      const old = db.one("SELECT max(id) AS id FROM skill_attempts").id;
      const revised = {
        ...draft,
        prompt: "Choose the lowest number",
        correct: "0",
        revision,
      };
      await author(edit, 303, revised);
      await admin(edit, 409, revised);
      await trainer(url + "/test", 409, { q0: 0, revision });
      assert.match(
        await trainer(url + "/results/" + old),
        /100% · 1 of 1 correct/,
      );
      assert.match(await trainer(url + "/results/" + old), /highest number/);
      assert.match(await guest(url + "/test"), /lowest number/);
      await admin(edit, 303, {
        ...revised,
        revision: version(),
        title: "Budget planning",
      });
      const log = await admin("/manage/activity?course=" + course);
      for (const label of [
        "Created",
        "Edited",
        "Uma Rao",
        mail,
        email,
        "highest number",
        "lowest number",
        "Budget planning",
      ])
        assert.ok(log.includes(label), label);
      await admin(lib + "/" + course + "/visibility", 303, { published: 0 });
      await author(edit, 403);
      await admin(team + "/" + id + "/reset", 303, {
        password: "Replacement-pass-001",
      });
      await author(lib, 302);
      await author("/author/login");
      await author("/author/login", 303, {
        email: mail,
        password: "Replacement-pass-001",
      });
      await author(lib);
      await admin(team + "/" + id + "/status", 303, {});
      await author(lib, 302);
      await admin(team + "/1/status", 404, {});
    },
  );
  const examples = {
    projects: {
      name: "Portal",
      duration: "2 weeks",
      role: "Developer",
      tools: "JS",
      description: "Website",
    },
    training: {
      college: "College",
      year: 2024,
      subject: "Programming",
      size: 25,
      mode: "Online",
      duration: "1 day",
      notes: "",
    },
    courses: {
      subject: "Java",
      duration: "6 hours",
      level: "Beginner",
      mode: "Hybrid",
      audience: "Students",
      prerequisites: "None",
      outcomes: "Write code",
    },
    freelance: {
      client: "College",
      start: "2024-03-01",
      end: "2024-04-30",
      details: "Analysis",
    },
  };
  for (const [kind, data] of Object.entries(examples)) {
    await t.test("Create, edit, publish and delete " + kind, async () => {
      const url = "/manage/2/" + kind + "/";
      await trainer(url + "new");
      await trainer(url + "new", 422, {});
      await trainer(url + "new", 303, data);
      await admin("/manage/3/" + kind + "/1", 404);
      await admin(url + "1");
      await admin(url + "1", 303, {
        ...data,
        [Object.keys(data)[0]]: "Public entry",
      });
      assert.match(await guest("/trainers/2"), /Public entry/);
      if (kind === "courses") {
        const results = await guest("/trainers?q=public+entry&mode=Hybrid&city=Pune&sort=name");
        assert.match(results, /href="\/trainers\/2"/);
        assert.doesNotMatch(results, /href="\/trainers\/3"/);
        assert.match(await guest("/trainers/2"), /href="#courses"/);
        assert.match(await guest("/trainers?mode=Online&q=public+entry"), /No trainers found/);
        assert.match(await guest("/trainers?q=nothing-here"), /No trainers found/);
      }
      await trainer(url + "1/delete", 303, {});
      assert.doesNotMatch(await guest("/trainers/2"), /Public entry/);
    });
  }
  await t.test(
    "Reject reversed dates, accept inquiries and show them privately",
    async () => {
      await trainer("/manage/2/freelance/new", 422, {
        ...examples.freelance,
        start: "2025-01-01",
      });
      assert.match(await guest("/contact?trainer=2"), /Updated/);
      await guest("/contact", 303, {
        name: "Client",
        email: "contact@example.com",
        message: "Need training",
      });
      assert.match(await admin("/manage"), /Need training/);
      await admin("/manage/messages/1/delete", 303, {});
    },
  );
  await t.test(
    "Admin edits built-in courses at their existing URLs",
    async () => {
      for (const course of require("../backend/models/catalog")) {
        const url = "/courses/" + course.slug;
        const edit = "/manage/library/" + course.slug + "/edit";
        assert.match(await admin(url), /Edit this lesson/);
        assert.match(await admin(url + "/test"), /Edit questions/);
        assert.doesNotMatch(await guest(url), /Edit this lesson/);
        await trainer(edit, 403);
        const html = await admin(edit);
        assert.ok(html.includes('name="topic"'));
        const units = course.lessons,
          qs = course.questions;
        const data = {
          revision: 0,
          title: course.title,
          summary: "Updated description",
          minutes: course.minutes,
          category: course.category,
          topic: units.map((l) => l.title),
          content: units.map((l) => l.body),
          prompt: qs.map((q) => q.prompt),
          correct: qs.map((q) => q.correct),
          why: qs.map((q) => q.why || ""),
        };
        for (const key of [
          "example",
          "stage",
          "practice",
          "answer",
          "setup",
          "output",
        ])
          data[key] = units.map((l) => l[key] || "");
        for (const [key, prop] of Object.entries({
          subTitle: "title",
          subBody: "body",
          subTask: "practice",
          subAnswer: "answer",
        }))
          data[key] = units.map((l) => l.topics?.[0][prop] || "");
        for (const [i, key] of [
          "optionA",
          "optionB",
          "optionC",
          "optionD",
        ].entries())
          data[key] = qs.map((q) => q.options[i] || "");
        await admin(edit, 303, data);
        await admin(edit, 409, data);
        const stored = require("../backend/models/learning")
          .courses()
          .filter((c) => c.slug === course.slug);
        assert.equal(stored.length, 1);
        assert.equal(stored[0].summary, data.summary);
        assert.deepEqual(stored[0].lessons, units);
        assert.deepEqual(stored[0].questions, qs);
        await guest(url);
      }
    },
  );
  await t.test(
    "Students have restricted navigation and ranked best scores",
    async () => {
      const team = "/manage/students";
      await guest("/leaderboard", 302);
      await trainer("/leaderboard", 403);
      await trainer(team);
      await trainer(team + "/new", 403);
      await admin(team + "/new");
      const testCourse = require("../backend/models/catalog")[0];
      const url = "/courses/" + testCourse.slug;
      const accounts = [];
      for (const name of ["Robin", "Sam"]) {
        const email = name + "@example.com";
        await admin(team + "/new", 303, {
          name,
          email,
          password,
          college: "North College",
        });
        const student = client();
        await student("/student/login");
        await student("/student/login", 303, { email, password });
        accounts.push(student);
        const courses = await student("/courses");
        assert.match(courses, /href="\/leaderboard"/);
        assert.doesNotMatch(courses, /href="\/(trainers|manage|contact|login)/);
        for (const path of [
          "/manage",
          "/manage/library",
          "/contact",
          "/trainers",
          "/manage/students",
        ])
          await student(path, 403);
        await student("/", 302);
        await student(url + "/complete", 303, { lesson: 1 });
        assert.match(await student(url), /1 of 18 lessons complete/);
        const answers = Object.fromEntries(
          testCourse.questions.map((q, i) => ["q" + i, q.correct]),
        );
        await student(url + "/test", 303, answers);
        await student(url + "/test", 303, {
          ...answers,
          q0: (answers.q0 + 1) % 3,
        });
      }
      assert.match(await admin(team), /Robin/);
      const board = await accounts[0]("/leaderboard");
      assert.match(board, /Robin \(you\)/);
      assert.doesNotMatch(board, /@example.com/);
      assert.equal(board.match(/<td>#1<\/td>/g).length, 2);
      assert.equal(board.match(/<strong>100<\/strong>/g).length, 2);
      const id = db.one("SELECT id FROM students WHERE name=?", "Sam").id;
      const bulk = team + "/import";
      await trainer(bulk, 403);
      await admin(bulk);
      const rows =
        'Name,Email,College\nAsha,asha@example.com,"South, College"\nLee,lee@example.com,North College';
      await admin(bulk, 422, {
        rows: rows + "\nBad,LEE@example.com,New",
        action: "create",
      });
      assert.ok(
        !db.one("SELECT id FROM accounts WHERE email='asha@example.com'"),
      );
      assert.match(
        await admin(bulk, 200, { rows, action: "preview" }),
        /Review students/,
      );
      const result = await admin(bulk, 200, { rows, action: "create" });
      assert.match(result, /Download logins/);
      await admin(bulk, 422, { rows, action: "create" });
      const south = db.one(
        "SELECT id FROM colleges WHERE name='South, College'",
      ).id;
      assert.doesNotMatch(await trainer(team + "?college=" + south), /Robin/);
      assert.match(await admin(team + "?college=" + south), /Asha/);
      const filtered = await admin(team + "?college=" + south + "&q=ASHA");
      assert.match(filtered, /Asha/);
      assert.doesNotMatch(filtered, /Robin/);
      assert.match(await admin(team + "?college=" + south + "&q=Robin"), /No students match/);
      await trainer(team + "/" + id + "/college", 403);
      await admin(team + "/" + id + "/college", 303, {
        college: "South, College",
      });
      assert.doesNotMatch(
        await accounts[0]("/leaderboard?college=" + south),
        /Sam/,
      );
      assert.match(await accounts[1]("/leaderboard"), /Sam \(you\)/);
      const directory = await trainer(team + "?q=sam");
      assert.match(directory, /Sam/);
      assert.doesNotMatch(
        directory,
        /Robin|@example.com|Reset password|Deactivate/,
      );
      assert.match(await trainer(team + "/" + id), /Best score 100%/);
      assert.match(await admin(team + "/" + id), /1 of 18 lessons complete/);
      await accounts[0](team + "/" + id, 403);
      await guest(team + "/" + id, 302);
      await trainer(team + "/" + id + "/status", 403, {});
      await trainer(team + "/" + id + "/reset", 403, { password });
      await admin(team + "/" + id + "/status", 303, {});
      await trainer(team + "/" + id, 404);
      await accounts[1]("/leaderboard", 302);
      assert.doesNotMatch(
        await accounts[0]("/leaderboard?course=" + testCourse.slug),
        /Sam/,
      );
      await accounts[0]("/logout", 303, {});
    },
  );
  await t.test("Only admins can change branding, upload pictures or restore originals", async () => {
    const path = "/manage/website";
    await guest(path, 302);
    await trainer(path, 403);
    await trainer(path, 403, { name: "Not allowed" });
    const page = await admin(path);
    const csrf = page.match(/name="csrf" value="([^"]+)"/)[1];
    const upload = (image) => {
      const body = new FormData();
      body.set("csrf", csrf);
      body.set("name", "Learn & Teach");
      for (const key of ["speaker", "mentor", "workshop"]) {
        body.set(key, new Blob([image], { type: "image/png" }), "sample.png");
        body.set(key + "Alt", "Example " + key);
      }
      return body;
    };
    await admin(path, 422, { name: "   " });
    await admin(path, 422, upload("invalid picture"));
    assert.match(await guest("/"), /Skillfolio/);
    const png = await require("sharp")("frontend/public/0.webp").png().toBuffer();
    const bad = upload(png);
    bad.set("csrf", "invalid");
    await admin(path, 403, bad);
    await admin(path, 303, upload(png));
    const home = await guest("/");
    assert.match(home, /Learn &amp; Teach/);
    assert.match(await guest("/courses"), /Learn &amp; Teach/);
    for (const key of ["speaker", "mentor", "workshop"]) {
      assert.ok(home.includes("Example " + key));
      assert.match(await guest("/homepage-images/" + key), /^RIFF/);
    }
    assert.doesNotMatch(home, /speaker-mobile.webp/);
    await admin(path, 303, { name: "Skillfolio", speakerReset: "yes", mentorReset: "yes", workshopReset: "yes" });
    assert.match(await guest("/"), /speaker-mobile.webp/);
    await guest("/homepage-images/speaker", 404);
  });
  await t.test("Student join requests require admin approval", async () => {
    const path = "/contact?type=student";
    const applicant = client();
    const details = { name: "Demo Applicant", college: "Test College", email: "applicant@example.org" };
    assert.match(await applicant("/student/login"), /Request access/);
    assert.match(await applicant("/contact"), /Join as a student/);
    assert.match(await applicant(path), /Send join request/);
    await applicant(path, 422, { ...details, college: "" });
    await applicant(path, 303, details);
    await applicant(path, 303, { ...details, name: "Duplicate" });
    assert.equal(db.all("SELECT * FROM join_requests").length, 1);
    assert.ok(!db.one("SELECT id FROM accounts WHERE email=?", details.email));
    const url = "/manage/join-requests/" + db.one("SELECT id FROM join_requests").id;
    await applicant(url, 302);
    await trainer(url, 403);
    assert.match(await admin("/manage"), /Demo Applicant/);
    assert.match(await admin(url), /Test College/);
    await admin(url, 422, { ...details, password, email: "another@example.org" });
    await admin(url, 303, { ...details, password });
    await admin(url, 404);
    await applicant("/student/login");
    await applicant("/student/login", 303, { email: details.email, password });
    await applicant("/courses");
    const second = client();
    await second(path);
    await second(path, 303, { ...details, email: "second@example.org" });
    const decline = "/manage/join-requests/" + db.one("SELECT id FROM join_requests").id + "/delete";
    await admin("/manage");
    await admin(decline, 303, {});
    assert.equal(db.all("SELECT * FROM join_requests").length, 0);
    assert.ok(!db.one("SELECT id FROM accounts WHERE email='second@example.org'"));
  });
  await t.test("Request emails, admin replies and student decisions", async (t) => {
    const mail = require("../backend/models/mail");
    const requester = client();
    await requester("/contact?type=trainer");
    const details = {...profile,confirm:password,name:"Mira",email:"mira@example.org",message:"Java training"};
    await requester("/contact?type=trainer",422,{...details,confirm:"wrong"});
    await requester("/contact?type=trainer",303,{...details,email:"offline@example.org"});
    assert.match(await admin("/manage"), /Open email app/);
    assert.equal(mail.status().pending,0);
    process.env.BREVO_API_KEY = "test-only";
    process.env.MAIL_FROM = "sender@example.org";
    t.after(() => {
      delete process.env.BREVO_API_KEY;
      delete process.env.MAIL_FROM;
    });
    await requester("/contact?type=trainer",303,details);
    const person = {name:"Student", email:"joiner@example.org",college:"Town College"};
    await requester("/contact?type=student",303,person);
    await requester("/contact?type=student",303,person);
    assert.equal(mail.status().pending,2);
    const id = db.one("SELECT max(id) AS id FROM inquiries").id;
    const sid = db.one("SELECT id FROM join_requests WHERE email=?",person.email).id;
    const remind = "/manage/join-requests/"+sid+"/remind";
    await trainer(remind,403,{});
    await admin(remind,303,{});
    assert.equal(mail.status().pending,2);
    const sampleReport = await mail.report(email, async()=>({ok:true,json:async()=>({events:[
      {email,from:process.env.MAIL_FROM,event:"delivered"},
      {email:"other@example.org",from:process.env.MAIL_FROM,event:"blocked"}
    ]})}));
    assert.equal(sampleReport,"Latest outcome delivered, delivered 1");
    const mixed = await mail.report(email,async()=>({ok:true,json:async()=>({events:[
      {email,subject:"New student join request",event:"delivered"},
      {email,event:"error",reason:"sender not verified"}
    ]})}));
    assert.match(mixed,/Latest student notification delivered/);
    assert.doesNotMatch(mixed,/Check sender/);
    const specific = await mail.report(email, async url => {
      assert.equal(new URL(url).searchParams.get("email"),email);
      return {ok:true,json:async()=>({events:[
        {email,messageId:"test",event:"delivered"},
        {email,messageId:"<other>",event:"blocked"}
      ]})};
    },"<test>");
    assert.equal(specific,"Latest outcome delivered, delivered 1");
    db.run("DELETE FROM outgoing_mail WHERE subject='New student join request'");
    await admin(remind,303,{});
    assert.equal(mail.status().pending,2);
    assert.match(await admin("/manage"), /Send email/);
    const url = "/manage/reply/inquiry/"+id;
    const reply = {recipient:details.email,message:"Thanks for applying."};
    await trainer(url,403,reply);
    await admin(url,404,{...reply,recipient:"other@example.org"});
    await admin(url,303,reply);
    await admin("/manage/reply/student/"+sid,303,{...reply,recipient:person.email});
    await admin("/manage/join-requests/"+sid+"/delete",303,{});
    await admin(remind,404,{});
    const sent = [];
    for (let n=0;n<5;n++) await mail.deliver(async (url, options) => {
      sent.push(JSON.parse(options.body));
      return {ok:true};
    });
    assert.deepEqual(sent.map(m=>m.to[0].email), [email,email,details.email,person.email,person.email]);
    assert.match(sent[4].textContent,/declined/);
    assert.equal(sent[0].replyTo.email,details.email);
    assert.equal(sent[1].replyTo.email,person.email);
    assert.equal(sent[2].textContent,reply.message);
    assert.equal(sent[3].textContent,reply.message);
    assert.match(await admin("/manage/email"),/Send test to admin inbox/);
    await trainer("/manage/mail/test",403,{});
    await admin("/manage/mail/test",303,{recipient:"other@example.org"});
    await mail.deliver(async (_,options)=>{
      assert.equal(JSON.parse(options.body).to[0].email,email);
      return {ok:true};
    });
    assert.equal(mail.status().pending,0);
    mail.decision(person.email,true,"help@example.org");
    await mail.deliver(async()=>({status:401,ok:false}));
    assert.equal(mail.status().failed,1);
    await admin("/manage/mail/retry",303,{});
    await mail.deliver(async (_,options)=>{
      assert.match(JSON.parse(options.body).textContent,/approved/);
      return {ok:true};
    });
    assert.equal(mail.status().pending,0);
  });
  await t.test("Login and public contact emails can be updated independently", async () => {
    const path = "/manage/email", other = client();
    await other(path, 302);
    await trainer(path, 403);
    assert.match(await admin(path), /Public contact email/);
    await admin(path, 422, { kind: "contact", email: "invalid" });
    await admin(path, 303, { kind: "contact", email: "help@example.org" });
    assert.match(await other("/contact"), /mailto:help@example.org/);
    await other("/admin/login");
    await other("/admin/login", 303, { email, password });
    const next = "newadmin@example.org";
    const fields = { kind: "login", email: next, confirm: next, current: password };
    await admin(path, 422, { ...fields, current: "wrong" });
    await admin(path, 422, { ...fields, confirm: email });
    await admin(path, 422, { ...fields, email, confirm: email });
    await admin(path, 303, fields);
    await other(path, 302);
    await other("/admin/login");
    await other("/admin/login", 401, { email, password });
    await other("/admin/login", 303, { email: next, password });
    assert.match(await admin(path), /newadmin@example.org/);
    const home = await guest("/");
    assert.match(home, /mailto:help@example.org/);
    assert.doesNotMatch(home, /newadmin@example.org/);
    await admin(path, 303, { ...fields, email, confirm: email });
    await admin(path);
  });
  await t.test("Admin password change checks current password and revokes other sessions", async () => {
    const path = "/manage/password";
    const other = client();
    await other(path, 302);
    await trainer(path, 403);
    await other("/admin/login");
    await other("/admin/login", 303, { email, password });
    assert.match(await admin(path), /Confirm new password/);
    const replacement = "New-test-only-password-2026";
    const fields = { current: password, password: replacement, confirm: replacement };
    await admin(path, 403, { ...fields, csrf: "invalid" });
    await admin(path, 422, { ...fields, current: "incorrect" });
    await admin(path, 422, { ...fields, confirm: "different" });
    await admin(path, 422, { current: password, password: "short", confirm: "short" });
    await admin(path, 422, { current: password, password, confirm: password });
    await other("/manage");
    await admin(path, 303, fields);
    await admin("/manage");
    await other("/manage", 302);
    await other("/admin/login");
    await other("/admin/login", 401, { email, password });
    await other("/admin/login", 303, { email, password: replacement });
    await other("/manage");
    await other("/logout", 303, {});
  });
  await t.test("Admin recovery requires an unused code and signs out existing sessions", async () => {
    const path = "/admin/forgot-password";
    const visitor = client();
    assert.match(await visitor("/admin/login"), /Forgot password/);
    await visitor(path);
    await trainer("/manage/recovery",403);
    const current = "New-test-only-password-2026";
    await admin("/manage/recovery",422,{current:"incorrect"});
    const list = await admin("/manage/recovery",200,{current});
    const codes = [...list.matchAll(/<code>([\w-]{24})<\/code>/g)].map(m=>m[1]);
    assert.equal(codes.length,5);
    const fields = {email,code:codes[0],password,confirm:password};
    await visitor(path,403,{...fields,csrf:"wrong"});
    await visitor(path,422,{...fields,email:"other@example.com"});
    await visitor(path,422,{...fields,confirm:"different"});
    assert.match(await visitor(path,200,fields), /Password updated/);
    await visitor(path,422,fields);
    await admin("/manage",302);
    await admin("/admin/login");
    await admin("/admin/login",303,{email,password});
    await admin("/manage");
  });
  await t.test("Only admins can hide, restore and delete courses across all learning pages", async () => {
    const student = client();
    await student("/student/login");
    await student("/student/login", 303, {email:"Robin@example.com", password});
    const {courses} = require("../backend/models/learning");
    const builtin = courses().find(c=>c.builtin && c.questions.length);
    const form = "/manage/library/new";
    const data = {title:"Visibility test", category:"Practice", minutes:5, summary:"Practice",
      topic:"Introduction", content:"One lesson."};
    await admin(form);
    await admin(form,303,data);
    const custom = courses().find(c=>c.title===data.title);
    for (const c of [builtin,custom]) {
      const url = "/courses/"+c.slug, path = "/manage/library/"+(c.builtin||c.id);
      await guest(url);
      await trainer(path+"/delete",403);
      assert.ok((await admin("/manage/library")).includes(path+"/delete"));
      await admin(path+"/visibility",303,{published:0});
      for (const visit of [guest,trainer,student,admin]) {
        await visit(url,404);
        await visit(url+"/test",404);
        assert.ok(!(await visit("/courses")).includes('href="'+url+'"'));
      }
      await student(url+"/results/1",404);
      assert.ok(!(await student("/leaderboard")).includes('value="'+c.slug+'"'));
      await admin(path+"/visibility",303,{published:1});
      await student(url);
      const page = await admin(path+"/delete");
      const revision = page.match(/name="revision" value="(\d+)"/)[1];
      await admin(path+"/delete",409,{revision});
      await admin(path+"/delete",303,{revision,confirm:"delete"});
      await guest(url,404);
      await admin(path+"/edit",404);
      assert.ok(!courses(true).some(item=>item.slug===c.slug));
      assert.ok(!db.one("SELECT 1 FROM skill_attempts WHERE course=?",c.slug));
    }
    await admin(form,303,data);
    await guest("/courses/"+custom.slug,404);
  });
  await t.test("Admin imports trainer profiles and downloads unique logins", async () => {
    const path = "/manage/trainers/import";
    await guest(path, 302);
    await trainer(path, 403);
    const overview = await admin("/manage");
    assert.doesNotMatch(overview, /Import trainers|\/manage\/trainers\/import/i);
    assert.ok(overview.includes('href="/manage/trainers"'));
    assert.ok((await admin("/manage/trainers")).includes('href="/manage/trainers/import">Import trainers</a>'));
    assert.match(await admin(path), /Preview trainers/);
    const header = (await admin("/manage/trainers/template.csv")).trim();
    const first = 'Asha,asha@demo.org,Java Trainer,Pune,6,"Java, SQL",Java coach,Online,,https://example.org,https://linkedin.com/in/asha,';
    const second = 'Kiran,kiran@demo.org,Coach,Delhi,3,Python,Data coach,Hybrid';
    const rows = [header,first,second].join("\n");
    const create = (rows) => ({ action:"create", rows });
    await admin(path,403,{ ...create(rows), csrf:"bad" });
    await admin(path,422,create(first+"\n"+first));
    await admin(path,422,create(first+"\n"+second.replace("Hybrid","invalid")));
    await admin(path,422,create(second.replace("kiran@demo.org",email)));
    await admin(path,422,create(Array(201).fill(second).join("\n")));
    assert.match(await admin(path,200,{rows:second.replaceAll(",","\t")}), /Review trainers/);
    assert.match(await admin(path,200,{rows}), /Java, SQL/);
    assert.ok(!db.one("SELECT id FROM accounts WHERE email='asha@demo.org'"));
    const result = await admin(path,200,create(rows));
    const passwords = [...result.matchAll(/<code>([^<]+)<\/code>/g)].map(m=>m[1]);
    assert.equal(new Set(passwords).size,2);
    const imported = client();
    await imported("/trainer/login");
    await imported("/trainer/login",303,{email:"asha@demo.org",password:passwords[0]});
    const list = await guest("/trainers?q=Asha&mode=Online");
    assert.match(list,/Asha/);
    assert.ok(!list.includes(passwords[0]) && !list.includes("asha@demo.org"));
    await admin(path,422,create(rows));
    await admin("/manage");
  });
  await t.test("Older trainer requests need private completion before approval",async(t)=>{
    process.env.BREVO_API_KEY="fake";
    process.env.MAIL_FROM="admin@example.com";
    t.after(()=>{delete process.env.BREVO_API_KEY;delete process.env.MAIL_FROM});
    const address="legacy@example.com";
    const id=db.save("inquiries",{email:address,name:"Legacy",message:"Trainer join request\nOriginal message"});
    const review="/manage/new?request="+id;
    const html=await admin(review);
    assert.match(html,/Request full profile/);
    assert.doesNotMatch(html,/value="approve"/);
    const version=html.match(/name="version" value="([^"]+)"/)[1];
    await admin(review,409,{version,decision:"approve"});
    await admin(review,303,{version,decision:"invite"});
    const body=db.one("SELECT body FROM outgoing_mail WHERE recipient=?",address).body;
    const link=body.slice(body.indexOf("/contact?"));
    const user=client();
    assert.match(await user(link),/legacy@example.com/);
    const jpeg=await require("sharp")("frontend/public/0.webp").jpeg().toBuffer();
    await user(link,409,{...profile,confirm:password});
    await user(link,303,{...profile,name:"Legacy",email:address,confirm:password,upload:"data:image/jpeg;base64,"+jpeg.toString("base64")});
    await user(link,410);
    const complete=await admin(review);
    assert.match(complete,/data:image\/webp;base64/);
    const currentVersion=complete.match(/name="version" value="([^"]+)"/)[1];
    await admin(review,409,{version,decision:"decline"});
    await admin(review,303,{version:currentVersion,decision:"decline"});
    assert.ok(!db.one("SELECT 1 FROM trainer_applications WHERE inquiry=?",id));
    assert.ok(!db.one("SELECT 1 FROM accounts WHERE email=?",address));
    assert.match(db.one("SELECT body FROM outgoing_mail WHERE recipient=? ORDER BY id DESC LIMIT 1",address).body,/declined/);
  });
  await t.test("Trainer administration filters, request approval, progress and password reset",async()=>{
    const path="/manage/trainers";
    await guest(path,302);
    await trainer(path,403);
    await trainer(path+"/2/reset",403);
    const list=await admin(path+"?city=Pune&mode=Online&q=Asha&status=active");
    assert.match(list,/asha@demo.org/);
    assert.doesNotMatch(list,/kiran@demo.org/);
    assert.match(list,/View progress/);
    const applicant=db.one("SELECT * FROM inquiries WHERE email='mira@example.org' LIMIT 1");
    const review="/manage/new?request="+applicant.id;
    const html=await admin(review);
    assert.match(html,/value="approve">Approve/);
    assert.doesNotMatch(html,/name="password"|name="skills"|LocalTest-123456/);
    assert.match(html,/Engineer/);
    const version=html.match(/name="version" value="([^"]+)"/)[1];
    const fields={decision:"approve",version,title:"Override",password:"override"};
    await trainer(review,403,fields);
    await admin(review,409,{...fields,version:"stale"});
    await admin(review,303,fields);
    assert.equal(db.one("SELECT title FROM trainers JOIN accounts USING(id) WHERE email=?",applicant.email).title,"Engineer");
    const signed=client();
    await signed("/trainer/login");
    await signed("/trainer/login",303,{email:applicant.email,password});
    await admin(review,404);
    const id=db.one("SELECT id FROM accounts WHERE email=?",applicant.email).id;
    const reset=path+"/"+id+"/reset";
    await admin(reset);
    await admin(reset,422,{password:"short"});
    await admin(reset,303,{password:password+"new"});
    const account=client();
    await account("/trainer/login");
    await account("/trainer/login",303,{email:applicant.email,password:password+"new"});
    await admin(path);
  });
  await t.test("Deactivation, reactivation and logout", async () => {
    await admin("/manage/2/status", 303, {});
    const inactive = await admin("/manage?status=inactive&q=updated&page=99");
    assert.match(inactive, /href="\/manage\/2"/);
    assert.doesNotMatch(inactive, /href="\/manage\/3"/);
    assert.match(inactive, /href="\/manage\/students\/import"/);
    assert.match(await admin("/manage?status=active&q=updated"), /No trainers match/);
    await guest("/trainers/2", 404);
    await trainer("/manage/2", 302);
    await admin("/manage/2/status", 303, {});
    await guest("/trainers/2");
    await admin("/logout", 303, {});
    await admin("/manage", 302);
  });
});

test("Built-in lessons teach a concept, demonstrate it and offer practice", () => {
  const scenarios = require("../backend/models/scenarios");
  const basicExample = require("../backend/models/curriculum/basic");
  for (const course of require("../backend/models/catalog")) {
    for (const lesson of course.lessons) {
      const basic = basicExample(course.slug, lesson.title);
      assert.ok(basic?.example.trim() && basic.why.trim(), course.slug + " " + lesson.title);
      const pair = scenarios(course.slug, lesson.title);
      assert.equal(pair.length, 2, course.slug + " " + lesson.title);
      assert.notEqual(pair[0].code, pair[1].code, lesson.title);
      assert.notEqual(pair[0].question, pair[1].question, lesson.title);
      for (const program of pair) {
        for (const field of ["question", "run", "code", "output", "explanation"])
          assert.ok(program[field]?.trim(), course.slug + " " + lesson.title + " " + field);
      }
    }
  }
  const lessons = require("../backend/models/catalog").flatMap(course => course.lessons);
  assert.ok(lessons.length >= 351);
  for (const lesson of lessons) {
    const paragraphs = lesson.body.split(/\r?\n\s*\r?\n/);
    assert.equal(paragraphs.length, 3, lesson.title);
    for (const field of [...paragraphs, lesson.example, lesson.practice, lesson.answer]) {
      assert.ok(field?.trim(), lesson.title);
    }
    for (const topic of lesson.topics || []) {
      assert.ok(topic.body && topic.practice && topic.answer, topic.title);
    }
  }
});
