const db = require("../../database/db");
const { randomUUID } = require("node:crypto");

const slots = [
  [
    "speaker",
    "First slide",
    "Trainer leading a workshop for business professionals",
  ],
  ["mentor", "Second slide", "Mentor guiding a learner at a laptop"],
  ["workshop", "Plan a workshop", "Workshop with a trainer and participants"],
];

function name() {
  return (
    db.one("SELECT name FROM website_settings WHERE id=1")?.name ?? "Skillfolio"
  );
}

function photos() {
  const saved = db.all("SELECT slot, alt, version FROM homepage_images");
  return Object.fromEntries(
    slots.map(([slot, label, originalAlt]) => {
      const item = saved.find((row) => row.slot === slot);
      const original = "/" + slot + ".webp";
      return [
        slot,
        {
          label,
          original,
          originalAlt,
          custom: Boolean(item),
          src: item
            ? "/homepage-images/" + slot + "?v=" + item.version
            : original,
          alt: item ? item.alt : originalAlt,
        },
      ];
    }),
  );
}

function save(siteName, changes, session) {
  return db.transaction(() => {
    if (
      !db.one(
        `SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account
      WHERE s.token=? AND s.expires>? AND a.active=1 AND a.role='admin'`,
        session.token,
        Date.now(),
      )
    )
      return false;
    db.run(
      "INSERT OR REPLACE INTO website_settings(id,name) VALUES (1,?)",
      siteName,
    );
    for (const { slot, reset, image, alt } of changes) {
      if (reset) db.run("DELETE FROM homepage_images WHERE slot=?", slot);
      else if (image)
        db.run(
          "INSERT OR REPLACE INTO homepage_images(slot,image,alt,version) VALUES (?,?,?,?)",
          slot,
          image,
          alt,
          randomUUID(),
        );
      else db.run("UPDATE homepage_images SET alt=? WHERE slot=?", alt, slot);
    }
    return true;
  });
}

module.exports = { name, photos, save };
