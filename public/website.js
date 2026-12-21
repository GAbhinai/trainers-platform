for (const card of document.querySelectorAll(".site-image")) {
  const file = card.querySelector('[type="file"]');
  const alt = card.querySelector('[type="text"]');
  const reset = card.querySelector('[type="checkbox"]');
  const picture = card.querySelector("img");
  const current = picture.src;
  let version = 0;
  function preview() {
    const request = ++version;
    const restore = Boolean(reset?.checked);
    file.disabled = restore;
    file.setCustomValidity("");
    const selected = file.files[0];
    picture.src = restore ? picture.dataset.original : current;
    alt.readOnly = restore || (!selected && !reset);
    alt.value = restore ? alt.dataset.original : alt.defaultValue;
    if (restore || !selected) return;
    if (
      selected.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(selected.type)
    ) {
      file.setCustomValidity("Choose a JPG, PNG or WebP up to 5 MB.");
      file.reportValidity();
      return;
    }
    alt.value = "";
    const reader = new FileReader();
    reader.onload = () => {
      if (version === request) picture.src = reader.result;
    };
    reader.readAsDataURL(selected);
  }
  file.addEventListener("change", preview);
  reset?.addEventListener("change", preview);
}
