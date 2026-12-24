const upload = document.getElementById("upload-list");
if (upload)
  upload.onchange = async () => {
    const file = upload.files[0];
    if (!file) return;
    upload.setCustomValidity("");
    try {
      if (file.size > 150000) throw Error();
      upload.form.elements.rows.value = await file.text();
    } catch {
      upload.setCustomValidity("Choose a readable CSV under 150 KB.");
      upload.reportValidity();
    }
  };
document.getElementById("batch")?.addEventListener("submit", (e) => {
  if (e.submitter?.value === "create") {
    if (e.target.dataset.busy) {
      e.preventDefault();
      return;
    }
    e.target.dataset.busy = "yes";
    e.submitter.textContent = "Creating accounts…";
  }
});
document.getElementById("download-logins")?.addEventListener("click", () => {
  const quote = (value) =>
    '"' +
    (/^[\s]*[=+@-]/.test(value) ? "'" : "") +
    value.replaceAll('"', '""') +
    '"';
  const csv = [...document.querySelectorAll(".bulk-students tr")]
    .map((row) => [...row.cells].map((c) => quote(c.textContent)).join(","))
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = document.getElementById("download-logins").dataset.filename || "student-logins.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
