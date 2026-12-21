const picker = document.querySelector("#portrait");
const form = picker.form;
const { upload, removePhoto, photo } = form.elements;
const preview = document.querySelector("#preview");
const removeButton = document.querySelector("#remove-photo");
const help = document.querySelector("#photo-help");
const hint = help.textContent;
let version = 0;
function show(src) {
  preview.hidden = !src;
  removeButton.hidden = !src;
  if (src) preview.src = src;
  else preview.removeAttribute("src");
}
function clear(remove) {
  version++;
  picker.value = "";
  picker.setCustomValidity("");
  upload.value = "";
  removePhoto.value = remove ? "yes" : "";
  help.textContent = hint;
}
removeButton.onclick = () => {
  clear(true);
  photo.value = "";
  show("");
};
photo.oninput = () => {
  clear(false);
  show(
    photo.validity.valid && photo.value.startsWith("https://")
      ? photo.value
      : "",
  );
};
picker.onchange = async () => {
  const file = picker.files[0];
  if (!file) return;
  const current = ++version;
  help.textContent = "Preparing preview…";
  picker.setCustomValidity(help.textContent);
  removeButton.hidden = false;
  let bitmap;
  try {
    if (
      file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    )
      throw Error();
    bitmap = await createImageBitmap(file);
    if (version !== current) return;
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    const size = (canvas.width = canvas.height = Math.min(640, side));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
    upload.value = canvas.toDataURL("image/jpeg", 0.9);
    photo.value = "";
    removePhoto.value = "";
    show(upload.value);
    picker.setCustomValidity("");
    help.textContent = "Photo ready. Save the form to apply it.";
  } catch {
    if (version !== current) return;
    help.textContent = "Choose a valid JPG, PNG or WebP up to 5 MB.";
    picker.setCustomValidity(help.textContent);
    picker.reportValidity();
  } finally {
    bitmap?.close();
  }
};
