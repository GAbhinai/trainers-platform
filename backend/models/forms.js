const field = (label, type = "text", max = 120, optional = false) => ({
  label,
  type,
  max,
  optional,
});
const area = (label, optional = false) =>
  field(label, "textarea", 2000, optional);
const number = (label, min, max) => ({ ...field(label, "number", max), min });
const email = field("Email address", "email", 254);
const password = field("Password", "password", 128);
const duration = field("Duration"),
  subject = field("Subject");
const mode = field("Delivery mode", ["In person", "Online", "Hybrid"]);
const profile = {
  name: field("Full name", "text", 70),
  title: field("Professional title"),
  city: field("Location"),
  delivery_mode: { ...mode, optional: true, placeholder: "Use course modes only" },
  experience: number("Years of experience", 0, 80),
  skills: field("Skills (comma separated)", "text", 300),
  photo: field("Portrait URL (HTTPS)", "url", 500, true),
  portfolio: {
    ...field("Portfolio URL", "url", 500, true),
    placeholder: "https://yourwebsite.com",
  },
  linkedin: {
    ...field("LinkedIn URL", "url", 500, true),
    domain: "linkedin.com",
    placeholder: "https://www.linkedin.com/in/yourname",
  },
  instagram: {
    ...field("Instagram URL", "url", 500, true),
    domain: "instagram.com",
    placeholder: "https://www.instagram.com/yourname",
  },
  bio: area("Biography"),
};
const sections = {
  courses: {
    label: "Courses",
    item: "course",
    fields: {
      subject,
      audience: field("Target audience"),
      level: field("Level", [
        "Beginner",
        "Intermediate",
        "Advanced",
        "All levels",
      ]),
      prerequisites: field("Prerequisites", "text", 400),
      duration,
      mode,
      outcomes: area("Learning outcomes"),
    },
  },
  projects: {
    label: "Projects",
    item: "project",
    fields: {
      name: field("Project name"),
      role: field("Role"),
      duration,
      tools: field("Technologies or tools", "text", 400),
      description: area("Description"),
    },
  },
  training: {
    label: "Training history",
    item: "training engagement",
    fields: {
      college: field("College or institution"),
      year: number("Year", 1950, new Date().getFullYear()),
      subject,
      duration,
      mode,
      size: number("Batch size", 1, 100000),
      notes: area("Public notes", true),
    },
  },
  freelance: {
    label: "Freelance work",
    item: "freelance assignment",
    fields: {
      client: field("Client or organization"),
      start: field("Start date", "date"),
      end: field("End date", "date"),
      details: area("Project details"),
    },
  },
};
const joinRequest = {
  name: field("Full name", "text", 80),
  email,
  college: field("College name", "text", 140),
  course: field("Course of interest", "text", 120, true),
  message: area("Message to the admin", true),
};
const contact = {
  name: field("Your name"),
  email,
  message: area("Training requirements"),
};
function validate(fields, body) {
  const data = {};
  for (const [key, f] of Object.entries(fields)) {
    let v = typeof body[key] === "string" ? body[key] : "";
    if (f.type !== "password") v = v.trim();
    data[key] = v;
    if (!v && f.optional) continue;
    let valid =
      !!v &&
      !v.includes("\0") &&
      v.length <= (f.type === "number" ? 10 : f.max);
    if (Array.isArray(f.type)) valid = f.type.includes(v);
    if (f.type === "number")
      valid = /^\d+$/.test(v) && +v >= f.min && +v <= f.max;
    if (f.type === "date")
      valid =
        /^[1-9]\d{3}-\d\d-\d\d$/.test(v) &&
        !isNaN(Date.parse(v)) &&
        new Date(v).toISOString().startsWith(v);
    if (f.type === "email") {
      valid = valid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      data[key] = v.toLowerCase();
    }
    if (f.type === "password" && v.length < 12)
      return { error: "Use at least 12 characters for the password." };
    if (f.type === "url") {
      const url = URL.parse(v);
      valid =
        valid &&
        !!url &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password;
      if (valid && f.domain)
        valid =
          url.hostname === f.domain || url.hostname.endsWith("." + f.domain);
      if (valid) data[key] = url.href;
    }
    if (key === "skills") valid = valid && v.split(",").some((x) => x.trim());
    if (!valid) return { error: "Check the field “" + f.label + "”." };
  }
  if (data.start > data.end)
    return { error: "End date must be on or after the start date." };
  return { data };
}
module.exports = { sections, profile, email, password, contact, joinRequest, validate };
