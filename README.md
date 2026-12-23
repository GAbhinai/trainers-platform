# Skillfolio

A public trainer directory and private portfolio editor. Node.js 24, Express and EJS keep page rendering and form handling in one service. SQLite is a good fit for one persistent server with modest write traffic. No separate database daemon, cloud account or frontend build is needed.

## Quick start on Windows

1. Install Node.js 24.17 or later in the 24.x series with npm. Extract the ZIP fully. In the folder containing package.json, open PowerShell.
2. Run these commands on a fresh copy.

~~~powershell
npm.cmd ci
npm.cmd run setup
npm.cmd start
~~~

3. Open [the website](http://127.0.0.1:3100/) or [choose a login](http://127.0.0.1:3100/login). On macOS and Linux use npm instead of npm.cmd. No separate database server is required.
4. If another copy is running on port 3100, change PORT in the new .env to 3101 and use that port in the URL. Each installation has its own SQLite file.
5. Press Ctrl+C to stop. Use only npm.cmd start to restart. Run npm.cmd test for isolated checks.

## First login

Setup creates a local .env file with fresh random passwords. Open it privately in a text editor. Use the value after the equals sign for the matching account. Do not share this file. These are initial credentials only. Changes made on the website update the database, not the .env file.

| Role | Email | Initial password field |
|---|---|---|
| Admin | admin1website1@gmail.com | ADMIN_PASSWORD |
| Trainer | arjun@example.com | TRAINER_PASSWORD |
| Author | author@example.com | AUTHOR_PASSWORD |
| Student | student@example.com | STUDENT_PASSWORD |

Admin password changes are under Dashboard → Quick links → Change password. Trainers use Edit profile → New password. Admins reset student and author passwords from Manage students and Course authors. The additional local demo trainers priya, vikram and meera at example.com use the initial trainer password. Do not publish this demo database.

For manual local setup copy .env.example to .env, fill in all four passwords with different values of 12–128 characters and run npm.cmd run seed once instead of npm.cmd run setup. Existing accounts are never overwritten by seeding.

## Container deployment

Dockerfile runs deploy/start.js with a persistent directory at /data. Mount a writable persistent volume at /data before first boot. Set ADMIN_EMAIL to your real address and ADMIN_PASSWORD to a unique private initial secret through your host. Never commit these settings. The production launcher creates only the admin on a fresh volume. Remove the seed credentials from host settings after initialization. Configure HTTPS and one application replica. Set TRUST_PROXY_HOPS only when the exact number of trusted reverse proxies has been verified. The readiness endpoint is /healthz. No hosting or automatic publication is triggered by local setup.

## Workflows and assumptions

Select [Login](http://127.0.0.1:3100/login) and choose Admin Login, Trainer Login, Student Login or Course Author Login. Each card opens its own sign-in form. Direct links still work.

### Trainer applications

Trainers apply at /contact?type=trainer with their profile, optional photo and a password of at least 12 characters. Only the password hash is stored. The profile stays private until approval. Open Manage trainers, expand Trainer join requests and choose Review request. Approve creates the login and publishes the submitted profile. Decline removes the application. Both actions queue an email when Brevo is enabled.

For older requests without profile fields, use Request full profile to email a private link valid for seven days. A new link invalidates the previous one. The site needs email delivery configured for this action. Render supplies the public origin. For other hosts, set PUBLIC_URL to your public HTTPS origin. Admins can still add trainers directly.

### Students

Under Dashboard → Students, create a login with a display name, email and private password. Students sign in at /student/login. They can only access courses, their own results and the leaderboard. Use an alias for the display name if desired. Students in the same college see each other's display names and best scores. Each published course with a test contributes the best rounded percentage once. Ties share rank. Deactivation signs the student out and removes their scores from the board until reactivation.

### Delegate course publishing

1. In the admin dashboard select **Course authors → Add author**. Enter a name, a unique email and a password of at least 12 characters. Generate password creates a random password in the browser. Save it securely before submitting. Use one account per person.
2. Give the author their credentials privately and the [course author login](http://127.0.0.1:3100/author/login). The local link works on this computer only. For access from other devices deploy the site over HTTPS and use your hosted domain. No invitation is sent automatically.
3. Authors can add courses and edit their own published courses. They cannot unpublish, see the admin inbox, manage users or access other authors’ editors. Admins can reset passwords and deactivate authors, ending active sessions without removing published work.
4. **Activity history** shows who created or edited each shared course and who changed its visibility. Expand a record for field changes, including lessons and test questions. The log uses India Standard Time. It covers changes through the application from this upgrade onward. Existing courses without an original creator record are admin-managed. Admins can also edit built-in courses. Open a published course and select **Edit course**, **Edit this lesson**, or **Edit questions** on the test page. Select **Save changes** to update the existing URL without republishing. Built-in edits are stored in SQLite and replace the original content on the site. The offline syllabus uses the original files.

### Paste lessons and questions

The editor supports individual entries, duplication, reordering, bulk paste and preview. Keep a source copy until submission. Unsaved work is held in the open page.

Start each lesson with a title on its own line prefixed by two hash signs and a space, for example `## First budget`. Follow it with lesson text, then the next heading.

Paste question rows from Excel without a header, or use a pipe separator. Give the question, three or four choices, the correct letter and an optional explanation. For example:

```text
Which function adds values? | MIN | SUM | MAX | B | SUM adds the numbers.
Which is largest? | 4 | 3 | 9 | 2 | C
```

### Publish to all trainers

1. Sign in through Admin login, then choose **Add course** in the Shared courses section of the Dashboard.
2. Enter a title, category, estimated time in minutes, summary and at least one lesson. Examples and the multiple-choice test are optional.
3. Select **Publish course**. The next time any trainer opens Courses or their dashboard, the new material appears automatically. Future accounts see the same library. Anyone can practice as a guest, so include only public material.
4. Open **Manage courses** to unpublish or republish your additions. Unpublishing hides the course while retaining progress and scores. Use Edit to update a course in place. Changed lessons must be completed again. Unchanged lessons retain progress, and earlier tests preserve their original answer keys. Best scores cover all versions. Built-in courses live in models/catalog.js and models/curriculum/.

**Add profile offering** on a trainer profile lists a service that trainer teaches. Shared courses are stored once in library_courses and do not change individual portfolios.

- Admin opens Dashboard to create a trainer, manage their history, reset their password, change their email, activate or deactivate their account, and read or delete inquiries. Give each trainer their credentials privately. Trainers can change their password under Edit profile.
- Trainers can edit only their own profile, courses and history. Save publishes immediately. Deactivation removes public visibility and revokes sessions while retaining records. There is no permanent account deletion in the UI.
- Public profiles show all saved portfolio fields, including training notes. Obtain permission to publish client details. Credentials and inquiry data are private. The first three active trainers by ID appear on Home. Search covers names, locations, titles and skills.
- Portraits use HTTPS URLs. Empty portraits fall back to a seeded image or initial. Contact saves to the admin inbox for manual follow-up. It does not send email.
- Projects use free-text durations. Freelance work requires both dates. Training is historical, so future years are rejected.
- Course fields to collect include subject, audience, level, prerequisites, duration, mode and learning outcomes. The course editor and public field labels share definitions in models/forms.js. To add Telugu, localize those labels and the English text in views and controllers, preserve stored field names and option values, and set the HTML lang and font fallback accordingly.

## Interface

The responsive navigation keeps Login visible and groups the main links in a menu on phones. On the homepage, use Previous or Next to switch between trainer discovery and self-paced learning. The banner uses responsive WebP images and locally served typefaces. Artwork notes and prompts are in PHOTOGRAPHY.md.

## Project map

The [course library](http://127.0.0.1:3100/courses) contains 18 programming, data structures and algorithms,, frontend, database, backend and full-stack courses alongside the three original short courses. The new tracks provide 422 practice tasks across 342 lessons, including 80 subtopic exercises and 18 final projects. Search by course, lesson or subtopic title, choose a subject, then expand any chapter. Each lesson includes a short explanation, a worked example or design sketch, a task and a suggested solution or acceptance criteria. Practice code in a separate local workspace. Examples may be fragments requiring the imports and setup from the course. Task completion is self-reported. Each course has a five-question graded test. These courses are independent of the training services a trainer advertises. Guests and admins can practice without saving. Trainers can mark lessons complete and resume later. They can also take a test directly. Four correct answers pass and retries are unlimited. These are informal knowledge checks, not verified qualifications.

The server grades submissions. Trainers can revisit their five most recent attempts per course. The management view shows progress, best score and attempt count to the trainer and administrator. These results never appear on public profiles. The existing database automatically gains lesson_progress and skill_attempts on server restart. No re-seeding is needed. Preserve question and option order for existing slugs because saved answers reference option positions. Use a new slug for revised material and retain earlier versions for history.

```text
.env.example             Local configuration template
.gitignore               Local state exclusions
package.json             Commands and dependencies
package-lock.json        Locked versions
server.js                Express, headers, assets and errors
routes.js                Public and protected endpoints
schema.sql               SQLite tables, references and constraints
seed.js                  Initial accounts and sample data
portfolio.test.js        HTTP integration checks
controllers/
  authors.js             Accounts and admin activity log
  library.js             Admin course creation and publication controls
  learning.js            Lessons, completion, assessments and review
  auth.js                Login, logout, sessions, CSRF and role checks
  portfolio.js           Profiles, history, dashboard and inquiries
models/
  history.js             Course change records and learning history
  catalog.js             Built-in catalog and original short courses
  curriculum/            Course materials and a validated content loader
  learning.js            Progress summary and grading
  db.js                  Database access and transactions
  forms.js               Field definitions and validation
  password.js            Salted scrypt and password verification
views/
  spotlight.ejs login-options.ejs   Homepage slides and role selection
  activity.ejs authors.ejs   Change history and author management
  library.ejs author.ejs entry.ejs   Shared course management and editing fields
  catalog.ejs reader.ejs Course library and lesson navigation
  assessment.ejs result.ejs   Skill tests and answer review
  header.ejs footer.ejs  Shared navigation and layout
  directory.ejs          Home and search
  person.ejs meta.ejs    Shared profile details
  profile.ejs            Public and editing views
  dashboard.ejs          Accounts and inbox
  login.ejs              Role-specific login
  channels.ejs           Public admin WhatsApp and email links, independent of login credentials
  form.ejs delete.ejs    Form controls
  notice.ejs             Status pages
public/
  studio.css import.js credentials.js   Editor layout, paste parser and password generator
  author.js              Lesson and question controls
  learning.css           Course and assessment layouts
  mark.svg workshop.webp 0.webp 1.webp 2.webp 3.webp
  speaker*.webp mentor*.webp   Desktop and mobile workshop imagery
  newsreader.woff2 Newsreader-license.txt   Local display typeface and license
  style.css site.js      Responsive styles and browser validation
```

An account has many sessions and at most one trainer profile via a shared primary key. Each profile owns many courses, projects, training engagements and freelance assignments via the trainer foreign key. Inquiries are independent. See schema.sql for the full model.

## Environment and deployment

| Setting | Purpose |
|---|---|
| HOST | Bind address, normally 127.0.0.1 |
| PORT | HTTP port, default 3100 |
| DATABASE | Writable SQLite file on persistent local storage |
| NODE_ENV | development for demos, production for secure cookies and admin-only seeding |
| ADMIN_EMAIL and ADMIN_PASSWORD | Initial admin, required at seed time |
| TRAINER_PASSWORD | Development seed only |

1. Use a fresh deployment and database. Install with `npm ci --omit=dev`. Set NODE_ENV=production before seeding. Supply a real admin email and a unique random password of 12 to 128 characters through protected environment settings. Never deploy the demo database.
2. Run `npm run seed` once. Remove seed secrets from the runtime environment. Keep HOST, PORT, DATABASE and NODE_ENV configured. Start with `npm start` under a service supervisor.
3. Serve through HTTPS. Production cookies require HTTPS. Keep the Node port private. The default IP limiter sees a reverse proxy as one client. Configure Express trust proxy for your exact trusted proxy addresses and overwrite forwarded headers at the proxy before serving multiple clients. Review limits for the expected audience.
4. Restrict file access to the service account. Schedule consistent SQLite backups including active WAL changes using the SQLite backup API, and test restores. Plan migrations explicitly for schema changes. Review inquiry retention and privacy requirements before collecting real data.
5. Sessions expire after eight hours. Anonymous form sessions last one hour. Login rotates the token, and logout deletes it. The rate limiter is local to one process. For multiple replicas, migrate to a shared database and shared rate limiter before scaling.

## Curriculum checks

Run `node syllabus.js` to regenerate Syllabus.html with offline explanations, examples and solutions. The links to interactive tests use the local server. Run `node verify-dsa.js` with Java 17+ and Python 3.10+ on PATH to check 70 examples against expected output. Subtopic exercises count toward their parent lesson. The paired DSA courses share concepts and exercises while using separate examples, quizzes and progress.

## Trainer photos
Choose a JPG, PNG or WebP file up to 5 MB in Add trainer or Edit profile. JavaScript prepares a centered square preview. The server verifies and re-encodes it as WebP in SQLite. Saving publishes the photo on active profiles. Remove photo clears it on save. A public HTTPS image URL is also supported.
Trainers can select Students on their dashboard to search all active student display names and view published course progress, attempts and best scores. Only admins manage accounts and see student emails. Students retain private answer reviews.

### Bulk student accounts and colleges

Sign in as admin. Open Students → Import students. Download public/students-template.csv, replace the examples with real details, then upload the UTF-8 CSV or paste an Excel range. Keep columns in Name, Email, College order. A default college supplies missing third-column values. Preview and confirm up to 200 rows per batch. Validation rejects the whole batch for duplicate or existing emails. Large imports take time because every account gets a separate password hash.

Download the generated logins immediately, store them securely and give each student only their own credentials. No email is sent. Reset lost passwords from Students. Students added before this feature are unassigned and see only their own results until the admin uses Assign college. Changing a college moves the student's existing scores with them. All published courses remain shared. Students rank only within their own college. Trainers and admins can filter the student directory across colleges.

### Lesson format

Built-in lessons start with a beginner introduction and a concept explanation. The reader places the third paragraph after the example under **How it works**. Use blank lines between paragraphs in the editor. Curriculum text files use two consecutive paragraph signs to encode a blank line. Run node syllabus.js after changing course material to rebuild the offline syllabus for all 21 courses.
Short examples live in models/curriculum/basics.json by course slug and lesson title. The two DSA courses share hand traces under dsa. The full example stays available in the expandable lesson section.

### Worked examples

Two worked scenarios accompany each built-in lesson. Choose a lesson in the course reader, expand a question and use Copy code. Each example has its own run instructions and expected result. The workshop design course uses facilitator activities. The scenarios are stored in models/scenarios/<course-slug>.json using lesson titles as keys. When renaming a built-in lesson, update the corresponding keys in both the scenario file and models/curriculum/basics.json. Custom courses do not automatically inherit scenarios.

Run node syllabus.js for the 21-course offline guide. Run python export-scenarios.py to create Scenarios.zip with one folder per example. Run node verify-scenarios.js with JDK 17+, Python 3.10+ and Node 24 to check the standalone console Java, Python and JavaScript outputs. Run only trusted bundled code. This check excludes external frameworks, browsers and databases.

### Appearance

Click the moon to switch to dark mode or the sun to switch to light mode. The initial theme follows the device until you choose one. The browser stores the choice under skillfolio.appearance and shares it between tabs on the same origin. If storage is unavailable the current page still switches modes. The shared header loads public/appearance.js before styles to apply the saved preference before painting.

### Change the administrator password

Sign in as admin and open Dashboard → Quick links → Change password (/manage/password). Enter the current password, choose a different password of 12 to 128 characters and confirm it. Update password keeps the current browser signed in with a fresh session and revokes other sessions for this admin. Seed settings do not change an existing login.

### Website name and homepage photography

Sign in as admin. Open Dashboard → Quick links → Website settings (/manage/website). Change the name or choose replacements for either slideshow image or the workshop image. Give each photo a useful description and select Save changes. Uploaded JPG, PNG and WebP images must be still images up to 5 MB and 25 megapixels each. A centered landscape image works best. The server stores optimized WebP copies in SQLite. Back up the database to retain these customizations. Check Restore original image and save to switch back to the bundled photo. Trainer portraits are managed separately on trainer profiles.

The name is shared across website headers, footers and browser titles. The logo, domain name and standalone syllabus are separate. Allow a 16 MB POST request on /manage/website if using a reverse proxy.

### Forgotten admin password

Before losing access, open Dashboard → Recovery codes and confirm your password. Save the five codes privately. Generating a new set invalidates every previous code. On the admin login page select Forgot password? and enter the admin email, one unused code and a new password twice. Successful recovery ends all existing admin sessions. No email delivery service is required.

If locked out without a saved code, the hosting owner can run the following in a private interactive shell inside the running app container, using the actual admin email. This reads the production DATABASE environment variable. Running this on a separate local database cannot recover a hosted account.

~~~sh
node models/recovery.js your-admin-email@example.org
~~~

The temporary code expires after ten minutes. Never run this command in build logs or share its output. For local recovery run node --env-file=.env models/recovery.js followed by your admin email from the app folder.
## Request notifications and replies

1. Verify the sending address in Brevo and [create a private API key](https://help.brevo.com/hc/en-us/articles/209467485-Create-and-manage-your-API-keys).
2. In the Render web service Environment settings set BREVO_API_KEY to that key and MAIL_FROM to the verified address. Save and deploy. For local use put these values in the untracked .env file and restart.
3. Open Dashboard → Email settings to check configuration. Submit a test inquiry using an address you control, verify the admin inbox, then use Reply by email on that request. Check provider logs for final delivery.

New trainer requests, training inquiries and student requests notify the first active admin at their login address. Replies and student decisions go to the submitted address with the public contact email as Reply-To. Verify the requester's identity before sharing private information. Share login credentials separately.

Without sender settings, requests stay in the dashboard and admins can use their own email app. Earlier requests are not emailed automatically after setup. With delivery enabled, SQLite holds queued messages until accepted by Brevo. Transient failures retry automatically. Review failed sends before selecting Retry failed emails on the dashboard, since a timed-out send may already have been accepted.
