// The Timer tab: setting up a timer, running it, its result, and favorites.
//
// Addresses, all after "timer/":
//   for-time, amrap, emom, tabata, mix       setting one up, with /save to keep it as a favorite
//   favorite/F, favorite/F/edit              one favorite, changing it
//   mix/part/X, mix/add, mix/add/T           one part of a Mix, adding one. Also after favorite/F/edit
//   now, done                                running, and the result
import { draft, dropAllDrafts, dropDraft } from "../drafts.mjs";
import { cancel, doing, nameField, NO_NAME, saving } from "../forms.mjs";
import { ordered } from "../moving.mjs";
import { numberRow, openWheels } from "../picker.mjs";
import { cleaned, clock, longClock } from "../programs.mjs";
import { allowSound, beep, keepAwake, whileShown } from "../signals.mjs";
import { addTime, canAdd, stepOf, asPart, asWorkout, describe, goOn, nameOf, pause, problemOf, resultOf, roundDone, startNow, TIMERS, totalOf, undoRound, where, wordsOf } from "../timers.mjs";
import { dialWith, ask, chevron, h, heading, linked, notSaved, ring, settle } from "../ui.mjs";

const TAB = "#timer";
const NOW = "#timer/now";
const DONE = "#timer/done";
const favoriteAt = (id, ...more) => [TAB, "favorite", id, ...more].join("/");

export function timerScreen(app, [first, ...rest]) {
  const run = app.timers.run();
  if (run) { // it comes first, until it is stopped or done
    const over = where(run, Date.now()).over;
    if (first !== (over ? "done" : "now")) return over ? DONE : NOW;
    return over ? finished(app, run) : running(app, run);
  }
  if (!first) return tab(app);
  if (first === "favorite") return favorite(app, rest);
  if (Object.hasOwn(TIMERS, first)) return setup(app, first, rest);
  return TAB;
}

function tab(app) {
  const favorites = app.timers.favorites();
  return [
    h("h1", {}, "Timer"),
    h("section", { class: "tiles", "aria-label": "Timers" }, ...Object.entries(TIMERS).map(([type, { name, about, tone }]) =>
      h("a", { class: `tile tone-${tone}${type === "mix" ? " tile-wide" : ""}`, href: `${TAB}/${type}` }, h("strong", {}, name), h("small", {}, about)))),
    ...(favorites.length ? [h("h2", {}, "Favorites"), h("section", { class: "card", "aria-label": "Favorites" },
      ...favorites.map(({ id, name, plan }) => linked(name, `${nameOf(plan)}, ${describe(plan)}`, favoriteAt(id))))] : []),
  ];
}

// Settings. "least" keeps a stretch of work from being nothing.

const least = 5;
const ROWS = {
  "for-time": [["time", "Time limit", "limit"], ["count", "Rounds", "rounds"], ["time", "Rest between rounds", "rest"]],
  amrap: [["time", "Time", "time", { least }], ["few", "Blocks", "blocks"], ["time", "Rest between blocks", "rest"]],
  emom: [["time", "Every", "every", { least }], ["count", "Rounds", "rounds"]],
  tabata: [["time", "Work", "work", { least }], ["time", "Rest", "rest"], ["count", "Rounds", "rounds"], ["few", "Sets", "sets"], ["time", "Rest between sets", "setRest"]],
};
const steps = true;
function numbers(plan, changed, inMix = false) {
  return h("section", { class: "card numbers", "aria-label": "Settings" }, ...ROWS[plan.type].map(([kind, label, key, more = {}]) =>
    numberRow(kind, label, plan[key], (value) => { plan[key] = value; changed(); }, { ...more, ...(kind === "time" ? {} : { steps }), ...(inMix && key === "limit" ? { least } : {}) })));
}

// For time has no total: its limit is right there.
function total(plan) {
  const value = h("span", { class: "big" });
  const show = () => { value.textContent = longClock(totalOf(plan) ?? 0); };
  show();
  return { parts: plan.type === "for-time" ? [] : [h("section", { class: "card row" }, h("span", {}, "Total time"), value)], show };
}

function settings(app, plan, address, changed = () => {}) {
  const sum = total(plan);
  const all = () => { sum.show(); changed(); };
  return [...(plan.type === "mix" ? mixer(plan, address, all) : [numbers(plan, all)]), ...sum.parts];
}

// The same without buttons, to look at.
const plainRow = (name, text) => h("div", { class: "list-row list-plain" }, h("span", {}, name), h("span", { class: "muted" }, text));
function overview(plan) {
  const once = { rest: plan.type === "amrap" ? plan.blocks : plan.type === "for-time" ? plan.rounds : 2, setRest: plan.sets }; // no rest between one
  const rows = plan.type === "mix" ? [...plan.parts.map((p) => [nameOf(p), describe(p)]), ["Repeat all", String(plan.repeat)]]
    : ROWS[plan.type].filter(([, , key]) => (once[key] ?? 2) > 1).map(([kind, label, key]) => [label, kind !== "time" ? String(plan[key]) : plan[key] ? clock(plan[key]) : "None"]);
  return [h("h2", {}, nameOf(plan)), h("section", { class: "card", "aria-label": "Settings" }, ...rows.map((r) => plainRow(...r)), ...(plan.type === "for-time" ? [] : [plainRow("Total time", longClock(totalOf(plan)))]))];
}

async function begin(app, plan, more, saved = () => {}) {
  const { timers } = app;
  if (app.settings.get("sounds")) allowSound();
  timers.start(plan, more, Date.now());
  const there = new Promise((resolve) => { addEventListener("hashchange", resolve, { once: true }); });
  app.go(NOW);
  const { key } = timers.run();
  async function save() {
    try {
      await timers.saveStart();
      saved();
    } catch (error) {
      await there;
      if (timers.run()?.key === key) notSaved("This timer", error, save);
    }
  }
  save();
}

function setup(app, type, [step, ...rest]) {
  const address = `${TAB}/${type}`;
  const plan = draft(address, () => app.timers.last(type));
  if (step === "save") return problemOf(plan) ? address : newFavorite(app, plan, address);
  if (step) return type === "mix" ? partScreens(app, plan, address, [step, ...rest]) : address;
  const problem = h("p", { class: "problem", id: "problem", role: "alert" });
  const ready = () => { problem.textContent = problemOf(plan); return !problem.textContent; };
  return [
    heading(TIMERS[type].name, "Back", TAB),
    ...settings(app, plan, address, () => { problem.textContent = ""; }), problem,
    h("button", { type: "button", class: "button button-main", onclick: () => { if (ready()) begin(app, plan, { from: address }, () => dropAllDrafts(address)); } }, "Start"),
    h("a", { class: "button", href: `${address}/save`, onclick: (e) => { if (!ready()) e.preventDefault(); } }, "Save as favorite"),
  ];
}

// Mix

function mixer(plan, address, changed) {
  const spoken = { draggable: "false", "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown" };
  const restRow = (part) => {
    const time = h("span", { class: "muted" }, clock(part.time));
    const row = h("button", { type: "button", class: "list-row", "data-id": part.id, "aria-keyshortcuts": spoken["aria-keyshortcuts"], onclick: (e) => {
      if (e.defaultPrevented) return; // it was held to move it
      openWheels(row, "Rest", [{ kind: "time", label: "Rest", value: part.time }], (value) => {
        part.time = value;
        time.textContent = clock(value);
        if (!value) { // no rest is no part
          plan.parts.splice(plan.parts.indexOf(part), 1);
          const near = row.nextElementSibling;
          row.remove();
          near.focus({ preventScroll: true });
        }
        changed();
      });
    } }, h("span", {}, "Rest", time), chevron());
    return row;
  };
  const toRow = (part) => {
    if (part.type === "rest") return restRow(part);
    const row = linked(nameOf(part), describe(part), `${address}/part/${part.id}`);
    for (const [name, value] of Object.entries({ "data-id": part.id, ...spoken })) row.setAttribute(name, value);
    return row;
  };
  const add = h("a", { class: "list-row", href: `${address}/add` }, h("span", {}, "Add a timer or rest"), h("span", { class: "icon icon-plus" }));
  return [
    ...ordered("Timers, in order", plan.parts, nameOf, toRow, add, changed),
    ...(plan.parts.length > 1 ? [h("p", { class: "muted" }, "Hold a part to move it.")] : []),
    h("section", { class: "card numbers", "aria-label": "Repeat" }, numberRow("few", "Repeat all", plan.repeat, (n) => { plan.repeat = n; changed(); }, { steps })),
  ];
}

function partScreens(app, plan, address, [step, id]) {
  const adding = `${address}/add`;
  if (step === "part") {
    const part = plan.parts.find((p) => p.id === id && p.type !== "rest");
    return part ? partScreen(app, plan, part, address, `${address}/part/${id}`, address) : address;
  }
  if (step !== "add") return address;
  if (id && id !== "mix" && Object.hasOwn(TIMERS, id)) return partScreen(app, plan, undefined, address, `${adding}/${id}`, adding, id);
  if (id) return adding;
  const row = (name, about, go) => h(typeof go === "string" ? "a" : "button", { class: "list-row", ...(typeof go === "string" ? { href: go } : { type: "button", onclick: go }) },
    h("span", {}, name, h("span", { class: "muted" }, about)), h("span", { class: "icon icon-plus" }));
  return [
    heading("Add to Mix", "Cancel", address),
    h("section", { class: "card", "aria-label": "Timers and rest" },
      ...Object.entries(TIMERS).filter(([type]) => type !== "mix").map(([type, { name, part }]) => row(name, part, `${adding}/${type}`)),
      row("Rest", "A break between two timers", () => { plan.parts.push(asPart({ type: "rest", time: 60 })); app.go(address); })),
  ];
}

function partScreen(app, plan, known, address, here, back, type) {
  const part = draft(here, () => (known ? structuredClone(known) : asPart(app.timers.last(type))));
  const done = () => {
    if (known) Object.assign(known, part);
    else plan.parts.push(part);
    dropDraft(here);
    app.go(address);
  };
  const remove = () => {
    plan.parts.splice(plan.parts.indexOf(known), 1);
    dropDraft(here);
    app.go(address);
  };
  const sum = total(part);
  const name = nameOf(part);
  return [
    cancel(name, here, back),
    h("p", { class: "muted" }, `Part ${known ? plan.parts.indexOf(known) + 1 : plan.parts.length + 1} of your Mix`),
    numbers(part, sum.show, true), ...sum.parts,
    h("button", { type: "button", class: "button button-main", onclick: done }, "Done"),
    ...(known ? [h("button", { type: "button", class: "button button-danger", onclick: () => ask(`Remove ${name}?`, "The rest of your Mix stays as it is.", "Remove", remove) }, "Remove from Mix")] : []),
  ];
}

// Favorites

function newFavorite(app, plan, from) {
  const address = `${from}/save`;
  const made = draft(address, () => ({ name: "" }));
  const { button, problem } = saving(app, "Save favorite", "The favorite", () => (cleaned(made.name) ? "" : NO_NAME), async () => {
    await app.timers.save({ name: cleaned(made.name), plan });
    dropDraft(address);
    return TAB;
  });
  return [cancel("New favorite", address, from), nameField(made, "Handstand practice", () => { problem.textContent = ""; }), ...overview(plan), problem, button];
}

function favorite(app, [id, what, ...rest]) {
  const saved = app.timers.favorite(id);
  if (!saved) return TAB;
  const { name, plan } = saved;
  if (what === "edit") return editFavorite(app, saved, rest);
  if (what) return favoriteAt(id);
  return [
    heading(name, "Back", TAB),
    h("div", { class: "running-actions" },
      h("button", { type: "button", class: "button button-main", onclick: () => begin(app, plan, { name, from: favoriteAt(id) }) }, "Start"),
      h("a", { class: "button", href: favoriteAt(id, "edit") }, "Edit")),
    ...overview(plan),
  ];
}

function editFavorite(app, saved, rest) {
  const [back, address] = [favoriteAt(saved.id), favoriteAt(saved.id, "edit")];
  const work = draft(address, () => structuredClone(saved));
  const { plan } = work;
  if (rest.length) return plan.type === "mix" ? partScreens(app, plan, address, rest) : address;
  const { button, problem } = saving(app, "Save favorite", "The favorite", () => (cleaned(work.name) ? problemOf(plan) : NO_NAME), async () => {
    await app.timers.save({ ...work, name: cleaned(work.name) });
    dropAllDrafts(address);
    return back;
  });
  const clear = () => { problem.textContent = ""; };
  const remove = doing(app, saved.name, async () => {
    await app.timers.remove(saved.id);
    dropAllDrafts(address);
    return TAB;
  }, "deleted");
  return [
    cancel("Edit favorite", address, back), nameField(work, "Handstand practice", clear),
    h("h2", {}, nameOf(plan)), ...settings(app, plan, address, clear), problem, button,
    h("button", { type: "button", class: "button button-danger", onclick: () => ask(`Delete ${saved.name}?`, "Only the favorite goes. Workouts you have saved stay in Habit.", "Delete favorite", remove) }, "Delete favorite"),
  ];
}

// Running, full screen

function running(app, run) {
  const { timers } = app;
  const dial = ring("ring-large");
  const around = dialWith(dial.el, (sign) => {
    const now = Date.now();
    const place = where(run, now);
    if (!place.over && place.from === stretch) addTime(run, sign * stepOf(place), now); // not the part after it
    timers.keep();
    show();
  });
  const [sub, line] = [h("p", { class: "muted" }), h("p", { class: "muted" })];
  const count = h("span", { class: "big", "aria-live": "polite" }, "0 rounds");
  const button = (text, act, look = "") => h("button", { type: "button", class: `button ${look}`, onclick: () => { act(Date.now()); timers.keep(); show(); } }, text);
  const stop = (to) => h("button", { type: "button", class: "button", onclick: () => { timers.clear(); app.go(to); } }, "Stop");
  const undo = h("button", { type: "button", class: "link", onclick: () => { undoRound(run, Date.now()); timers.keep(); show(); } }, "Undo");
  const rounds = h("div", { class: "round-count" }, count, undo);
  const round = button("Round done", (now) => roundDone(run, now), "button-main");
  const pausing = button("Pause", (now) => pause(run, now));
  const buttons = {
    ready: [stop(run.from), button("Start now", (now) => startNow(run, now))],
    paused: [stop(TAB), button("Continue", (now) => goOn(run, now), "button-main")],
    rounds: [pausing, round],
    going: [pausing],
  };
  const actions = h("div", { class: "running-actions" });
  const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const spoken = h("p", { class: "spoken", "aria-live": "polite" });
  // Everything keeps its place, whatever part is running: what has nothing to say is only out of sight.
  const parts = run.plan.type === "mix" ? run.plan.parts : [run.plan];
  const slot = h("div", { class: "running-slot" }, ...(parts.some((p) => p.type === "amrap") ? [rounds] : []), line);
  slot.classList.toggle("running-one", run.plan.type === "amrap");
  let shown;
  let stretch;

  function show() {
    const now = Date.now();
    if (where(run, now).over) return finish(app);
    const words = wordsOf(run, now);
    const { kind, type } = words.place;
    const paused = run.paused !== null;
    dial.el.classList.toggle("ring-rest", kind !== "work");
    dial.el.classList.toggle("ring-paused", paused);
    dial.show({ left: words.part, done: words.place.limit === Infinity && kind === "work" ? 1 : undefined, above: words.above, time: words.time, below: paused ? "Paused" : words.below });
    around.show(canAdd(words.place) ? stepOf(words.place) : 0, kind === "rest" ? "Rest" : "Time");
    write(sub, words.sub);
    write(line, kind !== "ready" ? words.line : app.settings.get("sounds") ? "Keep the phone unlocked to hear the beeps." : "Timer sounds are off in Settings.");
    line.classList.toggle("unseen", !line.textContent);
    rounds.classList.toggle("unseen", words.rounds === undefined);
    if (stretch !== words.place.from) spoken.textContent = kind === "rest" ? "Rest" : words.above;
    stretch = words.place.from;
    if (words.rounds !== undefined) {
      write(count, `${words.rounds} ${words.rounds === 1 ? "round" : "rounds"}`);
      undo.disabled = !words.rounds;
    }
    write(round, words.last ? "Done" : "Round done");
    const next = kind === "ready" ? "ready" : paused ? "paused" : kind === "work" && ["amrap", "for-time"].includes(type) ? "rounds" : "going";
    if (next === shown) return;
    const had = actions.contains(document.activeElement);
    actions.replaceChildren(...buttons[next]);
    settle(actions);
    if (had) setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) actions.lastElementChild.focus({ preventScroll: true }); }, 750);
    shown = next;
  }
  whileShown(dial.el, show);
  const screen = [h("div", {}, h("h1", {}, run.name ?? nameOf(run.plan)), sub, spoken), around.el, slot, actions];
  screen.running = true;
  return screen;
}

function finish(app) {
  if (location.hash !== NOW) return;
  app.go(DONE);
  settle(document.querySelector(".tabs")); // it takes the place of the buttons
}

// Runs all the time, whatever screen is open: beeps, keeps the screen on, and shows the result when the time is up.
export function watchTimer(app) {
  let last;
  addEventListener("click", () => { if (location.hash.startsWith(TAB) && app.settings.get("sounds")) allowSound(); }, true);
  setInterval(() => {
    const run = app.timers.run();
    const now = Date.now();
    const place = run && where(run, now);
    keepAwake("timer", Boolean(run && !place.over && run.paused === null));
    const what = place && (place.over ? "over" : place.from);
    const seconds = place && !place.over ? Math.ceil(place.left) : undefined;
    // Not for something that ended while the phone was locked.
    if (run && app.settings.get("sounds") && last?.key === run.key && last.time > now - 1500) {
      if (what !== last.what) beep(place.over ? "end" : place.kind === "rest" ? "rest" : "go");
      else if (seconds <= 3 && seconds !== last.seconds) beep("count");
    }
    last = run && { key: run.key, what, seconds, time: now };
    if (place?.over) finish(app);
  }, 200);
}

function finished(app, run) {
  const { time, short, about, lines } = resultOf(run);
  const dial = ring("ring-large ring-full");
  dial.show({ left: 1, done: 1, above: "Time", time, below: short });
  const kept = () => Boolean(app.sessions.get(run.key));
  const keep = h("button", { type: "button", class: "button", onclick: save });
  const spoken = h("p", { class: "spoken", "aria-live": "polite" });
  const show = () => { keep.textContent = kept() ? "Saved to Habit" : "Save to Habit"; keep.setAttribute("aria-disabled", kept()); };
  let busy = false;
  async function save() {
    if (busy || kept()) return;
    busy = true;
    try {
      await app.sessions.recordTimer(asWorkout(run));
      spoken.textContent = "Saved to Habit";
    } catch (error) {
      notSaved("The result", error, save);
    }
    busy = false;
    show();
  }
  show();
  return [
    h("div", { class: "summary" }, h("h1", {}, run.name ?? nameOf(run.plan)), h("p", { class: "muted" }, about), dial.el),
    ...(lines.length ? [h("section", { class: "card", "aria-label": "Result" }, ...lines.map((l) => plainRow(...l)))] : []),
    h("button", { type: "button", class: "button button-main", onclick: () => { app.timers.clear(); app.go(TAB); } }, "Done"), keep, spoken,
  ];
}
