const { parse } = require("csv-parse/sync");
const { randomBytes } = require("node:crypto");
const { hash } = require("../models/password");
const db = require("../models/db");
const colleges = require("../models/colleges");
const { email, validate } = require("../models/forms");
const { missing } = require("./portfolio");
const fields = {
  name: { type: "text", label: "Student name", max: 80 },
  email,
  college: colleges.field,
};
const root = "/manage/students";

function assign(req, res) {
  const student = db.one(
    "SELECT s.name,c.name college FROM students s LEFT JOIN colleges c ON c.id=s.college_id WHERE s.id=?",
    req.params.id,
  );
  if (!student) return missing(res);
  const fields = { college: colleges.field };
  let error;
  if (req.method === "POST") {
    const result = validate(fields, req.body);
    if (!result.error) {
      db.transaction(() =>
        db.run(
          "UPDATE students SET college_id=? WHERE id=?",
          colleges.id(result.data.college),
          req.params.id,
        ),
      );
      return res.redirect(303, root);
    }
    error = result.error;
    res.status(422);
  }
  res.render("form", {
    title: "Assign college",
    hint:
      student.name +
      " will keep their progress and join this college’s leaderboard.",
    fields,
    values: req.body || student,
    back: root,
    submit: "Save college",
    collegeOptions: colleges.list(),
    error,
  });
}
function review(raw, fallback) {
  let records;
  try {
    records = parse(raw, {
      bom: true,
      delimiter: raw.split(/\r?\n/)[0].includes("\t") ? "\t" : ",",
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
      max_record_size: 2048,
      to: 202,
    });
  } catch {
    return { errors: ["Check your CSV formatting and quotation marks."] };
  }
  const header = records[0]?.map((x) => x.trim().toLowerCase()).join(",");
  const headed = ["name,email,college", "name,email"].includes(header);
  if (headed) records.shift();
  if (!records.length || records.length > 200)
    return { errors: ["Include 1 to 200 students per import."] };
  const rows = [],
    errors = [],
    seen = new Set();
  records.forEach((record, i) => {
    const prefix = "Row " + (i + (headed ? 2 : 1)) + " — ";
    if (record.length < 2 || record.length > 3) {
      errors.push(prefix + "Use Name, Email and College columns.");
      return;
    }
    const { data, error } = validate(fields, {
      name: record[0],
      email: record[1],
      college: record[2]?.trim() || fallback,
    });
    if (error) {
      errors.push(prefix + error);
      return;
    }
    if (seen.has(data.email))
      errors.push(prefix + "Duplicate email in this import.");
    else if (db.one("SELECT 1 FROM accounts WHERE email=?", data.email))
      errors.push(prefix + "This email is already registered.");
    seen.add(data.email);
    data.college = colleges.clean(data.college);
    rows.push(data);
  });
  return { rows, errors };
}
async function bulk(req, res) {
  const raw = typeof req.body?.rows === "string" ? req.body.rows : "";
  const fallback =
    typeof req.body?.college === "string" ? req.body.college : "";
  const render = (extra = {}) =>
    res.render("import-students", {
      title: "Import students",
      raw,
      fallback,
      options: colleges.list(),
      rows: [],
      errors: [],
      created: false,
      ...extra,
    });
  if (req.method === "GET") return render();
  const { rows, errors } = review(raw, fallback);
  if (errors.length) {
    res.status(422);
    return render({ errors });
  }
  if (req.body.action !== "create") return render({ rows });
  // Bound concurrent scrypt work. Keep the database writable while hashing.
  const hashes = [];
  for (let i = 0; i < rows.length; i += 2) {
    if (req.aborted || res.destroyed) return;
    await Promise.all(
      rows.slice(i, i + 2).map(async (row, j) => {
        row.password = "S" + randomBytes(15).toString("base64url");
        hashes[i + j] = await hash(row.password);
      }),
    );
  }
  if (
    !db.one(
      "SELECT 1 FROM sessions JOIN accounts ON accounts.id=sessions.account WHERE token=? AND expires>? AND active=1 AND role='admin'",
      req.session.token,
      Date.now(),
    )
  )
    return res.sendStatus(403);
  try {
    db.transaction(() =>
      rows.forEach((row, i) => {
        const id = db.save("accounts", {
          email: row.email,
          role: "student",
          hash: hashes[i],
        });
        db.save("students", {
          id,
          name: row.name,
          college_id: colleges.id(row.college),
        });
      }),
    );
  } catch (e) {
    if (!e.message.includes("UNIQUE constraint failed: accounts.email"))
      throw e;
    res.status(409);
    return render({
      errors: [
        "An email was registered during import. No students were added. Preview again.",
      ],
    });
  }
  return render({ rows, created: true });
}
module.exports = { assign, bulk };
