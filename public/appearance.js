// Apply the stored preference before the first paint.
(() => {
  const key = "skillfolio.appearance";
  const device = matchMedia("(prefers-color-scheme: dark)");
  let mode = "system";
  function apply(value) {
    mode = ["light", "dark"].includes(value) ? value : "system";
    document.documentElement.dataset.theme =
      mode === "system" ? (device.matches ? "dark" : "light") : mode;
  }
  try {
    apply(localStorage.getItem(key));
  } catch {
    apply("system");
  }
  device.addEventListener("change", () => apply(mode));

  document.addEventListener("DOMContentLoaded", () => {
    const panel = document.querySelector(".appearance");
    if (!panel) return;
    const toggle = panel.querySelector("#appearance-toggle");
    const options = panel.querySelector("#appearance-options");
    const buttons = options.querySelectorAll("[data-mode]");
    function update() {
      for (const button of buttons) {
        const selected = button.dataset.mode === mode;
        button.setAttribute("aria-pressed", String(selected));
        if (selected) {
          const label = "Appearance: " + button.textContent.trim();
          toggle.setAttribute("aria-label", label);
          toggle.title = label;
          toggle
            .querySelector("use")
            .setAttribute("href", "#" + mode + "-mode");
        }
      }
    }
    function close(restoreFocus = false) {
      options.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      if (restoreFocus) toggle.focus();
    }
    toggle.addEventListener("click", () => {
      if (!options.hidden) return close();
      options.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      options.querySelector('[aria-pressed="true"]').focus();
    });
    for (const button of buttons) {
      button.addEventListener("click", () => {
        apply(button.dataset.mode);
        try {
          localStorage.setItem(key, mode);
        } catch {
          /* Private browsing may disable storage. */
        }
        update();
        close(true);
      });
    }
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !options.hidden) close(true);
    });
    for (const event of ["click", "focusin"]) {
      document.addEventListener(event, (e) => {
        if (!options.hidden && !panel.contains(e.target)) close();
      });
    }
    window.addEventListener("storage", (event) => {
      if (event.key === key || event.key === null) {
        apply(event.newValue);
        update();
      }
    });
    update();
    panel.hidden = false;
  });
})();
