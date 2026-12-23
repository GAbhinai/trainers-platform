for (const form of document.querySelectorAll("[data-confirm]")) {
  form.addEventListener("submit", (event) => {
    if (!confirm(form.dataset.confirm)) event.preventDefault();
  });
}
for (const img of document.querySelectorAll(".person img")) {
  function fallback() {
    img.hidden = true;
    img.nextElementSibling.hidden = false;
  }
  img.addEventListener("error", fallback);
  if (img.complete && !img.naturalWidth) fallback();
}
const start = document.querySelector("[name=start]"),
  end = document.querySelector("[name=end]");
if (start && end) {
  start.addEventListener("change", () => (end.min = start.value));
  end.min = start.value;
}
for (const field of document.querySelectorAll("input[type=text],textarea")) {
  field.addEventListener("input", () =>
    field.setCustomValidity(
      field.required && !field.value.trim() ? "Please enter a value." : "",
    ),
  );
}
for (const reveal of document.querySelectorAll(".password-box button")) {
  const field = document.getElementById(reveal.getAttribute("aria-controls"));
  reveal.hidden = false;
  reveal.addEventListener("click", () => {
    field.type = field.type === "password" ? "text" : "password";
    reveal.textContent = field.type === "password" ? "Show" : "Hide";
  });
}
const passwordForm = document.getElementById("admin-password");
if (passwordForm) {
  const { current, password, confirm } = passwordForm.elements;
  passwordForm.addEventListener("input", () => {
    password.setCustomValidity(password.value && password.value === current.value
      ? "Choose a different password." : "");
    confirm.setCustomValidity(confirm.value && confirm.value !== password.value
      ? "The new passwords do not match." : "");
  });
}
const menuToggle = document.querySelector(".menu");
const navigation = document.getElementById("navigation");
function setMenu(open) {
  navigation.classList.toggle("open", open);
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute(
    "aria-label",
    open ? "Close navigation" : "Open navigation",
  );
  menuToggle
    .querySelector("path")
    .setAttribute(
      "d",
      open ? "M5 5l14 14M5 19 19 5" : "M3 6h18M3 12h18M3 18h18",
    );
}
navigation.addEventListener("click", () => setMenu(false));
menuToggle.addEventListener("click", (event) => {
  const open = !navigation.classList.contains("open");
  setMenu(open);
  if (open && event.detail === 0) navigation.querySelector("a").focus();
});
function dismissMenu(e) {
  if (
    navigation.classList.contains("open") &&
    !navigation.contains(e.target) &&
    !menuToggle.contains(e.target)
  )
    setMenu(false);
}
document.addEventListener("click", dismissMenu);
document.addEventListener("focusin", dismissMenu);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && navigation.classList.contains("open")) {
    setMenu(false);
    menuToggle.focus();
  }
});
matchMedia("(max-width:800px)").addEventListener("change", () =>
  setMenu(false),
);
const controls = document.querySelector(".feature-controls");
if (controls) {
  const slides = [...document.querySelectorAll(".feature-slide")];
  let active = 0;
  controls.hidden = false;
  controls.querySelectorAll("button").forEach((button, i) =>
    button.addEventListener("click", () => {
      active = (active + (i ? 1 : -1) + slides.length) % slides.length;
      slides.forEach((slide, index) => (slide.hidden = index !== active));
      controls.classList.toggle("second", active === 1);
      controls.querySelector(".slide-index").textContent = String(
        active + 1,
      ).padStart(2, "0");
    }),
  );
}
const outline = document.querySelector(".lesson-list");
if (outline) {
  const compact = matchMedia("(max-width:760px)");
  const adapt = () => (outline.open = !compact.matches);
  compact.addEventListener("change", adapt);
  adapt();
}
const copyExample = document.getElementById("copy-example");
for (const button of document.querySelectorAll("[data-copy-program]")) {
  const program = document.getElementById(button.dataset.copyProgram);
  const label = button.textContent;
  let timer;
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(program.textContent);
      button.textContent = "Copied";
    } catch {
      window.getSelection()?.selectAllChildren(program);
      button.textContent = "Selected for manual copy";
    }
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = label; }, 2500);
  });
}
if (copyExample && navigator.clipboard?.writeText) {
  copyExample.hidden = false;
  let reset;
  copyExample.addEventListener("click", async () => {
    const example = document.getElementById("example");
    try {
      await navigator.clipboard.writeText(example.textContent);
      copyExample.textContent = "Copied ✓";
    } catch {
      window.getSelection()?.selectAllChildren(example);
      copyExample.textContent = "Selected for manual copy";
    }
    clearTimeout(reset);
    reset = setTimeout(() => {
      copyExample.textContent = "Copy example";
    }, 3000);
  });
}
