const db = require("../../database/db");

module.exports = function directory(active, query) {
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const words = q.toLowerCase().split(/\s+/);
  const cities = [...new Set(active.map((t) => t.city))].sort();
  const city = cities.includes(query.city) ? query.city : "";
  const sort = ["name", "experience"].includes(query.sort) ? query.sort : "";
  const offers = db.all(`
    SELECT c.trainer, c.subject, c.mode
    FROM courses c JOIN accounts a ON a.id=c.trainer
    WHERE a.active=1 ORDER BY c.id DESC
  `);
  const modes = require("./forms").profile.delivery_mode.type;
  const mode = modes.includes(query.mode) ? query.mode : "";
  const byTrainer = new Map();
  for (const offer of offers) {
    if (mode && mode !== offer.mode) continue;
    if (!byTrainer.has(offer.trainer)) byTrainer.set(offer.trainer, []);
    byTrainer.get(offer.trainer).push(offer);
  }
  const trainers = [];
  for (const t of active) {
    if (city && city !== t.city) continue;
    const courses = byTrainer.get(t.id) || [];
    const text = [t.name, t.title, t.city, t.skills].join(" ").toLowerCase();
    const missing = words.filter((word) => !text.includes(word));
    const course = courses.find((c) =>
      missing.every((word) => c.subject.toLowerCase().includes(word)),
    );
    // Subject searches must match a course offered in the requested mode.
    if (!course && (missing.length || (mode && t.delivery_mode !== mode))) continue;
    trainers.push({ ...t, course });
  }
  if (sort === "name") trainers.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "experience")
    trainers.sort((a, b) => b.experience - a.experience);
  return { trainers, cities, city, modes, mode, sort, q };
};
