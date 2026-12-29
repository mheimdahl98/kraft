// Adding an exercise to a workout: by category, by name, or your own.
// "place" says where these screens live: home (their address), back (the workout) and pick (where a chosen exercise leads)
// or choose (what happens with it).
import { CATEGORIES, kindOf, logsOf, LONGEST_NAME, search } from "../exercises.mjs";
import { bestOf, lastWords } from "../sessions.mjs";
import { chevron, choice, figure, h, heading, markField, notSaved, switchButton } from "../ui.mjs";
import { scrollToTop } from "../upright.mjs";

export const WITH = { all: "All", bodyweight: "Bodyweight", weights: "Weights", machines: "Machines" };

const chosen = (place, exercise) => (place.choose ? place.choose(exercise) : location.replace(place.pick(exercise)));
const row = (place, exercise, pictured) => h(place.choose ? "button" : "a",
  { class: "list-row", ...(place.choose ? { type: "button", onclick: () => place.choose(exercise) } : { href: place.pick(exercise) }) },
  ...(pictured ? [figure(exercise.figure, exercise.category)] : []),
  h("span", {}, exercise.name, h("span", { class: "muted" }, kindOf(exercise))), h("span", { class: "icon icon-plus" }));

const NO_CATEGORY = "Pick a category first.";

// What was typed in Search, and a half-filled new exercise, stay while you look at something else in Kraft.
let typed = "";
export const clearSearch = () => { typed = ""; };
let draft;
const blank = (name = "") => ({ name, category: undefined, with: "bodyweight", count: "reps", added: false, sides: false });

export function exercises({ exercises: list }, place) {
  const HOME = place.home;
  const box = h("input", { class: "field field-text", type: "search", name: "search", autocomplete: "off", placeholder: "Name of exercise", maxlength: "100", value: typed });
  const found = h("div", { class: "results" });

  function show() {
    typed = box.value;
    const name = typed.trim();
    if (!name) return found.replaceChildren(categories(list, HOME), h("a", { class: "button", href: `${HOME}/new` }, "Create your own"));
    const matches = search(list.all(), name);
    found.replaceChildren(...(matches.length
      ? [h("section", { class: "card", "aria-label": "Found" }, ...matches.map((e) => row(place, e, true))),
        h("a", { class: "button", href: `${HOME}/new` }, "Create your own")]
      : [h("section", { class: "card empty" }, h("h2", {}, "No match"), h("p", { class: "muted" }, "Check the spelling, or add it as your own exercise.")),
        h("a", { class: "button button-main", href: `${HOME}/new`, onclick: () => { draft = { ...(draft ?? blank()), name: name.slice(0, LONGEST_NAME).trim() }; } }, `Create “${name}”`)]));
  }

  box.addEventListener("input", show);
  box.addEventListener("keydown", (e) => { if (e.key === "Enter") box.blur(); }); // puts the keyboard away
  show();
  return [heading(place.title ?? "Add exercise", "Cancel", place.back), h("label", { class: "label" }, h("span", { class: "muted" }, "Search"), box), found];
}

function categories(list, HOME) {
  return h("section", { class: "tiles", "aria-label": "Categories" }, ...Object.entries(CATEGORIES).map(([id, name]) => {
    const count = list.in(id).length;
    return h("a", { class: "card category", href: `${HOME}/c/${id}` }, figure(id, id, "figure-large"), h("span", {}, name),
      h("span", { class: "muted" }, `${count} exercise${count === 1 ? "" : "s"}`));
  }));
}

export function category({ exercises: list }, place, id) {
  const card = h("section", { class: "card", "aria-label": `${CATEGORIES[id]} exercises` });
  function show(how) {
    const rows = list.in(id).filter((e) => how === "all" || e.with === how).map((e) => row(place, e));
    card.classList.toggle("empty", !rows.length);
    card.replaceChildren(...(rows.length ? rows : [h("h2", {}, "None here"), h("p", { class: "muted" }, "Pick All, or create your own from the categories.")]));
  }
  show("all");
  return [heading(CATEGORIES[id], "All categories", place.home, figure(id, id)), choice("Show", WITH, "all", show), card];
}

export function newExercise({ exercises: list }, place) {
  const HOME = place.home;
  draft ??= blank();
  const wanted = draft;
  const name = h("input", { class: "field field-text", name: "name", autocomplete: "off", maxlength: LONGEST_NAME, value: wanted.name });
  const logs = h("p", { class: "muted" });
  const problem = h("p", { class: "problem", id: "problem", role: "alert" });
  const added = switchButton("BW + weight", wanted.added, (on) => { wanted.added = on; show(); });

  function show() {
    added.hidden = wanted.with !== "bodyweight";
    logs.textContent = logsOf(wanted);
    problem.textContent = "";
  }

  const picks = h("section", { class: "picks", role: "group", "aria-label": "Category" }, ...Object.entries(CATEGORIES).map(([id, label]) =>
    h("button", { type: "button", class: "pick", "aria-pressed": id === wanted.category, onclick: ({ currentTarget }) => {
      for (const pick of picks.children) pick.setAttribute("aria-pressed", pick === currentTarget);
      wanted.category = id;
      show();
    } }, figure(id, id), h("span", {}, label))));

  function missing() {
    if (!wanted.name) return "Give it a name first.";
    if (wanted.name.length > LONGEST_NAME) return `Make the name shorter, ${LONGEST_NAME} letters at most.`;
    if (list.named(wanted.name)) return `There is already an exercise called ${list.named(wanted.name).name}.`;
    if (!wanted.category) return NO_CATEGORY;
    return "";
  }

  async function save() {
    wanted.name = name.value.trim().replace(/\s+/g, " ");
    problem.textContent = missing();
    markField(name, problem.textContent && problem.textContent !== NO_CATEGORY);
    if (problem.textContent) return scrollToTop(document.body.scrollHeight); // the line pushed the button down
    button.disabled = true; // one tap, one exercise
    try {
      const exercise = await list.add(wanted);
      typed = "";
      draft = undefined;
      if (location.hash === `${HOME}/new`) chosen(place, exercise); // unless you already went somewhere else
    } catch (error) {
      button.disabled = false;
      if (location.hash === `${HOME}/new`) notSaved("The exercise", error, save);
    }
  }

  const button = h("button", { type: "button", class: "button button-main", onclick: save }, "Add exercise");
  name.addEventListener("input", () => {
    wanted.name = name.value;
    problem.textContent = "";
    markField(name, false);
  });
  name.addEventListener("keydown", (e) => { if (e.key === "Enter") name.blur(); });
  show();
  const top = heading("New exercise", "Cancel", HOME);
  top.querySelector(".link").addEventListener("click", () => { draft = undefined; });
  return [
    top,
    h("section", { class: "card" }, h("label", { class: "label" }, h("span", { class: "muted" }, "Name"), name)),
    h("h2", {}, "Category"), picks,
    h("h2", {}, "Done with"), choice("Done with", { bodyweight: "Bodyweight", weights: "Weights", machines: "Machine" }, wanted.with, (how) => { wanted.with = how; show(); }),
    h("h2", {}, "What you count"), choice("What you count", { reps: "Reps", time: "Time" }, wanted.count, (count) => { wanted.count = count; show(); }),
    h("section", { class: "card" }, added, switchButton("Each side", wanted.sides, (on) => { wanted.sides = on; })),
    logs, problem, button,
  ];
}

// The screens to find an exercise in, under "home".
export function finding(app, home, back, [step, id], title, choose) {
  const place = { home, back, title, choose };
  if (!step) return exercises(app, place);
  if (step === "new") return newExercise(app, place);
  if (step === "c" && Object.hasOwn(CATEGORIES, id)) return category(app, place, id);
  return home;
}

// Another exercise instead of this one: first those of its category. "last" gives how it went the last time, "when" when that was.
export function swapList(app, entry, { back, here, about, choose, last, when }) {
  const card = h("section", { class: "card", "aria-label": `${CATEGORIES[entry.category]} exercises` });
  // Those you have done first, the latest on top.
  const all = app.exercises.in(entry.category).filter((e) => e.id !== entry.exercise).map((e) => ({ e, at: when(e.id) ?? 0 })).sort((a, b) => b.at - a.at);
  function show(how) {
    const rows = all.filter(({ e }) => how === "all" || e.with === how).map(({ e }) => {
      const old = last(e.id);
      return h("button", { type: "button", class: "list-row", onclick: () => choose(e) },
        h("span", {}, e.name, h("span", { class: "muted" }, `${kindOf(e)}${old ? `, last time ${lastWords(old, [bestOf(old.sets, old.count === "time")])}` : ""}`)), chevron());
    });
    card.classList.toggle("empty", !rows.length);
    card.replaceChildren(...(rows.length ? rows : [h("h2", {}, "None here"), h("p", { class: "muted" }, "Pick All, or look in other categories.")]));
  }
  show("all");
  return [heading(`Swap ${entry.name}`, "Cancel", back), h("p", { class: "muted" }, about), choice("Show", WITH, "all", show), card,
    h("a", { class: "button", href: `${here}/add` }, "Other categories")];
}

// Resolves once the screen of that address is there.
export const arrive = (app, address) => new Promise((resolve) => {
  if (location.hash === address) resolve();
  else addEventListener("hashchange", () => resolve(), { once: true });
  app.go(address);
});
