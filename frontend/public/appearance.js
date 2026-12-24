// Set the theme before the first paint, including for old "system" preferences.
(() => {
  const key = "skillfolio.appearance";
  const device = matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  let preference;
  let toggle;

  function apply() {
    const dark = preference === "dark" || (preference !== "light" && device.matches);
    root.dataset.theme = dark ? "dark" : "light";
    if (!toggle) return;
    const next = dark ? "light" : "dark";
    toggle.title = "Switch to " + next + " mode";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.querySelector("use").setAttribute("href", "#" + next + "-mode");
  }

  function restore() {
    try {
      preference = localStorage.getItem(key);
    } catch {
      // Keep the current page usable when storage is blocked.
    }
    apply();
  }

  restore();
  device.addEventListener("change", apply);
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) restore();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) restore();
  });
  document.addEventListener("DOMContentLoaded", () => {
    toggle = document.getElementById("appearance-toggle");
    if (!toggle) return;
    toggle.addEventListener("click", () => {
      preference = root.dataset.theme === "dark" ? "light" : "dark";
      apply();
      try {
        localStorage.setItem(key, preference);
      } catch {
        // The change still applies to this page.
      }
    });
    apply();
    toggle.closest(".appearance").hidden = false;
  });
})();
