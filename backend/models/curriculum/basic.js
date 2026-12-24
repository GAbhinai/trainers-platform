const examples = require("./basics.json");

module.exports = function basicExample(slug, title) {
  const key = slug === "java-dsa" || slug === "python-dsa" ? "dsa" : slug;
  const group = examples[key];
  if (!group || !Object.hasOwn(group, title)) return null;
  const item = group[title];
  let label = "Basic example";
  if (key === "dsa") label = "Basic example · Trace by hand";
  if (["c-language", "java", "jdbc", "hibernate", "jsp", "spring", "spring-boot", "java-full-stack", "python-full-stack"].includes(key))
    label = "Basic example · Part of a program";
  return { ...item, label };
};
