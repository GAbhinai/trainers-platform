# Skillfolio

[Open the live website](https://skillfolio-trainers.onrender.com/) · [Installation guide](docs/START-HERE.txt) · [Administration and hosting](docs/GUIDE.md)

Skillfolio lets trainers publish professional profiles, students take courses and tests, and administrators review applications and manage accounts.

## Where to find things

| Folder | What it contains | Start here |
| --- | --- | --- |
| [frontend](frontend/) | The pages people see, styles, images and browser interactions | [Page templates](frontend/views/) and [public assets](frontend/public/) |
| [backend](backend/) | Login, permissions, trainer approvals, courses and email notifications | [Server](backend/server.js), [routes](backend/routes.js) and [controllers](backend/controllers/) |
| [database](database/) | Table definitions, database connection, setup and sample records | [Schema](database/schema.sql) and [sample data](database/seed.js) |
| [docs](docs/) | Setup, administrator instructions and offline syllabus | [Start here](docs/START-HERE.txt) |
| [tests](tests/) | Checks for login, applications, courses and data transfers | [Website tests](tests/portfolio.test.js) |
| [tools](tools/) | Scripts to build the syllabus and check course examples | [Syllabus generator](tools/syllabus.js) |

## Run the website

Open the folder containing **package.json** in VS Code. Use Node.js 24.17 or later in the 24 series. One command starts the whole site.

**Existing installation** — open Terminal and run

~~~powershell
npm.cmd start
~~~

**First installation** — run these commands in order

~~~powershell
npm.cmd ci
npm.cmd run setup
npm.cmd start
~~~

Open [localhost:3100](http://localhost:3100/) or [choose a login](http://localhost:3100/login). Initial local passwords are generated in the private .env file. On macOS and Linux, use npm in place of npm.cmd.

## Common changes

- **Homepage** — edit [spotlight.ejs](frontend/views/spotlight.ejs) or change the images and site name under Admin → Website settings.
- **Colors and layout** — edit [design.css](frontend/public/design.css). Browser scripts live alongside the styles.
- **Trainer applications** — see the [application controller](backend/controllers/applications.js) and [review page](frontend/views/application.ejs).
- **Lessons and examples** — see [curriculum](backend/models/curriculum/) and [scenarios](backend/models/scenarios/).
- **Database** — new local copies use database/portfolio.sqlite. Existing installations keep their DATABASE setting. The hosted site uses Turso.

Run **npm.cmd test** from the project root to check your changes. Keep .env, private databases and API keys out of Git. The root package files install dependencies for the whole project. Dockerfile and railway.json are hosting configuration.
