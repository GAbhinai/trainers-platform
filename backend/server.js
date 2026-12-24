const express = require("express");
const app = express();
const mail = require("./models/mail");
if (process.env.RENDER && process.env.NODE_ENV === "production")
  mail.checkNotifications().catch(() => console.warn("Mail health unavailable"));
if (process.env.NODE_ENV !== "test" && mail.enabled()) {
  setInterval(() => mail.deliver().catch(() => console.error("Mail queue unavailable.")), 2000).unref();
}
app.disable("x-powered-by");
app.set("view engine", "ejs");
app.set("views", __dirname + "/../frontend/views");
const prod = process.env.NODE_ENV === "production";
// Only enable this behind a known proxy chain that replaces client IP headers.
if (process.env.TRUST_PROXY_HOPS) {
  if (!/^[1-9]$/.test(process.env.TRUST_PROXY_HOPS))
    throw Error("TRUST_PROXY_HOPS must be a single digit from 1 to 9");
  app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
}
app.use(
  require("helmet")({
    strictTransportSecurity: prod,
    contentSecurityPolicy: {
      directives: {
        "upgrade-insecure-requests": prod ? [] : null,
        "img-src": ["'self'", "https:", "data:"],
        "style-src": ["'self'"],
      },
    },
  }),
);
app.get("/font.woff2", (req, res) =>
  res.sendFile(
    require("node:path").resolve(__dirname, "../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2"),
  ),
);
app.get("/healthz", (req, res) => {
  res.set("Cache-Control", "no-store");
  const ready = require("../database/db").one(
    "SELECT 1 FROM accounts WHERE role='admin' AND active=1 LIMIT 1",
  );
  res.status(ready ? 200 : 503).json({ ready: Boolean(ready) });
});
app.use(express.static(__dirname + "/../frontend/public", { maxAge: "1h" }));
app.use(
  require("express-rate-limit").rateLimit({
    windowMs: 60000,
    limit:
      process.env.NODE_ENV === "test" && process.env.DATABASE === ":memory:"
        ? 1500
        : 180,
  }),
);
app.use(
  ["/manage/library/new", "/manage/library/:id/edit"],
  express.urlencoded({ extended: false, limit: "3mb" }),
);
app.use(
  ["/manage/new", "/manage/:id/edit"],
  express.urlencoded({ extended: false, limit: "2mb" }),
);
app.use(
  ["/manage/students/import", "/manage/trainers/import"],
  express.urlencoded({ extended: false, limit: "1mb" }),
);
app.post("/manage/website",
  express.raw({ type: "multipart/form-data", limit: "16mb" }),
  require("./controllers/website").multipart,
);
app.post("/contact", (req,res,next) => req.query.type === "trainer"
  ? express.urlencoded({extended:false,limit:"2mb"})(req,res,next) : next());
app.use(express.urlencoded({ extended: false, limit: "40kb" }));
app.use(require("./routes"));
app.use((err, req, res, next) => {
  console.error(err.message);
  res
    .status(err.status || 500)
    .send("Unable to process the request. Please try again.");
});
if (require.main === module)
  app.listen(process.env.PORT || 3100, process.env.HOST || "127.0.0.1", () =>
    console.log("Skillfolio running on port " + (process.env.PORT || 3100)),
  );
module.exports = app;
