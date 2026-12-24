const form = document.querySelector("form.author");
const panels = [...form.querySelectorAll(".panel")];
const steps = [...form.querySelectorAll("[data-step]")];
const back = document.querySelector("#back-step"),
  next = document.querySelector("#next-step");
const labels = ["Next: Lessons", "Next: Questions"];
const editing = document.getElementById("publish").dataset.editing === "true";
let step = 0,
  dirty = false;
const controls = (row) => [...row.querySelectorAll("input,textarea,select")];
function show(index, scroll = true) {
  step = index;
  panels.forEach((panel, i) => (panel.hidden = i !== step));
  steps.forEach((button, i) =>
    button.setAttribute("aria-current", i === step ? "step" : "false"),
  );
  back.hidden = step === 0;
  next.hidden = step === 2;
  next.querySelector("span").textContent = labels[step] || "";
  document.getElementById("publish").hidden = !editing && step !== 2;
  if (scroll) form.scrollIntoView({ block: "start" });
}
function valid(index) {
  const panel = panels[index];
  const bulk = panel.querySelector(".bulk textarea");
  if (bulk && bulk.value.trim()) {
    show(index);
    bulk.closest("details").open = true;
    bulk.setCustomValidity(
      "Import the pasted text or clear it before continuing.",
    );
    bulk.reportValidity();
    return false;
  }
  for (const field of controls(panel)) {
    if (!field.checkValidity()) {
      if (index !== step) show(index);
      if (field.closest("details")) field.closest("details").open = true;
      field.reportValidity();
      return false;
    }
  }
  return true;
}
steps.forEach((button, i) => button.addEventListener("click", () => show(i)));
next.onclick = () => {
  if (valid(step)) show(step + 1);
};
back.onclick = () => show(step - 1);
form.noValidate = true;
form.addEventListener("submit", (event) => {
  if (!editing && step !== 2) {
    event.preventDefault();
    next.click();
    return;
  }
  if (!panels.every((_, i) => valid(i))) {
    event.preventDefault();
    return;
  }
  dirty = false;
});
window.addEventListener("beforeunload", (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
});
form.addEventListener("input", () => (dirty = true));
function data(row) {
  return Object.fromEntries(controls(row).map((f) => [f.name, f.value]));
}
function updateOptions(row) {
  const select = row.querySelector("select");
  if (!select) return;
  const values = data(row);
  const choices = [];
  for (const [i, letter] of [..."ABCD"].entries()) {
    const value = values["option" + letter].trim();
    const input = row.querySelector("[name=option" + letter + "]");
    input.setCustomValidity(
      value && choices.includes(value.toLowerCase())
        ? "Use a different choice."
        : "",
    );
    choices.push(value.toLowerCase());
    select.options[i + 1].textContent =
      letter + (value ? " — " + value.slice(0, 65) : "");
    select.options[i + 1].disabled = i === 3 && !value;
  }
  if (select.value === "3" && !values.optionD.trim()) select.value = "";
}
for (const group of document.querySelectorAll("[data-group]")) {
  const entries = group.querySelector(".entries");
  const add = group.querySelector(".add-entry");
  const lessons = group.dataset.group === "lessons";
  const max = Number(group.dataset.max);
  const bulk = group.querySelector(".bulk"),
    paste = bulk.querySelector("textarea"),
    error = bulk.querySelector("small");
  function update() {
    const size = entries.childElementCount;
    group.querySelector(".count").textContent = size + " / " + max;
    add.disabled = size >= max;
    for (const row of entries.children) {
      row.querySelector("[data-action=remove]").hidden =
        size <= Number(group.dataset.min);
      row.querySelector("[data-action=up]").disabled =
        !row.previousElementSibling;
      row.querySelector("[data-action=down]").disabled =
        !row.nextElementSibling;
      row.querySelector("[data-action=copy]").disabled = add.disabled;
      updateOptions(row);
    }
  }
  function make(values = {}) {
    const row = group
      .querySelector("template")
      .content.firstElementChild.cloneNode(true);
    for (const field of controls(row)) {
      field.value = values[field.name] ?? "";
      if (field.maxLength > 0 && field.value.length > field.maxLength)
        throw Error(
          "The " +
            field.name +
            " field exceeds " +
            field.maxLength +
            " characters.",
        );
    }
    return row;
  }
  add.onclick = () => {
    const row = make();
    entries.append(row);
    update();
    controls(row)[0].focus();
  };
  entries.addEventListener("input", (event) =>
    updateOptions(event.target.closest(".card")),
  );
  entries.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || button.hidden || button.disabled) return;
    const row = button.closest(".card");
    const action = button.dataset.action;
    if (action === "remove") {
      if (controls(row).some((f) => f.value) && !confirm("Remove this entry?"))
        return;
      row.remove();
    } else if (action === "copy") {
      const copy = make(data(row));
      row.after(copy);
      controls(copy)[0].select();
    } else if (action === "up") row.previousElementSibling.before(row);
    else row.nextElementSibling.after(row);
    dirty = true;
    update();
  });
  paste.oninput = () => {
    paste.setCustomValidity("");
    error.textContent = "";
  };
  bulk.querySelector(".sample").onclick = () => {
    if (paste.value && !confirm("Replace pasted text with an example?")) return;
    paste.value = lessons
      ? "## Create a budget\nList each cost in its own row.\n## Calculate totals\nUse SUM to add the costs."
      : "Which function adds values? | SUM | MIN | MAX | A | SUM adds the selected numbers.\nWhich function returns the largest value? | SUM | MAX | MIN | B | MAX selects the largest number.";
    paste.oninput();
  };
  bulk.querySelector(".import").onclick = () => {
    try {
      const values = parseEntries(paste.value, lessons);
      const blank = [...entries.children].filter((row) =>
        controls(row).every((f) => !f.value.trim()),
      );
      if (entries.childElementCount - blank.length + values.length > max)
        throw Error("Limit reached. Use at most " + max + " entries.");
      const rows = values.map(make);
      blank.forEach((row) => row.remove());
      entries.append(...rows);
      dirty = true;
      update();
      paste.value = "";
      paste.oninput();
      bulk.open = false;
      rows[0].scrollIntoView({ block: "center" });
    } catch (e) {
      error.textContent = e.message;
    }
  };
  update();
}
const dialog = document.getElementById("course-preview");
document.getElementById("preview").onclick = () => {
  const body = dialog.querySelector("section");
  body.replaceChildren();
  function line(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    body.append(node);
  }
  const info = data(panels[0]);
  line("h2", info.title || "Untitled course");
  line("small", [info.category, info.minutes + " min"].join(" · "));
  line("p", info.summary);
  for (const row of panels[1].querySelectorAll(".entries .card")) {
    const l = data(row);
    line("h3", l.topic || "Untitled lesson");
    line("p", l.content);
    if (l.example) line("pre", l.example);
    for (const key of [
      "setup",
      "output",
      "practice",
      "answer",
      "subTitle",
      "subBody",
      "subTask",
      "subAnswer",
    ])
      if (l[key]) line(key === "subTitle" ? "h3" : "p", l[key]);
  }
  const quiz = panels[2].querySelectorAll(".entries .card");
  if (quiz.length) line("h2", "Skill test · Answer key");
  for (const row of quiz) {
    const q = data(row);
    line("h3", q.prompt || "Untitled question");
    for (const [i, letter] of [..."ABCD"].entries()) {
      const value = q["option" + letter];
      if (value)
        line(
          String(i) === q.correct ? "strong" : "div",
          letter + ". " + value + (String(i) === q.correct ? " ✓" : ""),
        );
    }
    if (q.why) line("p", q.why);
  }
  dialog.showModal();
  dialog.scrollTop = 0;
};
const alertText =
  document.querySelector(".studio>p[role=alert]")?.textContent || "";
show(
  /question/i.test(alertText) ? 2 : /lesson/i.test(alertText) ? 1 : 0,
  false,
);
if (editing && !alertText) {
  const query = new URLSearchParams(location.search);
  const target =
    panels[1].querySelectorAll("[name=topic]")[Number(query.get("lesson")) - 1];
  if (target) {
    show(1, false);
    target.focus({ preventScroll: true });
    target.closest(".card").scrollIntoView({ block: "start" });
  } else if (query.has("questions")) show(2, false);
}
