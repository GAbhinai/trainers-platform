// Only load trusted, packaged files. Course authors can create arbitrary titles.
const groups = new Map();
const fs = require("node:fs");
for (const file of fs.readdirSync(__dirname)) {
  if (file.endsWith(".json"))
    groups.set(file.slice(0, -5), require("./" + file));
}
module.exports = function scenarios(slug, title) {
  const group = groups.get(slug);
  return group && Object.hasOwn(group, title) ? group[title] : [];
};
