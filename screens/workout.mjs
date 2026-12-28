// The Workout tab: picking a workout, going through its exercises, and the summary.
//
// Addresses, all after "workout/":
//   open/P/W, free                    a workout before it starts, a free one
//   now                               the workout under way
//   now/X, now/X/hold                 one of its exercises, a hold counting down. Also used before the workout starts
//   now/X/swap, now/add               swapping and adding, each with the screens to find an exercise under it
//   done/S                            the summary
import { isDue } from "../backup.mjs";
import { CATEGORIES, kindOf } from "../exercises.mjs";
import { draft } from "../drafts.mjs";
import { ordered } from "../moving.mjs";
import { limit, numberRow, openWheels } from "../picker.mjs";
import { clock, describe, longClock, minutes, newProgram, newWorkout, some } from "../programs.mjs";
import { asPlan, bestOf, changeRest, doneWords, heldFor, heldSeconds, holdAt, isDone, isSettled, lastWords, loadKind, loadText, nextSet, restLeft,
  setDifferent, setNumbers, setSetCount, startRest, ticked, tickSet } from "../sessions.mjs";
import { allowSound, beep, keepAwake, whileShown } from "../signals.mjs";
import { ask, chevron, choice, dayText, figure, h, heading, linked, notSaved, pictureOf, ring, switchButton } from "../ui.mjs";
import { category, clearSearch, exercises, newExercise, WITH } from "./exercises.mjs";

const TAB = "#workout";
const NOW = "#workout/now";
const FREE = "#workout/free";
const at = (entry, ...more) => [NOW, entry.id, ...more].join("/");

export function workoutScreen(app, [first, ...rest]) {
  const { sessions } = app;
  if (first === "done") return summary(app, rest[0]);
  if (sessions.live()?.hold) return holding(app);
  if (first === "open") {
    const program = app.programs.get(rest[0]);
    const workout = program?.workouts.find((w) => w.id === rest[1]);
    return workout ? openWorkout(app, program, workout, `${TAB}/open/${rest.join("/")}`, TAB) : TAB;
  }
  if (first === "free") return free(app);
  if (first === "now") return under(app, rest);
  return sessions.live() ? NOW : tab(app);
}

function under(app, [id, ...rest]) {
  const session = app.sessions.current();
  if (!session) return TAB;
  const list = session.home ?? NOW;
  if (!id) return session.home ?? running(app);
  if (id === "add") return finding(app, `${NOW}/add`, list, rest, "Add exercise", async (exercise) => {
    const entry = app.sessions.entryFor(exercise);
    session.exercises.push(entry);
    clearSearch();
    await arrive(app, at(entry));
    keep(app, exercise.name);
  });
  const entry = session.exercises.find((e) => e.id === id);
  if (!entry) return list;
  if (rest[0] === "swap") return swapping(app, entry, list, rest.slice(1));
  if (rest.length) return at(entry);
  return exercise(app, entry, list);
}

// Shared parts

// Saves the workout under way, says so if that fails, and then goes on with "then".
async function saved(app, what, then = () => {}) {
  try {
    await app.sessions.save();
  } catch (error) {
    return notSaved(what, error, () => saved(app, what, then));
  }
  then();
}
const keep = (app, what) => { if (app.sessions.live()) saved(app, what); };

// Resolves once the screen of that address is there.
const arrive = (app, address) => new Promise((resolve) => {
  if (location.hash === address) resolve();
  else addEventListener("hashchange", () => resolve(), { once: true });
  app.go(address);
});

async function start(app) {
  app.sessions.begin(Date.now());
  await arrive(app, NOW);
  saved(app, "The start");
}

async function finish(app) {
  try {
    const id = await app.sessions.finish(Date.now());
    if (location.hash.startsWith(NOW)) app.go(id ? `${TAB}/done/${id}` : TAB);
  } catch (error) {
    notSaved("The workout", error, () => finish(app));
  }
}

// A wrong tap would end the workout, so this asks first while there are sets left.
function finishEarly(app) {
  const { name, exercises: all } = app.sessions.live();
  const left = all.filter((e) => !isSettled(e)).flatMap((e) => e.sets).filter((s) => !s.at).length;
  if (!left) return finish(app);
  const kept = all.some((e) => ticked(e).length) ? "The sets you have done are kept." : "No set is done yet, so nothing is kept.";
  return ask(`Finish ${name} early?`, `${some(left, "set")} left. ${kept}`, "Finish early", () => finish(app), { look: "", no: "Keep going", noLook: "button-main" });
}

// After an exercise is ticked off or skipped: back to the list, or to the summary when it was the last one.
function leave(app) {
  const live = app.sessions.live();
  if (!live || !location.hash.startsWith(NOW)) return; // you are looking at something else in Kraft
  if (live.workout && live.exercises.every(isSettled)) finish(app);
  else app.go(NOW);
}

export const freeRow = () => linked("Free workout", "Pick exercises as you go", FREE);
const dot = (state) => h("span", { class: `dot dot-${state.toLowerCase()}`, role: "img", "aria-label": state });

function entryRow(app, entry) {
  const instead = entry.instead ? `Instead of ${entry.instead}, ` : "";
  const [about, mark] = entry.skipped ? ["Skipped", dot("Skipped")]
    : isDone(entry) ? [`${instead}${doneWords(entry)}${entry.sides ? ", each side" : ""}`, dot("Done")]
      : [instead + (ticked(entry).length ? `${ticked(entry).length} of ${some(entry.sets.length, "set")} done` : describe(asPlan(entry), entry)), entry.instead ? dot("Swapped") : chevron()];
  return h("a", { class: `list-row${entry.skipped ? " list-skipped" : ""}`, href: at(entry), "data-id": entry.id, draggable: "false", "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown" },
    pictureOf(app, entry), h("span", {}, entry.name, h("span", { class: "muted" }, about)), mark);
}

// The tab

function tab(app) {
  const { programs, sessions, exercises: list } = app;
  const program = programs.active();
  if (!program?.workouts.length) {
    const other = !program && programs.all().length;
    return [
      h("h1", {}, "Workout"),
      h("section", { class: "card empty" },
        h("div", { class: "empty-figures" }, ...["back", "arms", "legs"].map((c) => figure(c, c, "figure-large"))),
        h("h2", {}, other ? "No program in use" : "No workouts yet"),
        h("p", { class: "muted" }, other ? "Pick one, and its workouts show up here." : "Create one once, then it is ready every time.")),
      other ? h("a", { class: "button button-main", href: "#program/list" }, "Pick a program")
        : h("a", { class: "button button-main", href: program ? `#program/edit/${program.id}/new` : "#program" }, "New workout"),
      h("section", { class: "card", "aria-label": "Other ways to start" }, freeRow()),
      ...reminder(app),
    ];
  }
  const next = sessions.nextIn(program);
  const size = (w) => `${some(w.exercises.length, "exercise")}, about ${minutes(w, list.get)} min`;
  const open = (w) => `${TAB}/open/${program.id}/${w.id}`;
  return [
    h("h1", {}, "Workout"),
    h("h2", {}, "Next"),
    h("a", { class: `tile tone-${next.tone}`, href: open(next) }, h("strong", {}, next.name), h("small", {}, size(next))),
    h("h2", {}, "Or pick another"),
    h("section", { class: "card", "aria-label": "Other workouts" },
      ...program.workouts.filter((w) => w !== next).map((w) => linked(w.name, sessions.lastDone(w.id) ? `Last done ${dayText(sessions.lastDone(w.id))}` : size(w), open(w))),
      freeRow()),
    ...reminder(app),
  ];
}
function reminder(app) {
  if (!isDue(app, Date.now())) return [];
  const last = app.settings.get("backup");
  return [h("section", { class: "card", "aria-label": "Reminder" }, linked("Time for a backup", last ? `Last saved ${dayText(last)}` : "Not saved yet", "#habit/settings"))];
}

// One workout before it starts. Also shown from Program, with its own address and way back.
export function openWorkout(app, program, workout, address, back) {
  const { sessions } = app;
  const live = sessions.live();
  const last = sessions.lastDone(workout.id);
  const session = live ? undefined : sessions.prepare(program, workout, address);
  const rows = session ? session.exercises.map((e) => entryRow(app, e)) : workout.exercises.map((plan) => {
    const known = app.exercises.get(plan.exercise);
    return h("div", { class: "list-row list-plain" }, figure(known.figure, known.category), h("span", {}, known.name, h("span", { class: "muted" }, describe(plan, known))));
  });
  return [
    heading(workout.name, "Back", back),
    h("p", { class: "muted" }, `${some(workout.exercises.length, "exercise")}, about ${minutes(workout, app.exercises.get)} min.${last ? ` Last done ${dayText(last)}.` : ""}${live ? ` Finish ${live.name} before you start this one.` : ""}`),
    live ? h("a", { class: "button button-main", href: NOW }, `Back to ${live.name}`)
      : h("button", { type: "button", class: "button button-main", onclick: () => start(app) }, "Start workout"),
    h("section", { class: "card", "aria-label": "Exercises" }, ...rows),
    h("a", { class: "button", href: `#program/edit/${program.id}/${workout.id}` }, "Edit workout"),
  ];
}

function free(app) {
  const { sessions } = app;
  if (sessions.live()) return NOW;
  let session = sessions.pending();
  if (!session || session.workout) {
    session = sessions.prepareFree(FREE);
    session.back = app.came?.startsWith("#program") ? "#program" : TAB;
  }
  const top = heading("Free workout", "Cancel", session.back);
  top.querySelector(".link").addEventListener("click", sessions.forget);
  if (session.exercises.length) return [top, ...listOf(app, session), h("p", { class: "muted" }, "The time starts with your first exercise.")];
  return [
    top,
    h("section", { class: "card empty" },
      h("div", { class: "empty-figures" }, ...["chest", "core", "flexibility"].map((c) => figure(c, c, "figure-large"))),
      h("h2", {}, "Nothing planned"),
      h("p", { class: "muted" }, "Pick what you feel like. The time starts with your first exercise.")),
    h("a", { class: "button button-main", href: `${NOW}/add` }, "Add exercise"),
  ];
}

// The workout under way

function listOf(app, session) {
  const stat = (name, value) => h("div", { class: "card stat" }, h("p", { class: "muted" }, name), value);
  const time = h("p", { class: "big", role: "timer" }, "0:00");
  const tiles = h("section", { class: "tiles", "aria-label": "This workout" }, stat("Time", time),
    stat("Done", h("p", { class: "big" }, `${session.exercises.filter(isDone).length} of ${session.exercises.length}`)));
  if (session.start) whileShown(tiles, () => { time.textContent = longClock(Math.max(0, Math.floor((Date.now() - session.start) / 1000))); });
  return [tiles, ...ordered("Exercises", session.exercises, (e) => e.name, (e) => entryRow(app, e),
    h("a", { class: "list-row", href: `${NOW}/add` }, h("span", {}, "Add exercise"), h("span", { class: "icon icon-plus" })), () => keep(app, "The order"))];
}

function running(app) {
  const session = app.sessions.live();
  const rest = h("span", { class: "rest", role: "timer" });
  const top = h("div", { class: "row" }, h("h1", {}, session.name), rest);
  whileShown(top, () => {
    const left = restLeft(session, Date.now());
    rest.textContent = left ? `Rest ${clock(Math.ceil(left))}` : "";
  });
  const over = session.exercises.length > 0 && session.exercises.every(isSettled);
  return [top, ...listOf(app, session),
    ...(session.exercises.length > 1 ? [h("p", { class: "muted" }, "Hold an exercise to move it.")] : []),
    h("button", { type: "button", class: `button${over ? " button-main" : ""}`, onclick: () => finishEarly(app) }, over ? "Finish workout" : "Finish early")];
}

// One exercise

function exercise(app, entry, back) {
  const { sessions } = app;
  const timed = entry.count === "time";
  const load = loadKind(entry);
  const before = sessions.before(entry.exercise, sessions.current().workout, entry.plan);
  const title = heading(entry.name, "Back", back, pictureOf(app, entry));
  const body = h("div", { class: "results" });
  const find = (name) => body.querySelector(`[data-name="${CSS.escape(name)}"]`);
  // The button may have been drawn again meanwhile, and Safari only takes the focus once that is on the screen.
  const spot = (name) => ({ focus: (how) => requestAnimationFrame(() => find(name)?.focus(how)) });
  const button = (name, look, text, onclick, more = {}) => h("button", { type: "button", class: look, "data-name": name, onclick, ...more }, ...[text].flat());

  // Draws everything but the ring again, and leaves the keyboard where it was.
  let ringPart;
  function show() {
    const held = body.contains(document.activeElement) && document.activeElement.dataset.name;
    const working = entry.started || timed;
    if (working) ringPart ??= timer();
    const parts = working ? [ringPart, ...(timed && !isDone(entry) ? [button("start", "button button-main", "Start hold", startHold)] : []), timed ? holdCard() : setsCard()]
      : [beforeCard(), button("start", "button button-main", `Start ${entry.name}`, begin)];
    body.replaceChildren(...parts, ...(isDone(entry) ? [] : [h("div", { class: "running-actions" },
      h("a", { class: "button", href: at(entry, "swap") }, "Swap exercise"), ...(entry.skipped ? [] : [button("skip", "button", "Skip exercise", skip)]))]));
    if (held) find(held)?.focus({ preventScroll: true });
  }
  const changed = (what = "Your change") => { show(); keep(app, what); };

  // Before the workout has started, this starts its time too.
  function wake() {
    sessions.begin(Date.now());
    title.querySelector(".link").href = NOW;
    Object.assign(entry, { started: true, skipped: false });
  }
  function begin() {
    wake();
    changed("The start");
    scrollTo(0, 0);
    spot(`tick ${nextSet(entry)}`).focus({ preventScroll: true });
  }
  function skip() {
    entry.skipped = true;
    if (sessions.live()) saved(app, "Your choice", () => leave(app));
    else app.go(back);
  }

  function tick(i) {
    const set = entry.sets[i];
    const now = Date.now();
    if (set.at) {
      if (now - set.at < 500) return; // a double tap must not take it back
      if (set.goal) set.amount = set.goal;
      delete set.goal;
      set.at = null;
      return changed();
    }
    if (load === "kg" && set.kg === null) return numbers(entry.different ? i : undefined, () => tick(i));
    wake();
    tickSet(entry, i, now);
    startRest(sessions.live(), entry.rest, now);
    show();
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (entry.different) body.querySelector(".set-next")?.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" }); // only if the tabs hide it
    saved(app, `Set ${i + 1}`, () => { if (isDone(entry)) leave(app); });
  }

  function startHold() {
    const set = nextSet(entry);
    if (load === "kg" && entry.sets[set].kg === null) return numbers(undefined, startHold);
    wake();
    Object.assign(sessions.live(), { rest: null, hold: { entry: entry.id, set, start: Date.now() } });
    sessions.save().catch(() => {}); // saved again, and checked, when the set is logged
    app.go(at(entry, "hold"));
  }

  // Weight and reps

  const setName = (i) => (i !== undefined ? `Set ${i + 1}` : nextSet(entry) < 0 ? `Set ${entry.sets.length}` : "All sets");
  const setOf = (i) => entry.sets[i ?? (nextSet(entry) < 0 ? entry.sets.length - 1 : nextSet(entry))];
  function numbers(i, then, label) {
    const set = setOf(i);
    const wheels = [
      ...(load === "none" ? [] : [load === "kg" ? { kind: "kg", label: "Kg", value: set.kg ?? 20 } : { kind: "load", label: "BW", value: { kg: set.kg, band: set.band } }]),
      ...(timed ? [] : [{ kind: "count", label: "Reps", value: set.amount }]),
    ];
    openWheels(spot(`${setName(i)}, ${label ?? wheels[0].label}`), setName(i), wheels, (...values) => {
      const change = {};
      if (load !== "none") Object.assign(change, load === "kg" ? { kg: values.shift() } : values.shift());
      if (!timed) change.amount = values.shift();
      setNumbers(entry, i, change);
      changed();
      then?.();
    });
  }
  function fields(i, look) {
    const set = setOf(i);
    const field = (label, text) => {
      const name = `${setName(i)}, ${label}`;
      return button(name, `field ${look}`, look ? [h("span", { class: "muted" }, label), h("span", { class: "value" }, text)] : text, () => numbers(i, undefined, label),
        { "aria-label": `${name}, ${text === "–" ? "not set" : text}` });
    };
    return [...(load === "none" ? [] : [field(load === "kg" ? "Kg" : "BW", loadText(entry, set))]), ...(timed ? [] : [field("Reps", String(set.amount))])];
  }
  const same = () => h("div", { class: "fields" }, ...fields(undefined, "field-tile"));
  const narrow = load === "none" ? " set-row-one" : "";
  const each = (ticks) => h("div", {},
    h("div", { class: `set-row set-head muted${narrow}${ticks ? "" : " set-row-plain"}`, "aria-hidden": "true" }, ...["Set", ...(load === "none" ? [] : [load === "kg" ? "Kg" : "BW"]), "Reps", ...(ticks ? [""] : [])].map((t) => h("span", {}, t))),
    ...entry.sets.map((set, i) => h("div", { class: `set-row${narrow}${ticks ? "" : " set-row-plain"} set-${ticks ? stateOf(i) : "todo"}` }, h("span", {}, String(i + 1)), ...fields(i, ""),
      ...(ticks ? [button(`tick ${i}`, "check", h("span", { class: "dot" }), () => tick(i), { "aria-label": `Set ${i + 1} done`, "aria-pressed": Boolean(set.at) })] : []))));
  const stateOf = (i) => (entry.sets[i].at ? "done" : i === nextSet(entry) ? "next" : "todo");
  const chips = () => h("div", { class: "set-chips", role: "group", "aria-label": "Sets" }, ...entry.sets.map((set, i) =>
    button(`tick ${i}`, `set-chip set-${stateOf(i)}`, stateOf(i) === "todo" ? String(i + 1) : h("span", { class: "dot" }), () => tick(i), { "aria-label": `Set ${i + 1} done`, "aria-pressed": Boolean(set.at) })));

  // The cards

  const planned = () => `${some(entry.sets.length, "set")}${entry.sides ? ", each side" : ""}, ${entry.rest ? `rest ${clock(entry.rest)}` : "no rest"}`;
  const top = (text) => h("div", { class: "row" }, h("h2", {}, text), button("edit", "link", "Edit", edit));
  function words() {
    const note = sessions.note(entry.exercise);
    const first = load === "kg" ? "Your first time. Tap Kg to set the weight; it is filled in next time." : "Your first time.";
    return [
      h("p", { class: "muted" }, before ? `Last time: ${lastWords(before)}` : first),
      ...(note ? [h("p", { class: "muted" }, `Note: ${note}`)] : []),
    ];
  }
  const skippedLine = () => (entry.skipped ? [h("p", { class: "muted" }, `Skipped. ${timed ? "Start a hold" : entry.started ? "Tick a set" : "Start it"} to do it after all.`)] : []);
  const beforeCard = () => h("section", { class: "card stack" }, top(planned()), ...skippedLine(), entry.different ? each(false) : same(), ...words());
  const holdCard = () => h("section", { class: "card stack" }, top(planned()), ...skippedLine(), ...(load === "none" ? [] : [same()]), chips(), ...words());
  const setsCard = () => h("section", { class: "card stack" },
    top(`Set ${nextSet(entry) < 0 ? entry.sets.length : nextSet(entry) + 1} of ${entry.sets.length}${entry.sides ? ", each side" : ""}`), ...skippedLine(),
    ...(entry.different ? [each(true)] : [same(), chips()]),
    button("add", "button button-quiet", [h("span", { class: "icon icon-plus" }), " Add set"], () => { setSetCount(entry, entry.sets.length + 1); changed(); }),
    different(),
    ...words());

  function different() {
    const el = switchButton("Different per set", entry.different, (on) => { setDifferent(entry, on); changed(); });
    el.dataset.name = "different";
    return el;
  }

  // The ring: this exercise's rest, or the time to hold.
  function timer() {
    const dial = ring();
    const shorter = h("button", { type: "button", class: "button button-round" });
    const longer = h("button", { type: "button", class: "button button-round" });
    const below = h("button", { type: "button", class: "button" });
    const box = h("section", { class: "resting", "aria-label": `${timed ? "Hold and rest" : "Rest"} timer, ${entry.name}` }, h("div", { class: "row" }, shorter, dial.el, longer), below);
    const resting = () => restLeft(sessions.live() ?? {}, Date.now());
    let mode;
    function draw() {
      const left = resting();
      const now = left ? "rest" : timed ? "hold" : "idle";
      if (now !== mode) {
        mode = now;
        dial.el.className = `ring ${{ rest: "ring-rest", hold: "ring-full", idle: "ring-idle" }[now]}`;
        const by = now === "hold" ? 1 : 15;
        for (const [el, sign, word] of [[shorter, "−", "less"], [longer, "+", "more"]]) {
          el.textContent = `${sign}${by} s`;
          el.setAttribute("aria-label", `${now === "hold" ? "Hold" : "Rest"}, ${by} s ${word}`);
        }
        below.textContent = left ? "Skip rest" : "Start rest";
      }
      below.hidden = now === "hold" || (now === "idle" && !entry.rest);
      const set = setOf();
      if (now === "rest") {
        const { length } = sessions.live().rest;
        dial.show({ left: left / length, above: "Rest", time: clock(Math.ceil(left)), below: `of ${clock(length)}` });
      } else if (now === "hold") dial.show({ left: 1, above: "Hold", time: clock(set.amount), below: `Set ${entry.sets.indexOf(set) + 1} of ${entry.sets.length}` });
      else dial.show({ left: 0, above: "Rest", time: entry.rest ? clock(entry.rest) : "None", below: "after this set" });
    }
    const move = (sign) => () => {
      if (mode === "rest") {
        if (resting()) changeRest(sessions.live(), sign * 15, Date.now());
      } else if (mode === "hold") setNumbers(entry, nextSet(entry) < 0 ? entry.sets.length - 1 : nextSet(entry), { amount: limit("hold", setOf().amount + sign) });
      else entry.rest = limit("time", entry.rest + sign * 15);
      draw();
      keep(app, "Your change");
    };
    shorter.addEventListener("click", move(-1));
    longer.addEventListener("click", move(1));
    below.addEventListener("click", () => {
      if (resting()) sessions.live().rest = null;
      else startRest(sessions.live(), entry.rest, Date.now());
      draw();
      if (below.hidden) spot("start").focus({ preventScroll: true });
      keep(app, "Your change");
    });
    whileShown(box, draw);
    return box;
  }

  async function saveNote(words) {
    try {
      await sessions.setNote(entry.exercise, words);
      show();
    } catch (error) {
      notSaved("The note", error, () => saveNote(words));
    }
  }
  function edit() {
    let [count, rest] = [entry.sets.length, entry.rest];
    const close = () => sheet.close();
    const note = h("input", { class: "field field-text", name: "note", autocomplete: "off", maxlength: "100", placeholder: "Elbows still", value: sessions.note(entry.exercise) });
    note.addEventListener("keydown", (e) => { if (e.key === "Enter") note.blur(); });
    const sheet = h("dialog", { class: "sheet", "aria-label": "Edit exercise", tabindex: "-1", onclose: () => { sheet.remove(); spot("edit").focus({ preventScroll: true }); } },
      h("div", { class: "row" }, h("h2", {}, "Edit exercise"), h("button", { type: "button", class: "link", onclick: close }, "Cancel")),
      h("div", {}, numberRow("count", "Sets", count, (n) => { count = n; }, { steps: true, least: Math.max(1, ticked(entry).length) }), numberRow("time", "Rest", rest, (s) => { rest = s; })),
      h("label", { class: "label" }, h("span", { class: "muted" }, "Note"), note),
      h("button", { type: "button", class: "button button-main", onclick: () => {
        const was = isDone(entry);
        close();
        setSetCount(entry, count);
        entry.rest = rest;
        const words = note.value.trim();
        if (words !== sessions.note(entry.exercise)) saveNote(words);
        show();
        if (sessions.live()) saved(app, "Your change", () => { if (!was && isDone(entry)) leave(app); });
      } }, "Done"));
    document.body.append(sheet);
    sheet.showModal();
    sheet.focus();
  }

  show();
  return [title, body];
}

// A hold, full screen

function holding(app) {
  const live = app.sessions.live();
  const { entry, set } = holdAt(live, live.hold.start);
  if (location.hash !== at(entry, "hold")) return at(entry, "hold");
  const dial = ring("ring-large");
  const [where, tip] = [h("p", { class: "muted" }), h("p", { class: "muted" })];
  const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  whileShown(dial.el, () => {
    const now = live.hold && holdAt(live, Date.now());
    if (!now || now.over) return;
    const ready = now.kind === "ready";
    dial.el.classList.toggle("ring-rest", ready);
    dial.show({ left: now.left / now.length, above: !ready ? "Hold" : now.side === 2 ? "Switch sides" : "Get ready", time: clock(Math.ceil(now.left)), below: `of ${clock(now.length)}` });
    write(where, `Set ${set + 1} of ${entry.sets.length}${entry.sides ? `, side ${now.side} of 2` : ""}`);
    write(tip, ready ? "The hold starts by itself." : "Stop early and the seconds you held are logged.");
  });
  const parts = [
    h("div", {}, h("h1", {}, entry.name), where), dial.el, tip,
    h("button", { type: "button", class: "button", onclick: () => stopHold(app) }, "Stop"),
  ];
  parts.running = true;
  return parts;
}

async function stopHold(app) {
  const live = app.sessions.live();
  const now = Date.now();
  const where = live?.hold && holdAt(live, now);
  if (!where) return;
  if (where.over) return logHold(app, where.entry, where.set, where.entry.sets[where.set].amount, where.end);
  const seconds = heldSeconds(where);
  if (seconds) return logHold(app, where.entry, where.set, seconds, now);
  live.hold = null;
  await arrive(app, at(where.entry));
  keep(app, "Your change");
}

async function logHold(app, entry, i, seconds, when) {
  const live = app.sessions.live();
  const set = entry.sets[i];
  heldFor(set, seconds);
  live.hold = null;
  tickSet(entry, i, when);
  startRest(live, entry.rest, when);
  if (location.hash === at(entry, "hold")) await arrive(app, at(entry));
  saved(app, `Set ${i + 1}`, () => { if (isDone(entry)) leave(app); });
}

// Runs all the time, whatever screen is open: beeps, keeps the screen on, and logs a hold when its time is up.
export function watch(app) {
  let last;
  addEventListener("click", () => { if (location.hash.startsWith(TAB) && app.settings.get("sounds")) allowSound(); }, true);
  setInterval(() => {
    const live = app.sessions.live();
    const now = Date.now();
    const hold = live?.hold && holdAt(live, now);
    const left = hold ? (hold.over ? 0 : hold.left) : live?.rest ? restLeft(live, now) : undefined;
    keepAwake("workout", left > 0);
    // What is being counted. When it changes or reaches zero, that count is over.
    const what = hold ? `${live.hold.start} ${hold.over ? "over" : `${hold.kind} ${hold.side}`}` : live?.rest ? "rest" : undefined;
    const seconds = left === undefined ? undefined : Math.ceil(left);
    const sounds = app.settings.get("sounds");
    if (sounds && last && last.time > now - 1500) { // not for something that ended while the phone was locked
      if (last.what && last.what !== "rest" && what !== last.what && hold) beep("go");
      else if (what === "rest" && last.what === "rest" && seconds === 0) beep("go");
      else if (seconds > 0 && seconds <= 3 && (seconds !== last.seconds || what !== last.what)) beep("count");
    }
    last = { what, seconds, time: now };
    if (hold?.over) logHold(app, hold.entry, hold.set, hold.entry.sets[hold.set].amount, hold.end);
    else if (live?.rest && left === 0) live.rest = null;
  }, 200);
}

// Finding an exercise, to add it or to swap to it

function finding(app, home, back, [step, id], title, choose) {
  const place = { home, back, title, choose };
  if (!step) return exercises(app, place);
  if (step === "new") return newExercise(app, place);
  if (step === "c" && Object.hasOwn(CATEGORIES, id)) return category(app, place, id);
  return home;
}

function swapping(app, entry, list, [step, ...rest]) {
  const { sessions } = app;
  const here = at(entry, "swap");
  const choose = async (exercise) => {
    if (exercise.id !== entry.exercise) sessions.swap(entry, exercise);
    clearSearch();
    await arrive(app, list);
    keep(app, "The swap");
  };
  if (step === "add") return finding(app, `${here}/add`, here, rest, `Swap ${entry.name}`, choose);
  if (step) return here;
  const card = h("section", { class: "card", "aria-label": `${CATEGORIES[entry.category]} exercises` });
  // Those you have done first, the latest on top.
  const all = app.exercises.in(entry.category).filter((e) => e.id !== entry.exercise).map((e) => ({ e, when: sessions.lastTime(e.id) ?? 0 })).sort((a, b) => b.when - a.when);
  function show(how) {
    const rows = all.filter(({ e }) => how === "all" || e.with === how).map(({ e }) => {
      const last = sessions.before(e.id);
      return h("button", { type: "button", class: "list-row", onclick: () => choose(e) },
        h("span", {}, e.name, h("span", { class: "muted" }, `${kindOf(e)}${last ? `, last time ${lastWords(last, [bestOf(last.sets, last.count === "time")])}` : ""}`)), chevron());
    });
    card.classList.toggle("empty", !rows.length);
    card.replaceChildren(...(rows.length ? rows : [h("h2", {}, "None here"), h("p", { class: "muted" }, "Pick All, or look in other categories.")]));
  }
  show("all");
  return [
    heading(`Swap ${entry.name}`, "Cancel", at(entry)),
    h("p", { class: "muted" }, sessions.current().workout ? "Only for this workout. Your program stays the same." : "Sets you have done stay as they are."),
    choice("Show", WITH, "all", show), card,
    h("a", { class: "button", href: `${here}/add` }, "Other categories"),
  ];
}

// The summary

function summary(app, id) {
  const session = app.sessions.get(id);
  if (!session?.exercises.length) return TAB;
  const done = session.exercises.filter((e) => !e.skipped);
  const skipped = session.exercises.filter((e) => e.skipped);
  const sets = session.exercises.reduce((n, e) => n + e.sets.length, 0);
  const planned = session.exercises.reduce((n, e) => n + e.planned.here, 0);
  const bests = app.sessions.bests(session);
  const all = session.exercises.length;
  const dial = ring(`ring-large${sets === planned ? " ring-full" : ""}`);
  dial.show({ left: sets / planned, above: "Time", time: longClock(Math.round((session.end - session.start) / 1000)), below: `${sets} of ${some(planned, "set")}` });
  const plain = (entry, name, text, mark, look = "") => h("div", { class: `list-row list-plain${look}` }, pictureOf(app, entry), h("span", {}, name, h("span", { class: "muted" }, text)), mark);
  return [
    h("div", { class: "summary" }, h("h1", {}, session.name), h("p", { class: "muted" }, skipped.length ? `${done.length} of ${some(all, "exercise")} done` : all === 1 ? "1 exercise done" : `All ${all} exercises done`), dial.el),
    ...(bests.length ? [h("h2", {}, "New bests"), h("section", { class: "card", "aria-label": "New bests" },
      ...bests.map(({ entry, words, gain }) => plain(entry, entry.name, words, h("span", { class: "good" }, gain))))] : []),
    ...(skipped.length ? [h("h2", {}, "Skipped"), h("section", { class: "card", "aria-label": "Skipped" }, ...skipped.map((e) =>
      plain(e, e.name, e.sets.length ? `${e.sets.length} of ${some(e.planned.sets, "set")} done` : describe({ ...asPlan(e), sets: e.planned.goals, rest: 0 }, e).replace(", no rest", ""), dot("Skipped"), " list-skipped")))] : []),
    h("a", { class: "button button-main", href: "#habit" }, "Done"),
    ...(session.workout ? [] : [
      h("button", { type: "button", class: "button", onclick: () => toProgram(app, session) }, "Save to Program"),
      h("p", { class: "muted" }, "Liked it? Save it, and it is ready next time.")]),
  ];
}

// A free workout becomes a new workout in the program, with everything filled in, ready to name. Without a program, in a new one.
function toProgram(app, session) {
  const program = app.programs.active();
  const into = program ?? newProgram();
  const workout = { ...newWorkout(into), exercises: session.exercises.filter((e) => e.sets.length).map((e) => (
    { ...asPlan(e), id: crypto.randomUUID(), exercise: e.exercise, sets: e.planned.goals.slice(0, e.planned.here) })) };
  const address = `#program/edit/${into.id}`;
  if (program) draft(`${address}/${workout.id}`, () => ({ workout, back: "#program" }));
  else draft(address, () => ({ program: { ...into, workouts: [{ ...workout, name: session.name }] }, back: "#program" }));
  location.hash = program ? `${address}/${workout.id}` : address;
}
