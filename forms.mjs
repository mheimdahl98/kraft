// Parts of a screen where you fill something in: the name, Save, Delete and Cancel.
import { dropAllDrafts } from "./drafts.mjs";
import { LONGEST_NAME } from "./programs.mjs";
import { h, heading, markField, notSaved } from "./ui.mjs";

export const NO_NAME = "Give it a name first.";

export function nameField(target, placeholder, changed = () => {}) {
  const box = h("input", { class: "field field-text", name: "name", autocomplete: "off", maxlength: LONGEST_NAME, placeholder, value: target.name });
  box.addEventListener("input", () => { target.name = box.value; markField(box, false); changed(); });
  box.addEventListener("keydown", (e) => { if (e.key === "Enter") box.blur(); }); // puts the keyboard away
  return h("section", { class: "card" }, h("label", { class: "label" }, h("span", { class: "muted" }, "Name"), box));
}

// Saves once per tap. "missing" says what still has to be filled in, "work" saves and returns where to go next.
export function saving(app, text, what, missing, work) {
  const here = location.hash;
  const problem = h("p", { class: "problem", id: "problem", role: "alert" });
  const button = h("button", { type: "button", class: "button button-main", onclick: save }, text);
  async function save() {
    problem.textContent = missing();
    markField(document.querySelector("#screen input[name=name]"), problem.textContent === NO_NAME);
    if (problem.textContent) return problem.scrollIntoView({ block: "center" });
    button.disabled = true;
    try {
      const next = await work();
      if (location.hash === here) app.go(next); // unless you already went somewhere else
    } catch (error) {
      button.disabled = false;
      if (location.hash === here) notSaved(what, error, save);
    }
  }
  return { button, problem };
}

// The same for a button that only does one thing: use or delete.
export function doing(app, what, work, done) {
  let busy = false;
  return async function run() {
    if (busy) return;
    busy = true;
    const here = location.hash;
    try {
      const next = await work();
      if (location.hash === here) app.go(next);
    } catch (error) {
      if (location.hash === here) notSaved(what, error, run, done);
    }
    busy = false;
  };
}

// The screen's name with Cancel, which throws away what was not saved.
export const cancel = (title, address, to, drop = dropAllDrafts) => {
  const top = heading(title, "Cancel", to);
  top.querySelector(".link").addEventListener("click", () => drop(address));
  return top;
};
