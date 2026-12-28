// The Program tab: programs, their workouts, and the sets, reps and rest of each exercise.
//
// Addresses, all after "program/":
//   list, new                         all programs, a new one
//   show/P, show/P/W                  a program not in use, one workout
//   edit/P, edit/P/W                  editing them. W is "new" for a new workout
//   edit/P/W/e/X                      one exercise in that workout
//   edit/P/W/add, /add/new, /add/c/C, /add/x/E    adding one: search, your own, a category, its numbers
import { CATEGORIES } from "../exercises.mjs";
import { draft, draftAt, dropAllDrafts, dropDraft, findDraft } from "../drafts.mjs";
import { cancel, doing, nameField, NO_NAME, saving } from "../forms.mjs";
import { ordered } from "../moving.mjs";
import { numberRow } from "../picker.mjs";
import { cleaned, copyProgram, copyWorkout, describe, inOrder, newPlan, newProgram, newWorkout, setCount, some } from "../programs.mjs";
import { ask, figure, h, heading, notSaved, switchButton } from "../ui.mjs";
import { category, clearSearch, exercises, newExercise } from "./exercises.mjs";
import { freeRow, openWorkout } from "./workout.mjs";

const HOME = "#program";
const LIST = "#program/list";
const showing = (...ids) => `#program/show/${ids.join("/")}`;
const editing = (...ids) => `#program/edit/${ids.join("/")}`;
// Where Cancel leads: the screen you came from, if it was in Program or a workout about to start, and is not part of what is being edited.
const cameFrom = ({ came = "" }, address, otherwise) => ((came.startsWith(HOME) || came.startsWith("#workout/open/")) && came !== address && !came.startsWith(`${address}/`) ? came : otherwise);
const homeOf = ({ programs }, id) => (programs.active()?.id === id ? HOME : showing(id));

export function programScreen(app, [first, ...rest]) {
  if (!first) return tab(app);
  if (first === "list") return list(app);
  if (first === "new") return naming(app);
  if (first === "show") return rest[1] ? oneWorkout(app, ...rest) : other(app, rest[0]);
  if (first === "edit") return rest[1] ? workoutScreen(app, ...rest) : editProgram(app, rest[0]);
  return HOME;
}

// Shared parts

const row = (name, below, href, icon, { id, before = [] } = {}) => h("a", { class: "list-row", href, ...(id ? { "data-id": id, draggable: "false", "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown" } : {}) },
  ...before, h("span", {}, name, ...(below ? [h("span", { class: "muted" }, below)] : [])), h("span", { class: `icon icon-${icon}` }));

function tiles({ id, workouts }) {
  return h("section", { class: "tiles", "aria-label": "Workouts, in order" }, ...workouts.map((w, i) =>
    h("a", { class: `tile tone-${w.tone}${workouts.length % 2 && i === workouts.length - 1 ? " tile-wide" : ""}`, href: showing(id, w.id) },
      h("strong", {}, w.name), h("small", {}, some(w.exercises.length, "exercise")))));
}

const empty = (title, text) => h("section", { class: "card empty" }, h("h2", {}, title), h("p", { class: "muted" }, text));

// Programs

function saveNew(app, address) {
  const { programs } = app;
  const program = draft(address, () => newProgram());
  const { button, problem } = saving(app, address === HOME ? "New program" : "Save program", "The program", () => (cleaned(program.name) ? "" : NO_NAME), async () => {
    await programs.add({ ...program, name: cleaned(program.name) });
    dropDraft(address); // it is saved now: this form must never write over it
    try {
      await programs.use(program.id);
      return HOME;
    } catch (error) { // go to the program itself, and offer to use it from there
      const use = doing(app, "Your choice", async () => { await programs.use(program.id); return HOME; });
      addEventListener("hashchange", () => notSaved("Your choice", error, use), { once: true });
      return showing(program.id);
    }
  });
  return { button, problem, field: nameField(program, address === HOME ? "Calisthenics strength" : "Handstand focus", () => { problem.textContent = ""; }) };
}

function tab(app) {
  const { programs } = app;
  const program = programs.active();
  if (!program && programs.all().length) return LIST;
  if (!program) {
    const { button, problem, field } = saveNew(app, HOME);
    return [h("h1", {}, "Program"), empty("No program yet", "A program is a set of workouts you go through in order. Give it a name to begin."), field, problem, button];
  }
  return [
    heading("Program", "Change", LIST),
    h("div", { class: "row" }, h("h2", {}, program.name), h("a", { class: "link", href: editing(program.id) }, "Edit")),
    program.workouts.length ? tiles(program) : empty("No workouts yet", "Add the first one, then the rest in the order you do them."),
    h("a", { class: "button button-main", href: editing(program.id, "new") }, "New workout"),
    h("section", { class: "card", "aria-label": "Without a plan" }, freeRow()),
  ];
}

function list({ programs }) {
  const active = programs.active();
  const others = programs.all().filter((p) => p !== active);
  if (!active && !others.length) return HOME;
  const label = active ? "Other programs" : "Pick one to use";
  return [
    active ? heading("Programs", "Back", HOME) : h("h1", {}, "Programs"),
    ...(active ? [h("a", { class: "tile tone-green", href: HOME }, h("strong", {}, active.name), h("small", {}, `In use, ${some(active.workouts.length, "workout")}`))] : []),
    ...(others.length ? [
      h("h2", {}, label),
      h("section", { class: "card", "aria-label": label }, ...others.map((p) => row(p.name, some(p.workouts.length, "workout"), showing(p.id), "chevron-right"))),
    ] : []),
    h("a", { class: "button button-main", href: "#program/new" }, "New program"),
  ];
}

function naming(app) {
  const { button, problem, field } = saveNew(app, "#program/new");
  return [cancel("New program", "#program/new", LIST), field, problem, button];
}

function other(app, id) {
  const { programs } = app;
  const program = programs.get(id);
  if (!program || program === programs.active()) return HOME;
  const use = doing(app, "Your choice", async () => { await programs.use(id); return HOME; });
  return [
    heading(program.name, "Back", LIST),
    h("div", { class: "running-actions" },
      h("button", { type: "button", class: "button button-main", "aria-label": "Use this program", onclick: use }, "Use"),
      h("a", { class: "button", href: editing(id), "aria-label": "Edit this program" }, "Edit")),
    program.workouts.length ? tiles(program) : empty("No workouts yet", "Tap Edit to add the first one."),
  ];
}

function editProgram(app, id) {
  const { programs } = app;
  const address = editing(id);
  const saved = programs.get(id);
  if (!saved && !draftAt(address)) return HOME;
  const work = draft(address, () => ({ program: structuredClone(saved), back: cameFrom(app, address, homeOf(app, id)) }));
  const { program } = work;
  if (saved) { // workouts are saved on their own screen: take the latest, in the order chosen here
    program.workouts = inOrder(structuredClone(saved.workouts), program.workouts.map((w) => w.id));
  }
  const { button, problem } = saving(app, "Save program", "The program", () => (cleaned(program.name) ? "" : NO_NAME), async () => {
    const name = cleaned(program.name);
    if (saved) await programs.arrange(id, name, program.workouts.map((w) => w.id));
    else await programs.add({ ...program, name });
    dropDraft(address);
    return saved ? (work.back === LIST ? LIST : homeOf(app, id)) : LIST;
  });

  function copy() {
    const waiting = findDraft((d) => d.program && d.copyOf === id); // a copy that is not saved yet opens again
    if (waiting) return void (location.hash = waiting);
    const from = cleaned(program.name) || saved.name;
    const twin = copyProgram({ ...program, name: from }, programs.all());
    draft(editing(twin.id), () => ({ program: twin, from, copyOf: id, back: address }));
    location.hash = editing(twin.id);
  }
  const remove = doing(app, saved?.name, async () => {
    await programs.remove(id);
    dropAllDrafts(address);
    return programs.all().length ? LIST : HOME;
  }, "deleted");
  const count = program.workouts.length;
  const goes = count ? `Its ${count === 1 ? "workout goes" : `${count} workouts go`} with it. ` : "";
  const next = programs.active()?.id === id && programs.all().length > 1 ? " You pick another program next." : "";

  return [
    cancel(saved ? "Edit program" : "New program", address, work.back, saved ? dropDraft : dropAllDrafts),
    ...(work.from ? [h("p", { class: "muted" }, `Copied from ${work.from}. Changes here leave the first one alone.`)] : []),
    nameField(program, "Calisthenics strength", () => { problem.textContent = ""; }),
    ...ordered("Workouts, in order", program.workouts, (w) => w.name, (w) => row(w.name, some(w.exercises.length, "exercise"), editing(id, w.id), "chevron-right", { id: w.id }),
      row("New workout", "", editing(id, "new"), "plus")),
    ...(count > 1 ? [h("p", { class: "muted" }, "Hold a workout to move it.")] : []),
    problem, button,
    ...(saved ? [h("div", { class: "running-actions" },
      h("button", { type: "button", class: "button", onclick: copy }, "Copy program"),
      h("button", { type: "button", class: "button button-danger", onclick: () => ask(`Delete ${saved.name}?`, `${goes}Workouts you have done stay in Habit.${next}`, "Delete program", remove) }, "Delete program"))] : []),
  ];
}

// Workouts

const pictured = (app, plan, href) => {
  const exercise = app.exercises.get(plan.exercise);
  const picture = figure(exercise.figure, exercise.category);
  const about = describe(plan, exercise, app.settings.get("work"));
  return row(exercise.name, about, href, "chevron-right", { id: plan.id, before: [picture] });
};

function oneWorkout(app, id, workoutId) {
  const workout = app.programs.get(id)?.workouts.find((w) => w.id === workoutId);
  if (!workout) return HOME;
  return openWorkout(app, app.programs.get(id), workout, showing(id, workoutId), homeOf(app, id));
}

function workoutScreen(app, id, workoutId, part, ...rest) {
  const { programs } = app;
  const saved = programs.get(id); // a copied program is not saved yet: it lives in its draft
  const program = saved ?? draftAt(editing(id))?.program;
  if (!program) return HOME;
  const address = editing(id, workoutId);
  const known = program.workouts.find((w) => w.id === workoutId);
  if (!known && workoutId !== "new" && !draftAt(address)) return homeOf(app, id);
  if (workoutId === "new" && part && !draftAt(address)) return homeOf(app, id); // back to a workout that is already saved
  const work = draft(address, () => ({ workout: known ? structuredClone(known) : newWorkout(program), back: cameFrom(app, address, homeOf(app, id)) }));
  if (part === "add") return adding(app, work.workout, address, rest);
  if (part === "e") return targets(app, work.workout, address, `${address}/e/${rest[0]}`, work.workout.exercises.find((p) => p.id === rest[0]));
  return editWorkout(app, { id, saved, program, known, address, work });
}

function editWorkout(app, { id, saved, program, known, address, work }) {
  const workoutId = work.workout.id;
  const { programs } = app;
  const { workout } = work;
  const missing = () => (!cleaned(workout.name) ? NO_NAME : !workout.exercises.length ? "Add an exercise first." : "");
  const { button, problem } = saving(app, "Save workout", "The workout", missing, async () => {
    const ready = { ...structuredClone(workout), name: cleaned(workout.name) };
    if (saved) await programs.saveWorkout(id, ready);
    else if (known) program.workouts[program.workouts.indexOf(known)] = ready;
    else program.workouts.push(ready);
    dropAllDrafts(address);
    return work.next ?? work.back;
  });

  function copy() {
    const waiting = findDraft((d, at) => d.workout && d.copyOf === workoutId && at.startsWith(`${editing(id)}/`));
    if (waiting) return void (location.hash = waiting);
    const from = cleaned(workout.name) || known.name;
    const twin = copyWorkout({ ...workout, name: from }, program);
    draft(editing(id, twin.id), () => ({ workout: twin, from, copyOf: workoutId, back: address, next: work.next ?? work.back }));
    location.hash = editing(id, twin.id);
  }
  const remove = doing(app, known?.name, async () => {
    if (saved) await programs.removeWorkout(id, workout.id);
    else program.workouts.splice(program.workouts.indexOf(known), 1);
    dropAllDrafts(address);
    return work.back === showing(id, workout.id) ? homeOf(app, id) : work.back;
  }, "deleted");

  return [
    cancel(known ? "Edit workout" : "New workout", address, work.back),
    ...(work.from ? [h("p", { class: "muted" }, `Copied from ${work.from}. Changes here leave the first one alone.`)] : []),
    nameField(workout, "Pull day", () => { problem.textContent = ""; }),
    ...ordered("Exercises", workout.exercises, (plan) => app.exercises.get(plan.exercise).name, (plan) => pictured(app, plan, `${address}/e/${plan.id}`), row("Add exercise", "", `${address}/add`, "plus")),
    ...(workout.exercises.length > 1 ? [h("p", { class: "muted" }, "Hold an exercise to move it.")] : []),
    problem, button,
    ...(known ? [h("div", { class: "running-actions" },
      h("button", { type: "button", class: "button", onclick: copy }, "Copy workout"),
      h("button", { type: "button", class: "button button-danger", onclick: () => ask(`Delete ${known.name}?`, `It is removed from ${program.name}. Times you have done it stay in Habit.`, "Delete workout", remove) }, "Delete workout"))] : []),
  ];
}

// Exercises in a workout

function adding(app, workout, address, [step, id]) {
  const place = { home: `${address}/add`, back: address, pick: (exercise) => `${address}/add/x/${exercise.id}` };
  if (!step) return exercises(app, place);
  if (step === "new") return newExercise(app, place);
  if (step === "c" && Object.hasOwn(CATEGORIES, id)) return category(app, place, id);
  if (step === "x" && app.exercises.has(id)) return targets(app, workout, address, `${address}/add/x/${id}`, undefined, app.exercises.get(id));
  return place.home;
}

// "known" is the exercise as it is in the workout now, or nothing while it is being added.
function targets(app, workout, back, address, known, exercise = known && app.exercises.get(known.exercise)) {
  if (!exercise) return back;
  const plan = draft(address, () => (known ? structuredClone(known) : newPlan(exercise)));
  plan.work ??= 40; // left open since before there was a work time
  const [kind, amount] = exercise.count === "time" ? ["hold", "Time"] : ["count", "Reps"];
  const card = h("section", { class: "card numbers" });

  let middle = []; // only these change, so the button being tapped stays in the page
  function show() {
    for (const el of middle) el.remove();
    middle = plan.different
      ? plan.sets.map((n, i) => numberRow(kind, `Set ${i + 1}, ${amount.toLowerCase()}`, n, (v) => { plan.sets[i] = v; }, { steps: true }))
      : [numberRow(kind, amount, plan.sets[0], (v) => { plan.sets.fill(v); }, { steps: true })];
    sets.after(...middle);
  }
  const sets = numberRow("count", "Sets", plan.sets.length, (n) => { plan.sets = setCount(plan.sets, n); if (plan.different) show(); }, { steps: true });
  const rest = numberRow("time", "Rest", plan.rest, (v) => { plan.rest = v; });
  const work = numberRow("time", "Work time", plan.work, (v) => { plan.work = v; });
  card.append(sets, ...(exercise.count === "time" || !app.settings.get("work") ? [] : [work]), rest);
  show();

  function done() {
    if (known) workout.exercises[workout.exercises.indexOf(known)] = plan;
    else {
      workout.exercises.push(plan);
      clearSearch(); // the next one starts from the categories
    }
    dropDraft(address);
    app.go(back);
  }
  function remove() {
    workout.exercises.splice(workout.exercises.indexOf(known), 1);
    dropDraft(address);
    app.go(back);
  }
  return [
    cancel(exercise.name, address, back),
    card,
    h("section", { class: "card" },
      ...(exercise.added ? [switchButton("BW + weight", plan.added, (on) => { plan.added = on; })] : []),
      switchButton("Different per set", plan.different, (on) => { plan.different = on; if (!on) plan.sets.fill(plan.sets[0]); show(); }),
      switchButton("Each side", plan.sides, (on) => { plan.sides = on; })),
    h("button", { type: "button", class: "button button-main", onclick: done }, known ? "Done" : "Add exercise"),
    ...(known ? [h("button", { type: "button", class: "button button-danger", onclick: () =>
      ask(`Remove ${exercise.name}?`, `Only from ${cleaned(workout.name) || "this workout"}. Its progress stays in Habit.`, "Remove", remove) }, "Remove from workout")] : []),
  ];
}
