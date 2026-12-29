// The Workout tab: picking a workout, going through its exercises, and the summary.
//
// Addresses, all after "workout/":
//   open/P/W, free                    a workout before it starts, a free one
//   now                               the workout under way
//   now/X, now/X/run                  one of its exercises, and that one running by itself. Also used before the workout starts
//   now/X/swap, now/add               swapping and adding, each with the screens to find an exercise under it
//   done/S                            the summary
import { isDue } from "../backup.mjs";
import { CATEGORIES, kindOf } from "../exercises.mjs";
import { draft } from "../drafts.mjs";
import { ordered } from "../moving.mjs";
import { limit, numberRow, openWheels } from "../picker.mjs";
import { clock, describe, longClock, minutes, newProgram, newWorkout, some } from "../programs.mjs";
import { asPlan, addToRun, bestOf, canAdd, changeRest, correctSet, doneWords, endRest, endWork, fitRun, setTimes, isDone, isSettled, lastWords, loadKind, loadText, loadWords, moveRun, nextSet, pauseRun, pauseWorkout, restLeft, resumeRun, resumeWorkout,
  runAt, setDifferent, setNumbers, setSetCount, startRest, startNext, startRun, stopRun, ticked, tickSet, trainedFor, workOf } from "../sessions.mjs";
import { allowSound, beep, keepAwake, whileShown } from "../signals.mjs";
import { ask, chevron, choice, dayText, dialWith, figure, h, heading, linked, notSaved, pictureOf, ring, settle, sheetOf, switchButton } from "../ui.mjs";
import { arrive, clearSearch, finding, swapList } from "./exercises.mjs";

const TAB = "#workout";
const NOW = "#workout/now";
const FREE = "#workout/free";
const at = (entry, ...more) => [NOW, entry.id, ...more].join("/");

export function workoutScreen(app, [first, ...rest]) {
  const { sessions } = app;
  if (first === "done") return summary(app, rest[0]);
  // An exercise that runs fills the screen, until you swipe it up.
  const run = sessions.live()?.run;
  if (run && (!app.came || first !== "now" || rest[1] === "run")) {
    const { entry } = runAt(sessions.live(), Date.now());
    return location.hash === at(entry, "run") ? exercise(app, entry, NOW, true) : at(entry, "run");
  }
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
      : [instead + (ticked(entry).length ? `${ticked(entry).length} of ${some(entry.sets.length, "set")} done` : describe(asPlan(entry), entry, app.settings.get("work"))), entry.instead ? dot("Swapped") : chevron()];
  const below = h("span", { class: "muted" }, about);
  if (app.sessions.live()?.run?.entry === entry.id) whileShown(below, () => { below.textContent = `${ticked(entry).length} of ${some(entry.sets.length, "set")} done`; });
  return h("a", { class: `list-row${entry.skipped ? " list-skipped" : ""}`, href: at(entry), "data-id": entry.id, draggable: "false", "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown" },
    pictureOf(app, entry), h("span", {}, entry.name, below), mark);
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
  const size = (w) => `${some(w.exercises.length, "exercise")}, about ${minutes(w, list.get, app.settings.get("work"))} min`;
  const open = (w) => `${TAB}/open/${program.id}/${w.id}`;
  const others = program.workouts.filter((w) => w !== next);
  const name = h("strong", {}, next.name);
  const tile = h("a", { class: `tile tile-next tone-${next.tone}`, href: open(next) }, h("small", {}, "Next workout"), name, h("small", {}, size(next)), ...picture(app, next));
  // A name of more than one line, or one that reaches the icon, stays below it.
  new ResizeObserver(() => {
    const text = document.createRange();
    text.selectNodeContents(name);
    const icon = tile.querySelector(".figure");
    const wraps = name.offsetHeight > parseFloat(getComputedStyle(name).fontSize) * 1.6;
    tile.classList.toggle("tile-long", wraps || Boolean(icon) && text.getBoundingClientRect().right > icon.getBoundingClientRect().left);
  }).observe(name);
  return [
    h("h1", {}, "Workout"),
    tile,
    ...(others.length ? [h("h2", {}, "Other workouts"), h("section", { class: "workout-list", "aria-label": "Other workouts" }, ...others.map((w) =>
      h("a", { class: `workout-card tone-${w.tone}`, href: open(w) }, ...picture(app, w),
        h("span", {}, h("strong", {}, w.name), h("span", { class: "muted" }, sessions.lastDone(w.id) ? `Last done ${dayText(sessions.lastDone(w.id))}` : size(w))), chevron())))] : []),
    quietFree(),
    ...reminder(app),
  ];
}
// The body part most of its exercises are for, and the first of them when there are as many for another.
function picture(app, { exercises: plans }) {
  const all = plans.map((p) => app.exercises.get(p.exercise)?.category).filter(Boolean);
  const count = (id) => all.filter((c) => c === id).length;
  const most = all.toSorted((a, b) => count(b) - count(a))[0];
  return most ? [figure(most, most)] : [];
}
function quietFree() {
  const row = freeRow();
  row.classList.add("quiet-row");
  return row;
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
    return h("div", { class: "list-row list-plain" }, figure(known.figure, known.category), h("span", {}, known.name, h("span", { class: "muted" }, describe(plan, known, app.settings.get("work")))));
  });
  return [
    heading(workout.name, "Back", back),
    h("p", { class: "muted" }, `${some(workout.exercises.length, "exercise")}, about ${minutes(workout, app.exercises.get, app.settings.get("work"))} min.${last ? ` Last done ${dayText(last)}.` : ""}${live ? ` Finish ${live.name} before you start this one.` : ""}`),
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
  const label = h("span", {}, "Time");
  const time = h("p", { class: "big", role: "timer" }, "0:00");
  const tiles = h("section", { class: "tiles", "aria-label": "This workout" }, stat(label, time),
    stat("Done", h("p", { class: "big" }, `${session.exercises.filter(isDone).length} of ${session.exercises.length}`)));
  if (session.start) whileShown(tiles, () => {
    label.textContent = session.paused ? "Paused" : "Time";
    time.textContent = longClock(Math.floor(trainedFor(session, Date.now()) / 1000));
  });
  return [tiles, ...ordered("Exercises", session.exercises, (e) => e.name, (e) => entryRow(app, e),
    h("a", { class: "list-row", href: `${NOW}/add` }, h("span", {}, "Add exercise"), h("span", { class: "icon icon-plus" })), () => keep(app, "The order"))];
}

function running(app) {
  const session = app.sessions.live();
  const rest = h("span", { class: "rest", role: "timer" });
  const top = h("div", { class: "row" }, h("h1", {}, session.name), rest);
  whileShown(top, () => {
    if (session.run) {
      const now = runAt(session, Date.now());
      const { above, time } = face(now);
      rest.textContent = now.wait ? "Waiting for Start" : `${now.paused ? "Paused" : above} ${time}`;
      return;
    }
    const left = restLeft(session, Date.now());
    rest.textContent = left ? `Rest ${clock(Math.ceil(left))}` : "";
  });
  const over = session.exercises.length > 0 && session.exercises.every(isSettled);
  // One button, as in an exercise. Only a pause makes it two.
  const low = h("div", { class: "running-actions run-controls" });
  const make = (text, onclick, look = "") => h("button", { type: "button", class: `button ${look}`, onclick }, text);
  const turnTo = (change) => () => {
    change(session, Date.now());
    controls();
    low.lastElementChild.focus({ preventScroll: true });
    settle(low);
    keep(app, "Your change");
  };
  function controls() {
    low.replaceChildren(...(over ? [make("Finish workout", () => finishEarly(app), "button-main")]
      : session.paused ? [make("Finish early", () => finishEarly(app)), make("Continue", turnTo(resumeWorkout), "button-main")]
        : [make("Pause", turnTo(pauseWorkout))]));
  }
  controls();
  return [top, ...listOf(app, session),
    ...(session.exercises.length > 1 ? [h("p", { class: "muted" }, "Hold an exercise to move it.")] : []),
    low];
}

// One exercise

const STEP = { hold: 1, work: 5, rest: 15, open: 15, "run work": 5, "run rest": 15 }; // seconds, on the buttons beside the ring

// While it runs by itself this is one screen in two sizes: the exercise with a small ring, and a full screen it grows into under your
// finger. Only one of them is in the page, except while it moves.
function exercise(app, entry, back, grown = false) {
  const { sessions } = app;
  const isRunning = () => sessions.live()?.run?.entry === entry.id;
  const timed = entry.count === "time";
  const isOpen = () => sessions.isOpen(entry);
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
  let drawRing;
  let tapped = 0; // when the ring was
  const low = h("div", { class: "running-actions run-controls" });
  function show() {
    const held = body.contains(document.activeElement) && document.activeElement.dataset.name;
    ringPart ??= timer();
    const parts = [ringPart, ...(isDone(entry) ? [] : [low]), timed ? holdCard() : setsCard()];
    if (!isRunning()) low.replaceChildren(startButton());
    body.replaceChildren(...parts, ...(isDone(entry) ? [] : [h("div", { class: "running-actions" },
      h("a", { class: "button", href: at(entry, "swap") }, "Swap exercise"), ...(entry.skipped ? [] : [button("skip", "button", "Skip exercise", skip)]))]));
    if (held) find(held)?.focus({ preventScroll: true });
    if (body.isConnected) markSwipes();
  }
  const startButton = () => button("start", "button button-main", timed ? "Start hold" : "Start", startSets);
  function refresh() {
    if (sessions.live()) fitRun(sessions.live(), Date.now());
    shown = undefined;
    if (isRunning()) draw();
    else show();
  }
  const changed = (what = "Your change") => { refresh(); keep(app, what); };

  // Before the workout has started, this starts its time too. A paused one goes on.
  function wake() {
    sessions.begin(Date.now());
    resumeWorkout(sessions.live(), Date.now());
    alone();
    title.querySelector(".link").href = NOW;
    Object.assign(entry, { started: true, skipped: false });
  }
  // Only one exercise runs at a time. Sets that are done in the other one stay.
  function alone() {
    const live = sessions.live();
    if (live.run && !isRunning()) stopRun(live, Date.now());
  }
  function skip() {
    if (isRunning()) stopRun(sessions.live(), Date.now());
    entry.skipped = true;
    if (sessions.live()) sessions.live().rest = null;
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
    fitRun(sessions.live(), now, i);
    if (!isRunning()) startRest(sessions.live(), nextSet(entry) < 0 ? 0 : entry.rest, now); // no rest after the last set
    refresh();
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (entry.different) body.querySelector(".set-next")?.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" }); // only if the tabs hide it
    saved(app, `Set ${i + 1}`, () => { if (isDone(entry)) leave(app); });
  }

  function startSets() {
    const set = nextSet(entry);
    if (load === "kg" && entry.sets[set].kg === null) return numbers(entry.different ? set : undefined, startSets);
    wake();
    startRun(sessions.live(), entry, Date.now(), isOpen());
    sessions.save().catch(() => {}); // saved again, and checked, when a set is logged
    startTop = low.getBoundingClientRect().top;
    shown = undefined;
    draw();
    settle(low, high);
    fromStart();
    glide(1);
  }

  // Weight and reps

  const setName = (i) => (i !== undefined ? `Set ${i + 1}` : nextSet(entry) < 0 ? `Set ${entry.sets.length}` : "All sets");
  const setOf = (i) => entry.sets[i ?? (nextSet(entry) < 0 ? entry.sets.length - 1 : nextSet(entry))];
  function numbers(i, then, label) {
    const set = setOf(i);
    const wheels = wheelsOf(entry, set);
    openWheels(spot(`${setName(i)}, ${label ?? wheels[0].label}`), setName(i), wheels, (...values) => {
      setNumbers(entry, i, changeOf(entry, values));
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
  const each = () => h("div", {},
    h("div", { class: `set-row set-head muted${narrow}`, "aria-hidden": "true" }, ...["Set", ...(load === "none" ? [] : [load === "kg" ? "Kg" : "BW"]), "Reps", ""].map((t) => h("span", {}, t))),
    ...entry.sets.map((set, i) => h("div", { class: `set-row${narrow} set-${stateOf(i)}` }, h("span", {}, String(i + 1)), ...fields(i, ""),
      button(`tick ${i}`, "check", h("span", { class: "dot" }), () => tick(i), { "aria-label": `Set ${i + 1} done`, "aria-pressed": Boolean(set.at) }))));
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
  const skippedLine = () => (entry.skipped ? [h("p", { class: "muted" }, `Skipped. ${timed ? "Start a hold" : "Tap Start"} to do it after all.`)] : []);
  const holdCard = () => h("section", { class: "card stack" }, top(planned()), ...skippedLine(), ...(load === "none" ? [] : [same()]), chips(), ...words());
  const setsCard = () => h("section", { class: "card stack" },
    top(`Set ${nextSet(entry) < 0 ? entry.sets.length : nextSet(entry) + 1} of ${entry.sets.length}${entry.sides ? ", each side" : ""}`), ...skippedLine(),
    ...(entry.different ? [each()] : [same(), chips()]),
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
    const box = h("section", { class: "resting", "aria-label": `${timed ? "Hold and rest" : isOpen() ? "Rest" : "Work and rest"} timer, ${entry.name}` }, h("div", { class: "row" }, shorter, dial.el, longer));
    const resting = () => restLeft(sessions.live() ?? {}, Date.now());
    const tip = h("p", { class: "muted swipe-tip" }, "Swipe down for full screen");
    box.append(tip);
    const tap = touchRing(dial.el, 1);
    let mode;
    function draw() {
      const left = resting();
      const running = isRunning() && runAt(sessions.live(), Date.now());
      const now = running ? (canAdd(running) ? `run ${running.kind}` : "run") : left ? "rest" : timed ? "hold" : isOpen() ? "open" : "work";
      if (now !== mode) {
        mode = now;
        dial.el.className = `ring ${{ rest: "ring-rest", hold: "ring-full ring-rest", work: "ring-full ring-rest", open: "ring-full ring-rest" }[now] ?? ""}`;
        tip.hidden = !running;
        tap.hidden = !running;
        const by = STEP[now] ?? 0;
        for (const [el, sign, word] of [[shorter, "−", "less"], [longer, "+", "more"]]) {
          el.textContent = `${sign}${by} s`;
          el.setAttribute("aria-label", `${{ hold: "Hold", work: "Work", "run work": timed ? "Hold" : "Work" }[now] ?? "Rest"}, ${by} s ${word}`);
        }
      }
      const over = !running && now !== "rest" && isDone(entry); // nothing left to set a time for
      for (const el of [shorter, longer]) el.classList.toggle("unseen", now === "run" || over);
      const set = setOf();
      if (running) turn(dial, running);
      else if (now === "rest") {
        const { length } = sessions.live().rest;
        dial.show({ left: left / length, above: "Rest", time: clock(Math.ceil(left)), below: `of ${clock(length)}` });
      } else if (now === "hold") dial.show({ left: 1, above: "Hold", time: clock(set.amount), below: over ? "All sets done" : `Set ${entry.sets.indexOf(set) + 1} of ${entry.sets.length}` });
      else if (now === "work") dial.show({ left: 1, above: "Work", time: clock(entry.work), below: over ? "All sets done" : `${some(entry.sets.length, "set")}, ${entry.rest ? `rest ${clock(entry.rest)}` : "no rest"}` });
      else dial.show({ left: 1, above: "Rest", time: entry.rest ? clock(entry.rest) : "None", below: over ? "All sets done" : "after each set" });
    }
    const move = (sign) => () => {
      if (mode.startsWith("run")) return addTime(sign);
      if (mode === "rest") {
        if (resting()) changeRest(sessions.live(), sign * 15, Date.now());
      } else if (mode === "hold") setNumbers(entry, nextSet(entry) < 0 ? entry.sets.length - 1 : nextSet(entry), { amount: limit("hold", setOf().amount + sign) });
      else if (mode === "work") entry.work = Math.max(STEP.work, limit("time", entry.work + sign * STEP.work));
      else entry.rest = limit("time", entry.rest + sign * 15);
      draw();
      keep(app, "Your change");
    };
    shorter.addEventListener("click", move(-1));
    longer.addEventListener("click", move(1));
    drawRing = draw;
    draw();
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
    let [count, rest, work] = [entry.sets.length, entry.rest, entry.work];
    const close = () => sheet.close();
    const note = h("input", { class: "field field-text", name: "note", autocomplete: "off", maxlength: "100", placeholder: "Elbows still", value: sessions.note(entry.exercise) });
    note.addEventListener("keydown", (e) => { if (e.key === "Enter") note.blur(); });
    const sheet = sheetOf({ "aria-label": "Edit exercise", onclose: () => { sheet.remove(); spot("edit").focus({ preventScroll: true }); } },
      h("div", { class: "row" }, h("h2", {}, "Edit exercise"), h("button", { type: "button", class: "link", onclick: close }, "Cancel")),
      h("div", {}, numberRow("count", "Sets", count, (n) => { count = n; }, { steps: true, least: Math.max(1, ticked(entry).length) }),
        ...(timed || !app.settings.get("work") ? [] : [numberRow("time", "Work time", work, (s) => { work = s; })]), numberRow("time", "Rest", rest, (s) => { rest = s; })),
      h("label", { class: "label" }, h("span", { class: "muted" }, "Note"), note),
      h("button", { type: "button", class: "button button-main", onclick: () => {
        const was = isDone(entry);
        close();
        setSetCount(entry, count);
        setTimes(sessions.live(), entry, { rest, work }, Date.now(), sessions.isOpen({ ...entry, work }));
        ringPart = undefined;
        const words = note.value.trim();
        if (words !== sessions.note(entry.exercise)) saveNote(words);
        refresh();
        if (sessions.live()) saved(app, "Your change", () => { if (!was && isDone(entry)) leave(app); });
      } }, "Done"));
    document.body.append(sheet);
    sheet.showModal();
    sheet.focus();
  }

  // The full screen

  let shown; // which part of the run is on the screen
  const spoken = h("p", { class: "spoken", "aria-live": "polite" }); // always in the page, in both sizes
  const large = ring("ring-large");
  const where = h("p", { class: "muted" });
  const middle = h("div", { class: "run-middle" });
  const high = h("div", { class: "running-actions run-controls" });
  const stopLink = h("button", { type: "button", class: "link", onclick: stop }, "Stop");
  touchRing(large.el, 0);
  const around = dialWith(large.el, addTime);
  const full = h("section", { class: "screen running run-full", "aria-label": "Full screen" }, h("div", {}, h("h1", { class: entry.name.length > 26 ? "long-name" : "" }, entry.name), where), around.el, middle, high, stopLink);

  // Every tap: first on to where it is by now, then the change, and saved.
  // "always" is for a button that means the same in every part. The others belong to the part they were drawn for: when that is over,
  // for example after a double tap, they do nothing.
  function act(change, always = false) {
    const meant = shown;
    return () => {
      if (!isRunning()) return undefined;
      const live = sessions.live();
      const now = Date.now();
      moveRun(live, now);
      if (live.run && (always || keyOf(live.run) === meant)) {
        resumeWorkout(live, now);
        change(live, now);
      }
      if (!live.run) return ended(app, entry);
      draw();
      return keep(app, "Your change");
    };
  }
  // More or less time, for this part only. A pause stays a pause.
  function addTime(sign) {
    if (!isRunning()) return undefined;
    const live = sessions.live();
    const now = Date.now();
    moveRun(live, now);
    if (!live.run) return ended(app, entry);
    if (keyOf(live.run) === shown) addToRun(live, sign * STEP[`run ${live.run.kind}`], now);
    draw();
    return keep(app, "Your change");
  }
  // One button. Only a pause makes it two, and what comes after "Done early" waits for Start. A set without a limit has nothing to pause: you say when it is done.
  function controls(now) {
    const { kind, paused, gone, side } = now;
    const make = (text, onclick, look = "") => button(text, `button ${look}`, text, onclick);
    if (isEndless(now)) return [make(entry.sides && side === 1 ? "Side done" : "Set done", act(endWork), "button-main")];
    if (now.wait) return [make("Start", act(startNext), "button-main")];
    if (!paused) return [make("Pause", act(pauseRun, true))];
    const early = kind === "rest" || (kind === "work" && !(timed && gone < 1)); // a hold of no second has nothing to log
    return [...(early ? [make("Done early", act(kind === "rest" ? endRest : endWork))] : []),
      make("Continue", act((live, now) => { if (live.run.paused) resumeRun(live, now); }), "button-main")];
  }
  async function stop() {
    if (!isRunning()) return;
    stopRun(sessions.live(), Date.now());
    refresh();
    if (!isDone(entry)) high.replaceChildren(startButton());
    stopLink.hidden = true;
    const there = glide(0);
    settle(title); // Back comes where Stop was
    saved(app, "Your change", async () => {
      await there;
      if (isDone(entry)) leave(app);
    });
  }
  function runWords({ kind, set, side, open }) {
    const rest = entry.rest ? `Then rest ${clock(entry.rest)}` : "No rest";
    const last = entry.sets.every((s, i) => i === set || s.at);
    const load = loadWords(entry, entry.sets[set]);
    const next = kind === "ready" ? open ? `Then ${side === 2 ? "side 2" : "your set"}, no time limit` : `Then ${clock(workOf(entry, set))} of ${timed ? "holding" : "work"}` : entry.sides && side === 1 ? "Then switch sides" : last ? "Last set" : rest;
    const big = timed ? load : lastWords(entry, [entry.sets[set]]);
    return [...(big ? [h("p", { class: "big" }, big)] : []), h("p", { class: "muted" }, next)];
  }
  // The set that was just done: change it if it went differently.
  function doneCard(i) {
    const set = entry.sets[i];
    const wheels = wheelsOf(entry, set);
    if (!wheels.length) return [h("p", { class: "muted" }, `Set ${i + 1} done, ${lastWords(entry, [set])}`)];
    const name = `Set ${i + 1}`;
    const change = (label) => () => openWheels({ focus: (how) => requestAnimationFrame(() => middle.querySelector(`[data-name="${label}"]`)?.focus(how)) }, name, wheelsOf(entry, set), (...values) => {
      correctSet(entry, i, changeOf(entry, values));
      changed();
    });
    return [h("section", { class: "card stack", "aria-label": name },
      h("div", { class: "row" }, h("h2", {}, `${name} done`), h("span", { class: "muted" }, timed ? "Tap to change." : "Did fewer? Tap to change.")),
      h("div", { class: "fields" }, ...wheels.map(({ label }) => {
        const text = label === "Reps" ? String(set.amount) : loadText(entry, set);
        return h("button", { type: "button", class: "field field-tile", "data-name": label, "aria-label": `${name}, ${label}, ${text}`, onclick: change(label) },
          h("span", { class: "muted" }, label), h("span", { class: "value" }, text));
      })))];
  }


  function draw() {
    drawRing?.();
    if (!isRunning()) {
      if (shown !== undefined) refresh();
      return;
    }
    const now = runAt(sessions.live(), Date.now());
    turn(large, now);
    around.show(canAdd(now) ? STEP[`run ${now.kind}`] : 0, now.kind === "rest" ? "Rest" : timed ? "Hold" : "Work");
    const key = keyOf(now);
    if (key === shown) return;
    const first = shown === undefined;
    shown = key;
    const of = `of ${entry.sets.length}`;
    const resting = now.kind === "rest" || now.then === "rest";
    where.textContent = resting ? `Next: set ${nextSet(entry) + 1} ${of}` : `Set ${now.set + 1} ${of}${entry.sides ? `, side ${now.side} of 2` : ""}`;
    if (!first) spoken.textContent = `${now.paused ? "Paused" : face(now).above}. ${where.textContent}`;
    middle.replaceChildren(...(resting ? doneCard(now.set) : runWords(now.wait ? { ...now, kind: "work" } : now)));
    stopLink.hidden = !now.paused && !now.wait && !isEndless(now);
    red = undefined; // goes with the old buttons
    high.classList.remove("run-early");
    for (const row of [low, high]) {
      const held = row.contains(document.activeElement);
      row.replaceChildren(...controls(now));
      if (held) row.lastChild.focus({ preventScroll: true });
    }
    show();
    drawRing?.();
    if (!first) settle(low, high);
  }

  // From one size to the other

  let size = grown ? 1 : 0; // 0 is the exercise, 1 the full screen
  let frame;
  let red; // the color of Start, which fades away on the way down
  let startTop; // where Start was: the line about swiping moves the button a little
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tabs = document.querySelector(".tabs");

  function fromStart() {
    red = h("span", { class: "run-start", "aria-hidden": "true" }, timed ? "Start hold" : "Start");
    high.append(red);
  }
  function place() {
    const main = spoken.parentElement;
    if (!main) return;
    const little = ringPart.querySelector(".ring");
    const tip = ringPart.querySelector(".swipe-tip");
    if (size === 0 || size === 1) { // there
      red = red?.remove();
      high.classList.remove("run-early");
      full.classList.remove("run-over");
      for (const el of [large.el, high]) el.style.transform = "";
      for (const el of large.el.children) el.style.fontSize = "";
      large.el.style.removeProperty("--width");
      for (const el of [...full.children, ...around.buttons, title, body, tabs, ...tabs.children, tip]) el.style.opacity = "";
      for (const el of [little, low]) el.style.visibility = "";
      if (size) {
        title.remove();
        body.remove();
        if (!full.isConnected) main.prepend(full);
      } else {
        full.remove();
        if (!title.isConnected) main.prepend(title, body);
      }
      app.grown(size === 1);
      history.replaceState(null, "", size ? at(entry, "run") : at(entry));
      if (size) scrollTo(0, 0);
      else markSwipes();
      return;
    }
    if (!full.isConnected || !title.isConnected) { // both, on top of each other
      full.classList.add("run-over");
      app.grown(false);
      if (!title.isConnected) main.prepend(title, body);
      if (!full.isConnected) spoken.before(full);
    }
    const back = 1 - size;
    for (const el of [large.el, high]) el.style.transform = "";
    const [from, to, start, end] = [little, large.el, low, high].map((el) => el.getBoundingClientRect());
    const move = (side, length) => (from[side] + from[length] / 2 - to[side] - to[length] / 2) * back;
    const scale = 1 + (from.width / to.width - 1) * back;
    large.el.style.transform = `translate(${move("left", "width")}px, ${move("top", "height")}px) scale(${scale})`;
    // Its line and words have their own sizes, small and large. They change evenly too, so nothing jumps at the end.
    const between = (read) => (read(little) * back + read(large.el) * size) / scale;
    large.el.style.removeProperty("--width");
    large.el.style.setProperty("--width", `${between((el) => parseFloat(getComputedStyle(el).getPropertyValue("--width")))}rem`);
    [...large.el.children].forEach((part, i) => {
      part.style.fontSize = "";
      if (part.textContent) part.style.fontSize = `${between((el) => parseFloat(getComputedStyle(el.children[i]).fontSize))}px`;
    });
    if (low.isConnected) high.style.transform = `translateY(${((red ? startTop : start.top) - end.top) * back}px)`;
    for (const el of [...full.children, ...around.buttons]) if (el !== around.el && el !== high) el.style.opacity = Math.max(0, size * 3 - 2);
    for (const el of [title, body, ...tabs.children]) el.style.opacity = Math.max(0, 1 - size * 2);
    tabs.style.opacity = Math.min(1, Math.max(0, 3 - size * 4)); // after its words, so the page doesn't show through
    tip.style.opacity = Math.max(0, 1 - size * 6);
    for (const el of [little, low]) el.style.visibility = "hidden";
    if (red) {
      const early = size < 0.35; // one word at a time
      red.style.opacity = Math.max(0, 1 - size * 1.6);
      red.firstChild.data = early ? (timed ? "Start hold" : "Start") : "";
      high.classList.toggle("run-early", early);
    }
  }
  // Resolves once it is there.
  function glide(to) {
    cancelAnimationFrame(frame);
    if (to && !isRunning()) return glide(0);
    const [from, began] = [size, performance.now()];
    return new Promise((resolve) => {
      const step = (now) => {
        if (!spoken.isConnected) return resolve(); // another screen was opened meanwhile
        if (to && !isRunning()) return resolve(glide(0)); // the last set ended meanwhile
        const part = calm() ? 1 : Math.min(1, Math.max(0, now - began) / 320);
        size = part === 1 ? to : from + (to - from) * (1 - (1 - part) ** 3);
        place();
        if (part < 1) frame = requestAnimationFrame(step);
        else {
          app.toTitle();
          resolve();
        }
      };
      if (calm()) step(began);
      else frame = requestAnimationFrame(step);
    });
  }
  function touchRing(el, to) {
    const tap = h("button", { type: "button", class: "ring-tap", "aria-label": to ? "Full screen" : "Show the sets", onclick: (e) => {
      if (!isRunning() || (e.detail && Date.now() - tapped < 700)) return; // a double tap would go there and back
      tapped = Date.now();
      glide(to);
    } });
    el.append(tap);
    return tap;
  }

  // Where a swipe starts. When the page has to scroll, only the ring and the button take it, and the rest scrolls.
  function markSwipes() {
    const on = isRunning();
    const fits = document.documentElement.scrollHeight <= innerHeight;
    for (const el of [title, body]) el.classList.toggle("swipes", on && fits);
    for (const el of [ringPart, low]) el?.classList.toggle("swipes", on);
  }
  let quiet = 0; // until when a tap is the end of a swipe
  for (const el of [title, body, full]) {
    let from;
    el.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button || !isRunning() || (el !== full && !e.target.closest(".swipes"))) return;
      from = { x: e.clientX, y: e.clientY, size, last: e.clientY, time: e.timeStamp, speed: 0, moved: false };
    });
    el.addEventListener("pointermove", (e) => {
      if (!from || !e.isPrimary) return;
      const gone = e.clientY - from.y; // down is more
      if (!from.moved) {
        if (Math.hypot(gone, from.x - e.clientX) < 8) return;
        if (!isRunning() || Math.abs(gone) < Math.abs(from.x - e.clientX) || (gone < 0 ? from.size === 0 : from.size === 1)) {
          from = undefined;
          return;
        }
        from.moved = true;
        cancelAnimationFrame(frame);
        el.setPointerCapture(e.pointerId); // what is under the finger may be drawn again
      }
      from.speed = (e.clientY - from.last) / Math.max(1, e.timeStamp - from.time);
      Object.assign(from, { last: e.clientY, time: e.timeStamp });
      if (calm() || !isRunning()) return;
      size = Math.min(0.999, Math.max(0.001, from.size + gone / 180));
      place();
    });
    for (const end of ["pointerup", "pointercancel"]) el.addEventListener(end, (e) => {
      if (!from || !e.isPrimary) return;
      const { moved, y, size: was } = from;
      const speed = e.timeStamp - from.time > 80 ? 0 : from.speed; // held still before letting go: no flick
      from = undefined;
      if (!moved) return;
      quiet = Date.now() + 100;
      if (!spoken.isConnected) return;
      const reached = calm() ? was + (e.clientY - y) / 180 : size;
      glide(Math.abs(speed) > 0.4 && end === "pointerup" ? Number(speed > 0) : Number(reached > 0.5));
    });
    el.addEventListener("click", (e) => {
      if (Date.now() > quiet) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  }

  show();
  whileShown(spoken, draw);
  requestAnimationFrame(() => { if (body.isConnected) markSwipes(); });
  const parts = grown ? [full, spoken] : [title, body, spoken];
  parts.grown = grown;
  return parts;
}

// Weight and reps on wheels

const wheelsOf = (entry, set) => {
  const load = loadKind(entry);
  return [
    ...(load === "none" ? [] : [load === "kg" ? { kind: "kg", label: "Kg", value: set.kg ?? 20 } : { kind: "load", label: "BW", value: { kg: set.kg, band: set.band } }]),
    ...(entry.count === "time" ? [] : [{ kind: "count", label: "Reps", value: set.amount }]),
  ];
};
function changeOf(entry, [...values]) {
  const load = loadKind(entry);
  const change = load === "none" ? {} : load === "kg" ? { kg: values.shift() } : { ...values.shift() };
  if (entry.count !== "time") change.amount = values.shift();
  return change;
}

const isEndless = ({ kind, open }) => kind === "work" && open;
// What the ring says while an exercise runs by itself.
const face = (now) => (now.wait ? waitingFace(now) : isEndless(now) ? { left: 1, done: 1, above: "Work", time: longClock(Math.max(0, Math.floor(now.gone))), below: "no limit" } : timedFace(now));
const timedFace = ({ entry, kind, side, paused, left, length }) => ({ left: length ? left / length : 0, time: clock(Math.ceil(left)), below: paused ? "Paused" : `of ${clock(length)}`,
  above: kind === "rest" ? "Rest" : kind === "work" ? (entry.count === "time" ? "Hold" : "Work") : side === 2 ? "Switch sides" : "Get ready" });
// What comes after "Done early" shows its time and waits.
function waitingFace({ entry, set, then, open }) {
  const rest = then === "rest";
  return { left: 1, above: rest ? "Rest" : entry.count === "time" ? "Hold" : "Work", time: rest ? clock(entry.rest) : open ? "0:00" : clock(workOf(entry, set)), below: "Next" };
}
function turn(dial, now) {
  dial.el.classList.toggle("ring-rest", now.kind !== "work");
  dial.el.classList.toggle("ring-full", Boolean(isEndless(now) || now.wait));
  dial.el.classList.toggle("ring-paused", Boolean(now.paused));
  dial.show(face(now));
}
const keyOf = ({ kind, set, side, paused, wait, then }) => `${kind} ${set} ${side} ${Boolean(paused)} ${Boolean(wait)} ${then}`;

// The last set is done. Away from the full screen first: if saving fails, you are not stuck there.
async function ended(app, entry) {
  const live = app.sessions.live();
  const sheet = document.querySelector("dialog[open]");
  if (sheet) { // finish that first: you may be adding a set
    app.sessions.save().catch(() => {}); // checked below
    await new Promise((resolve) => sheet.addEventListener("close", () => setTimeout(resolve), { once: true }));
    if (app.sessions.live() !== live) return;
  }
  if (location.hash === at(entry, "run")) await arrive(app, at(entry));
  saved(app, `Set ${entry.sets.length}`, () => {
    if (isDone(entry) && [NOW, at(entry)].includes(location.hash)) leave(app); // otherwise you are busy with something else
  });
}

// Runs all the time, whatever screen is open: beeps, keeps the screen on, and goes on with an exercise when its time is up.
export function watch(app) {
  let last;
  addEventListener("click", () => { if (location.hash.startsWith(TAB) && app.settings.get("sounds")) allowSound(); }, true);
  setInterval(() => {
    const live = app.sessions.live();
    const now = Date.now();
    const entry = live?.run && runAt(live, now).entry;
    const began = entry && moveRun(live, now);
    const run = live?.run && runAt(live, now);
    const resting = live?.rest && !live.paused;
    const left = run ? run.left : resting ? restLeft(live, now) : undefined;
    keepAwake("workout", left > 0 && !run?.paused && !run?.wait && !(isEndless(run ?? {}) && run.gone > 600)); // a set you forgot must not empty the battery
    const what = run ? `${run.kind} ${run.set} ${run.side} ${Boolean(run.wait)}` : resting ? "rest" : undefined;
    const seconds = left === undefined ? undefined : Math.ceil(left);
    if (app.settings.get("sounds") && last && last.time > now - 1500) { // not for something that ended while the phone was locked
      if (began) beep(began === "work" ? "go" : "rest");
      else if (what === "rest" && last.what === "rest" && seconds === 0) beep("go");
      else if (!run?.paused && !run?.wait && seconds > 0 && seconds <= 3 && (seconds !== last.seconds || what !== last.what)) beep("count");
    }
    last = { what, seconds, time: now };
    if (began === "end") ended(app, entry);
    else if (began) saved(app, "Your workout");
    else if (resting && left === 0) live.rest = null;
  }, 200);
}

function swapping(app, entry, list, [step, ...rest]) {
  const { sessions } = app;
  const here = at(entry, "swap");
  const choose = async (exercise) => {
    if (exercise.id !== entry.exercise) {
      const live = sessions.live();
      if (live?.run?.entry === entry.id) stopRun(live, Date.now());
      const { program, workout } = sessions.current();
      sessions.swap(entry, exercise, app.programs.get(program)?.workouts.find((w) => w.id === workout)?.exercises);
    }
    clearSearch();
    await arrive(app, list);
    keep(app, "The swap");
  };
  if (step === "add") return finding(app, `${here}/add`, here, rest, `Swap ${entry.name}`, choose);
  if (step) return here;
  return swapList(app, entry, { back: at(entry), here, choose, last: (id) => sessions.before(id), when: sessions.lastTime,
    about: sessions.current().workout ? "Only for this workout. Your program stays the same." : "Sets you have done stay as they are." });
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
  dial.show({ left: sets / planned, done: 1, above: "Time", time: longClock(Math.round((session.end - session.start) / 1000)), below: `${sets} of ${some(planned, "set")}` });
  const plain = (entry, name, text, mark, look = "") => h("div", { class: `list-row list-plain${look}` }, pictureOf(app, entry), h("span", {}, name, h("span", { class: "muted" }, text)), mark);
  return [
    h("div", { class: "summary" }, h("h1", {}, session.name), h("p", { class: "muted" }, skipped.length ? `${done.length} of ${some(all, "exercise")} done` : all === 1 ? "1 exercise done" : `All ${all} exercises done`), dial.el),
    ...(bests.length ? [h("h2", {}, "New bests"), h("section", { class: "card", "aria-label": "New bests" },
      ...bests.map(({ entry, words, gain }) => plain(entry, entry.name, words, h("span", { class: "good" }, gain))))] : []),
    ...(skipped.length ? [h("h2", {}, "Skipped"), h("section", { class: "card", "aria-label": "Skipped" }, ...skipped.map((e) =>
      plain(e, e.name, e.sets.length ? `${e.sets.length} of ${some(e.planned.sets, "set")} done` : describe({ ...asPlan(e), sets: e.planned.goals, rest: 0, work: 0 }, e).replace(", no rest", ""), dot("Skipped"), " list-skipped")))] : []),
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
