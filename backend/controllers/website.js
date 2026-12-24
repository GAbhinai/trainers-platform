const website = require("../models/website");
const db = require("../../database/db");
const sharp = require("sharp");

// Convert the bounded multipart body to ordinary fields for the shared CSRF check.
async function multipart(req, res, next) {
  if (!req.is("multipart/form-data")) return next();
  try {
    const response = new Response(req.body, {
      headers: { "Content-Type": req.get("Content-Type") },
    });
    req.body = Object.fromEntries(await response.formData());
  } catch {
    return res.status(400).send("Could not read the upload. Please try again.");
  }
  next();
}

function image(req, res) {
  const row = db.one(
    "SELECT image FROM homepage_images WHERE slot=?",
    req.params.slot,
  );
  if (!row) return res.sendStatus(404);
  res.type("image/webp").send(Buffer.from(row.image));
}

async function settings(req, res) {
  const photos = website.photos();
  const render = (error = null) =>
    res.status(error ? 422 : 200).render("website", {
      title: "Website settings",
      photos,
      error,
      saved: !error && req.query.saved === "1",
    });
  if (req.method === "GET") return render();
  const fields = req.body;
  const name = typeof fields.name === "string" ? fields.name.trim() : "";
  if (!name || name.length > 48 || /[\x00-\x1f]/.test(name))
    return render("Enter a website name of 1 to 48 characters.");
  const changes = [];
  for (const [slot, photo] of Object.entries(photos)) {
    if (fields[slot + "Reset"] === "yes") {
      changes.push({ slot, reset: true });
      continue;
    }
    const file = fields[slot];
    const uploaded = file instanceof File && file.size > 0;
    if (file && (!(file instanceof File) || (file.name && !uploaded)))
      return render("Choose a valid image for " + photo.label + ".");
    if (!uploaded && !photo.custom) continue;
    const value = fields[slot + "Alt"];
    const alt =
      typeof value === "string" ? value.trim() : uploaded ? "" : photo.alt;
    if (alt.length > 180)
      return render("Keep image descriptions under 181 characters.");
    if (!uploaded) {
      if (alt !== photo.alt) changes.push({ slot, alt });
      continue;
    }
    if (file.size > 5 * 1024 * 1024)
      return render(photo.label + " must be 5 MB or smaller.");
    try {
      const source = sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 25000000,
      });
      const info = await source.metadata();
      if (!["jpeg", "png", "webp"].includes(info.format) || info.pages > 1)
        throw Error("Unsupported image");
      const image = await source
        .rotate()
        .resize(1800, 1400, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 87 })
        .toBuffer();
      changes.push({ slot, image, alt });
    } catch {
      return render(
        "Choose a still JPG, PNG or WebP image up to 25 megapixels for " +
          photo.label +
          ".",
      );
    }
  }
  if (!website.save(name, changes, req.session)) return res.sendStatus(403);
  res.redirect(303, "/manage/website?saved=1");
}

module.exports = { multipart, image, settings };
