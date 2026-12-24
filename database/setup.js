// Local installation only. Never overwrite an existing configuration or database.
const fs = require("node:fs");
const { randomBytes } = require("node:crypto");
const { parseEnv } = require("node:util");

async function setup() {
  process.chdir(require("node:path").resolve(__dirname,".."));
  if (process.env.NODE_ENV === "production")
    throw Error("Use backend/deploy/start.js for a production database.");
  if (fs.existsSync(".env") || fs.existsSync("portfolio.sqlite") || fs.existsSync("database/portfolio.sqlite"))
    throw Error("Existing configuration or database found. Nothing changed. Use npm start for an initialized installation.");
  const settings = parseEnv(fs.readFileSync(".env.example", "utf8"));
  for (const key of ["ADMIN_PASSWORD", "TRAINER_PASSWORD", "AUTHOR_PASSWORD", "STUDENT_PASSWORD"])
    settings[key] = randomBytes(18).toString("base64url");
  fs.writeFileSync(".env", Object.entries(settings).map(([k,v]) => k+"="+v).join("\n")+"\n",
    { flag: "wx", mode: 0o600 });
  Object.assign(process.env, settings);
  await require("./seed")();
  console.log("Your private initial passwords are in .env. Keep this file local.");
  console.log("Start the site with npm start and open http://127.0.0.1:3100/login");
}
setup().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
