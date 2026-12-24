const db = require("./db");
const { hash } = require("../backend/models/password");
const { validate, email, password } = require("../backend/models/forms");
const samples = [
  [
    "Arjun Reddy",
    "Full Stack Developer",
    "Hyderabad",
    10,
    "React, Node.js, JavaScript",
    "I teach developers to build web applications from the database to the browser. My workshops pair short demos with code reviews.",
    "Campus recruitment portal",
    "Build a searchable job board with a REST API.",
    "Digital hiring platform",
  ],
  [
    "Priya Sharma",
    "Data Science & AI Trainer",
    "Bengaluru",
    8,
    "Python, Machine Learning, SQL",
    "I help teams turn messy data into decisions through guided notebooks and applied statistics.",
    "Demand forecasting",
    "Train and evaluate a sales forecast.",
    "Retail analytics dashboard",
  ],
  [
    "Vikram Rao",
    "Cloud & DevOps Architect",
    "Pune",
    14,
    "AWS, Docker, Kubernetes",
    "I coach engineering teams on cloud infrastructure, release automation and service reliability.",
    "Cloud migration",
    "Containerize a service and automate deployment.",
    "Deployment automation",
  ],
  [
    "Meera Nair",
    "Leadership Coach",
    "Chennai",
    12,
    "Leadership, Communication, Coaching",
    "I work with first-time managers to improve feedback and build trust in distributed teams.",
    "Manager development program",
    "Run a feedback session and agree on development goals.",
    "Team facilitation guide",
  ],
];
async function seed() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, TRAINER_PASSWORD, NODE_ENV } =
    process.env;
  const demo = NODE_ENV !== "production";
  const admin = validate(
    { email, password },
    { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  );
  if (
    admin.error ||
    (!demo && ADMIN_PASSWORD.includes("Demo-")) ||
    (demo && validate({ password }, { password: TRAINER_PASSWORD }).error)
  )
    throw Error("Set valid seed credentials in .env");
  if (db.one("SELECT 1 FROM accounts"))
    throw Error("Already initialized. Existing accounts unchanged.");
  const secret = await hash(ADMIN_PASSWORD);
  const studentHash =
    demo && process.env.STUDENT_PASSWORD
      ? await hash(process.env.STUDENT_PASSWORD)
      : null;
  const authorHash =
    demo && process.env.AUTHOR_PASSWORD
      ? await hash(process.env.AUTHOR_PASSWORD)
      : null;
  const hashes = demo
    ? await Promise.all(samples.map(() => hash(TRAINER_PASSWORD)))
    : [];
  db.transaction(() => {
    db.save("accounts", {
      email: admin.data.email,
      hash: secret,
      role: "admin",
    });
    if (!demo) return;
    samples.forEach(
      (
        [
          name,
          title,
          city,
          experience,
          skills,
          bio,
          project,
          outcomes,
          details,
        ],
        i,
      ) => {
        const id = db.save("accounts", {
          email: name.split(" ")[0].toLowerCase() + "@example.com",
          hash: hashes[i],
          role: "trainer",
        });
        db.save("trainers", {
          id,
          name,
          title,
          city,
          experience,
          skills,
          bio,
          photo: "",
          portrait: "/" + i + ".webp",
        });
        const subject = [
          "Full stack web development",
          "Applied machine learning",
          "Cloud deployment",
          "Leading remote teams",
        ][i];
        db.save("courses", {
          trainer: id,
          subject,
          audience: i === 3 ? "New managers" : "Final-year students",
          level: "Intermediate",
          prerequisites: i === 3 ? "Team experience" : "Basic programming",
          duration: "24 hours",
          mode: "Hybrid",
          outcomes,
        });
        db.save("projects", {
          trainer: id,
          name: project,
          role: "Project lead",
          duration: "6 months",
          tools: i === 3 ? "Miro, Zoom" : skills,
          description:
            details +
            " designed with pilot users and delivered in three phases.",
        });
        db.save("training", {
          trainer: id,
          college: [
            "Deccan College of Engineering",
            "Oak Valley Institute",
            "Riverbend College",
            "Coastal Business School",
          ][i],
          year: 2025,
          subject,
          duration: "3 days",
          mode: "In person",
          size: 40 + i * 5,
          notes: "Included group exercises and individual feedback.",
        });
        db.save("freelance", {
          trainer: id,
          client: [
            "BrightPath Labs",
            "Juniper Retail",
            "Peakline Systems",
            "Northlight Studio",
          ][i],
          start: "2024-05-12",
          end: "2024-09-30",
          details: details + " with a handover workshop for the client team.",
        });
      },
    );
    if (studentHash) {
      const id = db.save("accounts", {
        email: "student@example.com",
        role: "student",
        hash: studentHash,
      });
      db.save("students", { id, name: "Demo Student" });
    }
    if (authorHash) {
      const id = db.save("accounts", {
        email: "author@example.com",
        role: "author",
        hash: authorHash,
      });
      db.save("authors", { id, name: "Demo Author" });
    }
  });
  console.log(demo ? "Demo accounts initialized." : "Administrator initialized.");
}
module.exports = seed;
if (require.main === module) {
  seed().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
