// The Workout tab: picking a workout, going through its exercises, and the summary.
//
// Addresses, all after "workout/":
//   open/P/W, free                    a workout before it starts, a free one
//   now                               the workout under way
//   now/X, now/X/run                  one of its exercises (or the superset it is in), and that running by itself. Also before the workout starts
//   now/run                           a circuit running by itself
//   now/superset/S, now/add-to/S      the numbers of a superset, and adding to it
//   now/X/swap, now/add               swapping and adding, each with the screens to find an exercise under it
//   done/S                            the summary
import { isDue } from "../backup.mjs";
import { CATEGORIES, kindOf } from "../exercises.mjs";
import { draft } from "../drafts.mjs";
import { linkedCards, linkedList, supersetCard, supersetScreen, supersetWords } from "../linking.mjs";
import { ordered } from "../moving.mjs";
import { limit, numberRow, openWheels } from "../picker.mjs";
import { clock, describe, longClock, minutes, newProgram, newWorkout, setCount, sizeOf, some } from "../programs.mjs";
import { asPlan, addToRun, bestOf, canAdd, changeRest, correctSet, doneWords, endRest, endWork, fitRun, setTimes, isDone, isSettled, lastWords, loadKind, loadText, loadWords, moveRun, nextSet, pauseRun, pauseWorkout, restLeft, resumeRun, resumeWorkout, joinCircuit, nextTurn, roundOf, setsLeft, takeOver, teamOf, turnAfter,
  runAt, setDifferent, setNumbers, setSetCount, sharing, startRest, startNext, startRun, stopRun, ticked, tickSet, trainedFor, workOf } from "../sessions.mjs";
import { join, partsOf, share, tidy } from "../supersets.mjs";
import { allowSound, beep, keepAwake, whileShown } from "../signals.mjs";
import { across, scrollToTop, sideways } from "../upright.mjs";
import { ask, chevron, choice, dayText, dialWith, figure, h, heading, linked, notSaved, pictureOf, ring, settle, sheetOf, switchButton } from "../ui.mjs";
import { arrive, clearSearch, finding, swapList } from "./exercises.mjs";

const TAB = "#workout";
const NOW = "#workout/now";
const FREE = "#workout/free";
const at = (entry, ...more) => [NOW, entry.id, ...more].join("/");
// A circuit runs from its list. A superset runs as one, from any of its exercises.
const runs = (session, entry) => (session.circuit ? `${NOW}/run` : at(entry, "run"));
const noLimit = (app) => !app.settings.get("work");

export function workoutScreen(app, [first, ...rest]) {
  const { sessions } = app;
  if (first === "done") return summary(app, rest[0]);
  // An exercise that runs fills the screen, until you swipe it up.
  const run = sessions.live()?.run;
  if (run && (!app.came || first !== "now" || rest.at(-1) === "run")) {
    const { entry } = runAt(sessions.live(), Date.now());
    const here = runs(sessions.live(), entry);
    return location.hash === here ? exercise(app, entry, NOW, true) : here;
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
  if (id === "run") return list;
  if (id === "add") return finding(app, `${NOW}/add`, list, rest, "Add exercise", async (exercise) => {
    const entry = app.sessions.entryFor(exercise);
    session.exercises.push(entry);
    if (session.circuit) joinCircuit(session, entry);
    clearSearch();
    await arrive(app, session.circuit ? list : at(entry));
    keep(app, exercise.name);
    if (session.circuit) weigh(app, [entry]);
  });
  if (id === "superset" || id === "add-to") {
    const [superset, ...deeper] = rest;
    const items = session.exercises.filter((e) => e.superset && e.superset === superset);
    if (!items.length || session.circuit) return list;
    if (id === "superset") return supersetNumbers(app, items, list);
    return finding(app, `${NOW}/add-to/${superset}`, list, deeper, "Add exercise", async (exercise) => {
      const entry = app.sessions.entryFor(exercise);
      join(session.exercises, entry, superset, sharing);
      if (session.run) fitRun(session, Date.now());
      clearSearch();
      await arrive(app, list);
      keep(app, exercise.name);
      weigh(app, [entry]);
    });
  }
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

// Asks the weight of those that need one and have none yet, one by one, and then goes on.
function weigh(app, team, then = () => {}) {
  const entry = team.find((e) => setsLeft(e) && loadKind(e) === "kg" && e.sets.find((s) => !s.at).kg === null);
  if (!entry) return then();
  return openWheels({ focus: () => {} }, entry.name, wheelsOf(entry, entry.sets[nextSet(entry)]), (...values) => {
    setNumbers(entry, undefined, changeOf(entry, values));
    keep(app, entry.name);
    weigh(app, team, then);
  });
}

// The numbers all of a superset share. Those with only sets done, from before a swap, keep theirs.
const together = (items) => items.filter((e) => !e.planned);
const numbersOf = (items) => {
  const [first] = together(items).length ? together(items) : items;
  return { sets: Math.max(...(first.planned ? items : together(items)).map(sharing.count)), move: first.move, rest: first.rest };
};
const fewest = (items) => Math.max(1, ...items.map((e) => ticked(e).length + (e.planned ? 0 : e.earlier ?? 0)));
function shareNumbers(app, items, numbers) {
  const session = app.sessions.live();
  const now = Date.now();
  const { sets } = numbersOf(items);
  if (session?.run) moveRun(session, now);
  for (const e of items) setTimes(session, e, { move: numbers.move, rest: numbers.rest }, now, noLimit(app));
  if (numbers.sets !== sets) share(together(items), sharing, numbers);
  if (session?.run) fitRun(session, now);
}
function supersetNumbers(app, items, back) {
  const numbers = numbersOf(items);
  return supersetScreen(heading("Superset", "Cancel", back), items.map((e) => e.name), numbers, () => {
    shareNumbers(app, items, numbers);
    keep(app, "Your change");
    app.go(back);
  }, fewest(items));
}

async function start(app) {
  const { sessions } = app;
  if (sessions.current().circuit) return weigh(app, sessions.current().exercises, async () => { // one tap runs it all
    if (sessions.live()) return;
    sessions.begin(Date.now());
    const live = sessions.live();
    for (const e of live.exercises) e.started = !e.skipped;
    const first = live.exercises.find((e) => !e.skipped);
    if (first) startRun(live, first, Date.now(), noLimit(app));
    await arrive(app, first ? `${NOW}/run` : NOW);
    saved(app, "The start");
  });
  sessions.begin(Date.now());
  await arrive(app, NOW);
  return saved(app, "The start");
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

// "within" a "circuit" or "superset".
function entryRow(app, entry, within) {
  const instead = entry.instead ? `Instead of ${entry.instead}, ` : "";
  const [about, mark] = entry.skipped ? ["Skipped", dot("Skipped")]
    : isDone(entry) ? [`${instead}${doneWords(entry)}${entry.sides ? ", each side" : ""}`, dot("Done")]
      : [instead + (ticked(entry).length ? `${ticked(entry).length} of ${some(entry.sets.length, "set")} done` : describe(asPlan(entry), entry, app.settings.get("work"), within)), entry.instead ? dot("Swapped") : chevron()];
  const below = h("span", { class: "muted" }, about);
  const live = app.sessions.live();
  const team = live?.run && !live.circuit ? teamOf(live, entry) : [];
  if (team.some((e) => e.id === live.run.entry)) whileShown(below, () => { if (ticked(entry).length) below.textContent = `${ticked(entry).length} of ${some(entry.sets.length, "set")} done`; });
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
  const size = (w) => `${sizeOf(w)}, about ${minutes(w, list.get, app.settings.get("work"))} min`;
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
    tile.classList.toggle("tile-long", wraps || Boolean(icon) && across(text).right > across(icon).left);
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
  const { circuit } = workout;
  const row = (item, within = circuit && "circuit") => {
    if (session) return entryRow(app, item, within);
    const known = app.exercises.get(item.exercise);
    return h("div", { class: "list-row list-plain" }, figure(known.figure, known.category), h("span", {}, known.name, h("span", { class: "muted" }, describe(item, known, app.settings.get("work"), within))));
  };
  const items = (session ?? workout).exercises;
  const rests = circuit && [circuit.between && `${clock(circuit.between)} between exercises`, circuit.after && `${clock(circuit.after)} after a round`].filter(Boolean).join(" and ");
  return [
    heading(workout.name, "Back", back),
    h("p", { class: "muted" }, `${sizeOf(workout)}, about ${minutes(workout, app.exercises.get, app.settings.get("work"))} min.${last ? ` Last done ${dayText(last)}.` : ""}${live ? ` Finish ${live.name} before you start this one.` : ""}`),
    live ? h("a", { class: "button button-main", href: NOW }, `Back to ${live.name}`)
      : h("button", { type: "button", class: "button button-main", onclick: () => start(app) }, circuit ? "Start circuit" : "Start workout"),
    ...(circuit ? [h("section", { class: "card", "aria-label": "Exercises" }, ...items.map((e) => row(e)))]
      : linkedCards(items, { toRow: (e, within) => row(e, within && "superset"), top: ([{ sets, rest }]) => h("p", { class: "list-row list-plain superset-top muted" }, supersetWords(sets.length, rest)) })),
    ...(rests ? [h("p", { class: "muted" }, `Rest ${rests}.`)] : []),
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
  if (session.circuit) return [tiles, ...circuitList(app, session)];
  return [tiles, ...linkedList({ list: session.exercises, nameOf: (e) => e.name, toRow: (e, within) => entryRow(app, e, within && "superset"), linkOf: (e) => !isSettled(e), resize: sharing,
    about: (items) => { const { sets, rest } = numbersOf(items); return supersetWords(sets, rest); },
    settings: (id) => `${NOW}/superset/${id}`, addTo: (id) => `${NOW}/add-to/${id}`, add: `${NOW}/add`,
    changed: (what) => {
      if (session.run) fitRun(session, Date.now());
      keep(app, what);
      if (session.run) weigh(app, teamOf(session, session.exercises.find((e) => e.id === session.run.entry)));
    } })];
}
// The exercises of a circuit: the round each one is at, and a blue dot at the one that is on.
function circuitList(app, session) {
  const row = (entry) => {
    const el = entryRow(app, entry, "circuit");
    const count = ticked(entry).length;
    const run = session.run && runAt(session, Date.now());
    const on = !run ? nextTurn(session, entry)?.entry === entry : (run.kind === "rest" || run.then === "rest" ? nextTurn(session, run.entry)?.entry : run.entry) === entry;
    if (!isSettled(entry) && count) el.querySelector(".muted").textContent = `${lastWords(entry, ticked(entry))}, ${count} of ${some(entry.sets.length, "round")}`;
    if (on) el.lastElementChild.replaceWith(h("span", { class: "dot dot-now", role: "img", "aria-label": run ? "Now" : "Next" }));
    return el;
  };
  return ordered("Exercises", session.exercises, (e) => e.name, row,
    h("a", { class: "list-row", href: `${NOW}/add` }, h("span", {}, "Add exercise"), h("span", { class: "icon icon-plus" })), () => keep(app, "The order"));
}

function running(app) {
  const session = app.sessions.live();
  const first = session.circuit && session.exercises.find((e) => setsLeft(e));
  if (first) return exercise(app, session.run ? runAt(session, Date.now()).entry : first, NOW, false, true);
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
    low];
}

// One exercise

const STEP = { hold: 1, work: 5, rest: 15, open: 15, "run work": 5, "run rest": 15, "run move": 5 }; // seconds, on the buttons beside the ring
const stepOf = ({ kind, moving, gap }) => STEP[moving || (kind === "rest" && gap === "move") ? "run move" : `run ${kind}`];

// While it runs by itself this is one screen in two sizes: the exercise with a small ring, and a full screen it grows into under your
// finger. Only one of them is in the page, except while it moves.
//
// It is about one exercise, or about those that go together: a superset, or with "whole" a circuit. Then "entry" is the one whose turn it is.
// One exercise of a circuit has no ring of its own: there you only change, swap or skip it.
function exercise(app, entry, back, grown = false, whole = false) {
  const { sessions } = app;
  const session = () => sessions.current();
  const team = () => teamOf(session(), entry);
  const kind = session().circuit ? (whole || grown ? "circuit" : "part") : team().length > 1 ? "superset" : "alone";
  const together = kind === "circuit" || kind === "superset";
  const base = kind === "circuit" ? NOW : at(entry);
  const isRunning = () => {
    const run = sessions.live()?.run;
    return Boolean(run) && kind !== "part" && (together ? team().some((e) => e.id === run.entry) : run.entry === entry.id);
  };
  const over = () => (together ? !nextTurn(session(), entry) : isDone(entry)); // nothing left to do here
  const upNext = () => nextTurn(session(), entry)?.entry ?? entry;
  const isOpen = (e = entry) => sessions.isOpen(e);
  const startWord = kind === "alone" && entry.count === "time" ? "Start hold" : "Start";
  const roundText = h("span", { class: "muted" });
  const showRound = () => { roundText.textContent = `Round ${roundOf(session(), entry).join(" of ")}`; };
  const title = kind === "circuit" ? h("div", { class: "row" }, h("h1", {}, session().name), roundText)
    : kind === "superset" ? heading("Superset", "Back", back) : heading(entry.name, "Back", back, pictureOf(app, entry));
  const body = h("div", { class: "results" });
  const find = (name) => body.querySelector(`[data-name="${CSS.escape(name)}"]`);
  // The button may have been drawn again meanwhile, and Safari only takes the focus once that is on the screen.
  const spot = (name) => ({ focus: (how) => requestAnimationFrame(() => find(name)?.focus(how)) });
  const button = (name, look, text, onclick, more = {}) => h("button", { type: "button", class: look, "data-name": name, onclick, ...more }, ...[text].flat());

  // Draws everything but the ring again, and leaves the keyboard where it was.
  let ringPart;
  let drawRing;
  let tapped = 0; // when the ring was
  let late = false; // the list changed while you held one of it
  const low = h("div", { class: "running-actions run-controls" });
  function show() {
    late = Boolean(body.querySelector(".list-lifted"));
    if (late) return; // you are moving one: it is drawn when you let go
    const held = body.contains(document.activeElement) && document.activeElement.dataset.name;
    if (kind !== "part") ringPart ??= timer();
    if (kind !== "part" && !isRunning()) low.replaceChildren(...idle());
    if (kind === "circuit") showRound();
    body.replaceChildren(...(ringPart ? [ringPart, ...(over() ? [] : [low])] : []), ...(kind === "circuit" ? circuitParts() : kind === "superset" ? supersetParts() : [cardsOf(entry).card(), ...ways()]));
    if (held) find(held)?.focus({ preventScroll: true });
    if (body.isConnected) markSwipes();
  }
  const startButton = () => button("start", "button button-main", startWord, startSets);
  // A circuit that was stopped can also be left there.
  const idle = () => [...(kind === "circuit" ? [button("early", "button", "Finish early", () => finishEarly(app))] : []), startButton()];
  const ways = () => (isDone(entry) ? [] : [h("div", { class: "running-actions" },
    h("a", { class: "button", href: at(entry, "swap") }, "Swap exercise"),
    ...(!entry.skipped ? [button("skip", "button", "Skip exercise", () => skip(entry))] : kind === "part" ? [button("unskip", "button", "Do it after all", () => { entry.skipped = false; changed(); if (sessions.live()) weigh(app, [entry], refresh); })] : []))]);
  const circuitParts = () => {
    const [list, spokenOrder] = circuitList(app, session());
    return [list, spokenOrder, h("p", { class: "muted" }, "Tap an exercise to change, swap or skip it.")];
  };
  const supersetParts = () => [
    supersetCard(numbersOf(team()), (change) => {
      shareNumbers(app, team(), { ...numbersOf(team()), ...change });
      shown = undefined;
      if (isRunning()) draw();
      else drawRing?.();
      redrawCards();
      keep(app, "Your change");
    }, fewest(team())),
    ...team().map((e) => cardsOf(e).card()),
  ];
  // Only the cards of the exercises: the button being tapped above them stays in the page.
  const redrawCards = () => {
    const [, ...cards] = [...body.querySelectorAll(":scope > .card")];
    team().forEach((e, i) => cards[i]?.replaceWith(cardsOf(e).card()));
  };
  function refresh() {
    if (sessions.live()) fitRun(sessions.live(), Date.now());
    shown = undefined;
    if (isRunning()) draw();
    else show();
  }
  const changed = (what = "Your change") => { refresh(); keep(app, what); };

  // Before the workout has started, this starts its time too. A paused one goes on.
  function wake(...all) {
    sessions.begin(Date.now());
    resumeWorkout(sessions.live(), Date.now());
    if (kind !== "part") alone();
    if (kind !== "circuit") title.querySelector(".link").href = NOW;
    for (const e of all) Object.assign(e, { started: true, skipped: false });
  }
  // Only one exercise, superset or circuit runs at a time. Sets that are done in the other one stay.
  function alone() {
    const live = sessions.live();
    if (live.run && !isRunning()) stopRun(live, Date.now());
  }
  function skip(e) {
    const live = sessions.live();
    if (kind === "alone" && isRunning()) stopRun(live, Date.now());
    if (live?.run) moveRun(live, Date.now());
    e.skipped = true;
    if (!live) return kind === "superset" ? refresh() : app.go(back);
    if (live.run) fitRun(live, Date.now());
    else live.rest = null;
    if (kind === "superset" && !over()) return changed("Your choice");
    return saved(app, "Your choice", () => leave(app));
  }

  function tick(e, i) {
    const set = e.sets[i];
    const now = Date.now();
    if (set.at) {
      if (now - set.at < 500) return; // a double tap must not take it back
      if (set.goal) set.amount = set.goal;
      delete set.goal;
      set.at = null;
      return changed();
    }
    if (loadKind(e) === "kg" && set.kg === null) return cardsOf(e).numbers(e.different ? i : undefined, () => tick(e, i));
    wake(e);
    const live = sessions.live();
    tickSet(e, i, now);
    fitRun(live, now, i, e);
    if (!live.run) startRest(live, nextTurn(live, e)?.seconds ?? 0, now); // no rest after the last set
    refresh();
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (e.different && kind !== "superset") body.querySelector(".set-next")?.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" }); // only if the tabs hide it
    saved(app, `Set ${i + 1}`, () => { if (over()) leave(app); });
  }

  function startSets() {
    const all = together ? team() : [entry];
    if (together) {
      if (all.some((e) => setsLeft(e) && loadKind(e) === "kg" && e.sets[nextSet(e)].kg === null)) return weigh(app, all, () => { refresh(); startSets(); });
    } else {
      const set = nextSet(entry);
      if (loadKind(entry) === "kg" && entry.sets[set].kg === null) return cardsOf(entry).numbers(entry.different ? set : undefined, startSets);
    }
    wake(...(together ? all.filter((e) => !e.skipped) : all));
    startRun(sessions.live(), entry, Date.now(), noLimit(app));
    sessions.save().catch(() => {}); // saved again, and checked, when a set is logged
    startTop = low.getBoundingClientRect().top;
    shown = undefined;
    draw();
    settle(low, high);
    fromStart();
    glide(1);
  }

  // The numbers of one exercise. In a superset its name is said with each of them.
  function cardsOf(e) {
    const load = loadKind(e);
    const timed = e.count === "time";
    const seconds = timed && kind !== "alone"; // no ring to set them with
    const called = kind === "superset" ? (text) => `${e.name}, ${text[0].toLowerCase()}${text.slice(1)}` : (text) => text;
    const word = kind === "part" ? "Round" : "Set";
    const next = () => nextSet(e);
    const setName = (i) => (i !== undefined ? `${word} ${i + 1}` : next() < 0 ? `${word} ${e.sets.length}` : `All ${word.toLowerCase()}s`);
    const setOf = (i) => e.sets[i ?? (next() < 0 ? e.sets.length - 1 : next())];
    function numbers(i, then, label) {
      const set = setOf(i);
      const wheels = wheelsOf(e, set, seconds);
      openWheels(spot(called(`${setName(i)}, ${label ?? wheels[0].label}`)), kind === "superset" ? `${e.name}, ${setName(i).toLowerCase()}` : setName(i), wheels, (...values) => {
        setNumbers(e, i, changeOf(e, values));
        changed();
        then?.();
      });
    }
    function fields(i, look) {
      const set = setOf(i);
      const field = (label, text) => {
        const name = called(`${setName(i)}, ${label}`);
        return button(name, `field ${look}`, look ? [h("span", { class: "muted" }, label), h("span", { class: "value" }, text)] : text, () => numbers(i, undefined, label),
          { "aria-label": `${name}, ${text === "–" ? "not set" : text}` });
      };
      return [...(load === "none" ? [] : [field(load === "kg" ? "Kg" : "BW", loadText(e, set))]), ...(timed && !seconds ? [] : [field(timed ? "Seconds" : "Reps", String(set.amount))])];
    }
    const stateOf = (i) => (e.sets[i].at ? "done" : i === next() && (kind !== "superset" || upNext() === e) ? "next" : "todo");
    const same = () => h("div", { class: "fields" }, ...fields(undefined, "field-tile"));
    const narrow = load === "none" ? " set-row-one" : "";
    const doneName = (i) => called(`${word} ${i + 1} done`);
    const each = () => h("div", {},
      h("div", { class: `set-row set-head muted${narrow}`, "aria-hidden": "true" }, ...[word, ...(load === "none" ? [] : [load === "kg" ? "Kg" : "BW"]), timed ? "Seconds" : "Reps", ""].map((t) => h("span", {}, t))),
      ...e.sets.map((set, i) => h("div", { class: `set-row${narrow} set-${stateOf(i)}` }, h("span", {}, String(i + 1)), ...fields(i, ""),
        button(called(`tick ${i}`), "check", h("span", { class: "dot" }), () => tick(e, i), { "aria-label": doneName(i), "aria-pressed": Boolean(set.at) }))));
    const chips = () => h("div", { class: "set-chips", role: "group", "aria-label": kind === "superset" ? `Sets, ${e.name}` : `${word}s` }, ...e.sets.map((set, i) =>
      button(called(`tick ${i}`), `set-chip set-${stateOf(i)}`, stateOf(i) === "todo" ? String(i + 1) : h("span", { class: "dot" }), () => tick(e, i), { "aria-label": doneName(i), "aria-pressed": Boolean(set.at) })));

    const planned = () => `${some(e.sets.length, "set")}${e.sides ? ", each side" : ""}, ${e.rest ? `rest ${clock(e.rest)}` : "no rest"}`;
    const editLink = () => button(called("edit"), "link", "Edit", () => edit(e), kind === "superset" ? { "aria-label": `Edit ${e.name}` } : {});
    const top = (text) => h("div", { class: "row" }, h("h2", {}, text), editLink());
    function words() {
      const before = sessions.before(e.exercise, session().workout, e.plan);
      const note = sessions.note(e.exercise);
      const first = load === "kg" ? "Your first time. Tap Kg to set the weight; it is filled in next time." : "Your first time.";
      return [
        h("p", { class: "muted" }, before ? `Last time: ${lastWords(before)}` : first),
        ...(note ? [h("p", { class: "muted" }, `Note: ${note}`)] : []),
      ];
    }
    const skippedLine = () => (e.skipped ? [h("p", { class: "muted" }, kind === "alone" ? `Skipped. ${timed ? "Start a hold" : "Tap Start"} to do it after all.` : "Skipped. Left out from now on.")] : []);
    function different() {
      const el = switchButton(`Different per ${word.toLowerCase()}`, e.different, (on) => { setDifferent(e, on); changed(); });
      el.dataset.name = "different";
      return el;
    }
    const list = () => (e.different ? [each()] : [same(), chips()]);
    const setLine = () => `${word} ${next() < 0 ? e.sets.length : next() + 1} of ${e.sets.length}${e.sides ? ", each side" : ""}`;

    function card() {
      if (kind === "superset") return h("section", { class: "card stack", "aria-label": e.name },
        h("div", { class: "row" }, h("h2", {}, pictureOf(app, e), " ", e.name), editLink()), ...skippedLine(), ...(e.sides ? [h("p", { class: "muted" }, "Each side")] : []), ...list());
      if (kind === "part") return h("section", { class: "card stack" }, top(setLine()), ...skippedLine(), ...list(), different(), ...words());
      if (timed) return h("section", { class: "card stack" }, top(planned()), ...skippedLine(), ...(load === "none" ? [] : [same()]), chips(), ...words());
      return h("section", { class: "card stack" }, top(setLine()), ...skippedLine(), ...list(),
        button("add", "button button-quiet", [h("span", { class: "icon icon-plus" }), " Add set"], () => { setSetCount(e, e.sets.length + 1); changed(); }),
        different(), ...words());
    }
    return { card, numbers, words, different };
  }

  // The ring: the rest, or the time of what comes next.
  function timer() {
    const dial = ring();
    const shorter = h("button", { type: "button", class: "button button-round" });
    const longer = h("button", { type: "button", class: "button button-round" });
    const alone = !together;
    const box = h("section", { class: "resting", "aria-label": alone ? `${entry.count === "time" ? "Hold and rest" : isOpen() ? "Rest" : "Work and rest"} timer, ${entry.name}` : `Work and rest timer, ${kind}` }, h("div", { class: "row" }, shorter, dial.el, longer));
    const resting = () => restLeft(sessions.live() ?? {}, Date.now());
    const tip = h("p", { class: "muted swipe-tip" }, "Swipe down for full screen");
    box.append(tip);
    const tap = touchRing(dial.el, 1);
    let mode;
    function draw() {
      const left = resting();
      const running = isRunning() && runAt(sessions.live(), Date.now());
      const e = running ? running.entry : together ? upNext() : entry;
      const timed = e.count === "time";
      const now = running ? (canAdd(running) ? `run ${running.moving ? "move" : running.kind}` : "run") : left ? "rest" : timed ? "hold" : isOpen(e) ? "open" : "work";
      if (`${now} ${timed}` !== mode) {
        mode = `${now} ${timed}`;
        dial.el.className = `ring ${{ rest: "ring-rest", hold: "ring-full ring-rest", work: "ring-full ring-rest", open: "ring-full ring-rest" }[now] ?? ""}`;
        tip.hidden = !running;
        tap.hidden = !running;
        const by = running ? stepOf(running) : STEP[now] ?? 0;
        for (const [el, sign, word] of [[shorter, "−", "less"], [longer, "+", "more"]]) {
          el.textContent = `${sign}${by} s`;
          el.setAttribute("aria-label", `${{ hold: "Hold", work: "Work", "run work": timed ? "Hold" : "Work", "run move": "Time to move" }[now] ?? "Rest"}, ${by} s ${word}`);
        }
      }
      const ended = !running && now !== "rest" && over(); // nothing left to set a time for
      for (const el of [shorter, longer]) el.classList.toggle("unseen", now === "run" || ended || (kind === "circuit" && !running));
      const set = e.sets[nextSet(e) < 0 ? e.sets.length - 1 : nextSet(e)];
      const [round, rounds] = together ? roundOf(session(), entry) : [];
      const { rest } = kind === "superset" ? numbersOf(team()) : e;
      const resty = rest ? `rest ${clock(rest)}` : "no rest";
      const all = kind === "circuit" ? `Round ${round} of ${rounds}` : kind === "superset" ? `${some(rounds, "set")}, ${resty}` : `${some(e.sets.length, "set")}, ${resty}`;
      if (running) turn(dial, running);
      else if (now === "rest") {
        const { length } = sessions.live().rest;
        dial.show({ left: left / length, above: "Rest", time: clock(Math.ceil(left)), below: `of ${clock(length)}` });
      } else if (now === "hold") dial.show({ left: 1, above: "Hold", time: clock(set.amount), below: ended ? "All sets done" : alone ? `Set ${e.sets.indexOf(set) + 1} of ${e.sets.length}` : all });
      else if (now === "work") dial.show({ left: 1, above: "Work", time: clock(e.work), below: ended ? "All sets done" : all });
      else if (kind === "circuit") dial.show({ left: 1, above: "Work", time: "0:00", below: all });
      else dial.show({ left: 1, above: "Rest", time: rest ? clock(rest) : "None", below: ended ? "All sets done" : "after each set" });
    }
    const move = (sign) => () => {
      const now = mode.split(" ")[0];
      const e = together ? upNext() : entry;
      if (now === "run") return addTime(sign);
      if (now === "rest") {
        if (resting()) changeRest(sessions.live(), sign * 15, Date.now());
      } else if (now === "hold") {
        const i = nextSet(e) < 0 ? e.sets.length - 1 : nextSet(e);
        setNumbers(e, i, { amount: limit("hold", e.sets[i].amount + sign) });
        if (kind === "superset") redrawCards();
      } else if (now === "work") e.work = Math.max(STEP.work, limit("time", e.work + sign * STEP.work));
      else if (kind === "superset") {
        const numbers = numbersOf(team());
        shareNumbers(app, team(), { ...numbers, rest: limit("time", numbers.rest + sign * 15) });
        show();
      } else e.rest = limit("time", e.rest + sign * 15);
      draw();
      keep(app, "Your change");
    };
    shorter.addEventListener("click", move(-1));
    longer.addEventListener("click", move(1));
    drawRing = draw;
    draw();
    return box;
  }

  async function saveNote(e, words) {
    try {
      await sessions.setNote(e.exercise, words);
      show();
    } catch (error) {
      notSaved("The note", error, () => saveNote(e, words));
    }
  }
  function edit(e) {
    let [count, rest, work] = [e.sets.length, e.rest, e.work];
    const alone = kind === "alone";
    const timed = e.count === "time";
    const close = () => sheet.close();
    const { words, different } = cardsOf(e);
    const note = h("input", { class: "field field-text", name: "note", autocomplete: "off", maxlength: "100", placeholder: "Elbows still", value: sessions.note(e.exercise) });
    note.addEventListener("keydown", (event) => { if (event.key === "Enter") note.blur(); });
    const rows = [...(alone ? [numberRow("count", "Sets", count, (n) => { count = n; }, { steps: true, least: Math.max(1, ticked(e).length) })] : []),
      ...(timed || !app.settings.get("work") ? [] : [numberRow("time", "Work time", work, (s) => { work = s; })]), ...(alone ? [numberRow("time", "Rest", rest, (s) => { rest = s; })] : [])];
    const sheet = sheetOf({ "aria-label": alone ? "Edit exercise" : `Edit ${e.name}`, onclose: () => { sheet.remove(); spot(kind === "superset" ? `${e.name}, edit` : "edit").focus({ preventScroll: true }); } },
      h("div", { class: "row" }, h("h2", {}, alone ? "Edit exercise" : e.name), h("button", { type: "button", class: "link", onclick: close }, "Cancel")),
      ...(kind === "superset" ? [h("div", {}, ...words())] : []),
      ...(rows.length || kind === "superset" ? [h("div", {}, ...rows, ...(kind === "superset" ? [different()] : []))] : []),
      h("label", { class: "label" }, h("span", { class: "muted" }, "Note"), note),
      // In a superset these have no place of their own on the screen.
      ...(kind === "superset" && !isDone(e) ? [h("div", { class: "running-actions" }, h("a", { class: "button", href: at(e, "swap"), onclick: close }, "Swap exercise"),
        h("button", { type: "button", class: "button", onclick: () => { close(); if (e.skipped) { e.skipped = false; changed(); } else skip(e); } }, e.skipped ? "Do it after all" : "Skip exercise"))] : []),
      h("button", { type: "button", class: "button button-main", onclick: () => {
        const was = over();
        close();
        if (alone && count !== e.sets.length) {
          setSetCount(e, count);
          delete e.own; // your own choice, also for next time
        }
        setTimes(sessions.live(), e, { rest, work }, Date.now(), noLimit(app));
        ringPart = undefined;
        const text = note.value.trim();
        if (text !== sessions.note(e.exercise)) saveNote(e, text);
        refresh();
        if (sessions.live()) saved(app, "Your change", () => { if (!was && over()) leave(app); });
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
  const called = h("h1", {});
  const above = h("div", {}, called, where);
  const middle = h("div", { class: "run-middle" });
  const high = h("div", { class: "running-actions run-controls" });
  const stopLink = h("button", { type: "button", class: "link", onclick: stop }, "Stop");
  touchRing(large.el, 0);
  const around = dialWith(large.el, addTime);
  const full = h("section", { class: "screen running run-full", "aria-label": "Full screen" }, above, around.el, middle, high, stopLink);
  // The name of the exercise. In the rest before another one that is the title, with its icon.
  function nameIt(e, next) {
    called.className = e.name.length > (next ? 22 : 26) ? "long-name" : "";
    called.replaceChildren(...(next ? [pictureOf(app, e), " "] : []), e.name);
    if (next) above.replaceChildren(where, called);
    else above.replaceChildren(called, where);
  }
  nameIt(entry);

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
    if (keyOf(live.run) === shown) addToRun(live, sign * stepOf(runAt(live, now)), now);
    draw();
    return keep(app, "Your change");
  }
  // One button. Only a pause makes it two, and what comes after "Done early" waits for Start. A set without a limit has nothing to pause: you say when it is done.
  function controls(now) {
    const { kind, paused, gone, side } = now;
    const timed = now.entry.count === "time";
    const make = (text, onclick, look = "") => button(text, `button ${look}`, text, onclick);
    if (isEndless(now)) return [make(entry.sides && side === 1 ? "Side done" : "Set done", act(endWork), "button-main")];
    if (now.wait) return [make("Start", () => weigh(app, [now.entry], act(startNext)), "button-main")];
    if (!paused) return [make("Pause", act(pauseRun, true))];
    const early = kind === "rest" || (kind === "work" && !(timed && gone < 1)); // a hold of no second has nothing to log
    return [...(early ? [make("Done early", act(kind === "rest" ? endRest : endWork))] : []),
      make("Continue", act((live, now) => { if (live.run.paused) resumeRun(live, now); }), "button-main")];
  }
  async function stop() {
    if (!isRunning()) return;
    stopRun(sessions.live(), Date.now());
    refresh();
    if (!over()) high.replaceChildren(...idle());
    stopLink.hidden = true;
    const there = glide(0);
    settle(title); // Back comes where Stop was
    saved(app, "Your change", async () => {
      await there;
      if (over()) leave(app);
    });
  }
  const loadAndCount = (e, set) => (e.count === "time" ? [loadWords(e, set), `${set.amount} s`].filter(Boolean).join(", ") : lastWords(e, [set]));
  function runWords(now) {
    const { entry: e, kind: part, set, side, open } = now;
    const timed = e.count === "time";
    const after = turnAfter(session(), e, set);
    const next = part === "ready" ? open ? `Then ${side === 2 ? "side 2" : "your set"}, no time limit` : `Then ${clock(workOf(e, set))} of ${timed ? "holding" : "work"}` : e.sides && side === 1 ? "Then switch sides"
      : !after ? (together ? "Last one" : "Last set") : after.seconds ? `Then rest ${clock(after.seconds)}` : "No rest";
    const big = timed ? loadWords(e, e.sets[set]) : lastWords(e, [e.sets[set]]);
    const other = together && part === "work" && after && !(e.sides && side === 1);
    return [...(big ? [h("p", { class: "big" }, big)] : []), ...(other ? [nextCard(after)] : [h("p", { class: "muted" }, next)])];
  }
  // What comes after this one, so you can get ready for it.
  function nextCard({ entry: e, set, gap, seconds }) {
    const pause = !seconds ? "right after this" : `after ${clock(seconds)} ${gap === "move" && !session().circuit ? "to move" : "rest"}`;
    return h("section", { class: "card", "aria-label": "Next" }, h("div", { class: "list-row list-plain" }, pictureOf(app, e), h("span", {}, `Next: ${e.name}`, h("span", { class: "muted" }, `${loadAndCount(e, e.sets[set])}, ${pause}`))));
  }
  // The set that was just done: change it if it went differently.
  function fixDone(e, i, name, label) {
    const set = e.sets[i];
    openWheels({ focus: (how) => requestAnimationFrame(() => middle.querySelector(`[data-name="${CSS.escape(label)}"]`)?.focus(how)) }, name, wheelsOf(e, set, together), (...values) => {
      correctSet(e, i, changeOf(e, values));
      changed();
    });
  }
  function doneCard(i) {
    const set = entry.sets[i];
    const wheels = wheelsOf(entry, set);
    if (!wheels.length) return [h("p", { class: "muted" }, `Set ${i + 1} done, ${lastWords(entry, [set])}`)];
    const name = `Set ${i + 1}`;
    return [h("section", { class: "card stack", "aria-label": name },
      h("div", { class: "row" }, h("h2", {}, `${name} done`), h("span", { class: "muted" }, entry.count === "time" ? "Tap to change." : "Did fewer? Tap to change.")),
      h("div", { class: "fields" }, ...wheels.map(({ label }) => {
        const text = label === "Reps" ? String(set.amount) : loadText(entry, set);
        return h("button", { type: "button", class: "field field-tile", "data-name": label, "aria-label": `${name}, ${label}, ${text}`, onclick: () => fixDone(entry, i, name, label) },
          h("span", { class: "muted" }, label), h("span", { class: "value" }, text));
      })))];
  }
  // The same for those that go together: the one just done, or in the rest of a superset all of that set.
  function doneRows({ entry: e, set, moving }, next) {
    const row = (one, i, name) => {
      const text = `${one.sets[i].amount} ${one.count === "time" ? "s" : one.sets[i].amount === 1 ? "rep" : "reps"}`;
      return h("div", { class: "number-row" }, h("span", {}, name),
        h("button", { type: "button", class: "field", "data-name": one.id, "aria-label": `${one.name}, set ${i + 1}, ${text}`, onclick: () => fixDone(one, i, one.name, one.id) }, text));
    };
    const big = h("p", { class: "big" }, loadAndCount(next.entry, next.entry.sets[next.set]));
    const mates = kind === "superset" && !moving ? team().filter((one) => one.sets[set]?.at) : [];
    if (mates.length > 1) return [big, h("section", { class: `card numbers${mates.length > 2 ? " run-many" : ""}`, "aria-label": `Set ${set + 1}, done` },
      h("div", { class: "row" }, h("h2", {}, `Set ${set + 1} done`), h("span", { class: "muted" }, "Did fewer? Tap to change.")), ...mates.map((one) => row(one, set, one.name)))];
    return [big, ...(e.sets[set]?.at ? [h("section", { class: "card numbers", "aria-label": `${e.name}, done` }, row(e, set, `${e.name} done`))] : [])];
  }

  function draw() {
    drawRing?.();
    if (turned !== sideways() && size === 0) markSwipes();
    if (late && !body.querySelector(".list-lifted")) show();
    if (kind === "part") { // it can be its turn meanwhile
      const state = `${ticked(entry).length} of ${entry.sets.length}`;
      if (shown !== state) show();
      shown = state;
      return;
    }
    if (!isRunning()) {
      if (shown !== undefined) refresh();
      return;
    }
    const now = runAt(sessions.live(), Date.now());
    if (together) entry = now.entry;
    turn(large, now);
    around.show(canAdd(now) ? stepOf(now) : 0, now.moving ? "Time to move" : now.kind === "rest" ? "Rest" : entry.count === "time" ? "Hold" : "Work");
    const key = keyOf(now);
    if (key === shown) return;
    const first = shown === undefined;
    shown = key;
    const of = `of ${entry.sets.length}`;
    const resting = now.kind === "rest" || now.then === "rest";
    const next = resting && nextTurn(session(), entry);
    const side = entry.sides ? `, side ${now.side} of 2` : "";
    if (together) {
      const [round, rounds] = roundOf(session(), entry);
      const place = team().filter((e) => !e.skipped);
      const what = kind === "circuit" ? "round" : "set";
      where.textContent = resting ? `Next, ${what} ${round} of ${rounds}` : kind === "circuit" ? `Round ${round} of ${rounds}, exercise ${place.indexOf(entry) + 1} of ${place.length}${side}` : `Superset, set ${round} of ${rounds}${side}`;
      nameIt(resting ? next.entry : entry, resting);
    } else where.textContent = resting ? `Next: set ${nextSet(entry) + 1} ${of}` : `Set ${now.set + 1} ${of}${side}`;
    if (!first) spoken.textContent = `${now.paused ? "Paused" : face(now).above}. ${together ? `${called.textContent.trim()}. ` : ""}${where.textContent}`;
    middle.replaceChildren(...(resting ? (together ? doneRows(now, next) : doneCard(now.set)) : runWords(now.wait ? { ...now, kind: "work" } : now)));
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
  const calm = () => sideways() || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tabs = document.querySelector(".tabs");

  function fromStart() {
    red = h("span", { class: "run-start", "aria-hidden": "true" }, startWord);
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
      history.replaceState(null, "", size ? `${base}/run` : base);
      if (size) scrollToTop();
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
      red.firstChild.data = early ? startWord : "";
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
  let turned = false;
  function markSwipes() {
    turned = sideways();
    const on = isRunning() && !turned;
    const fits = document.documentElement.scrollHeight <= innerHeight;
    for (const el of [title, body]) el.classList.toggle("swipes", on && fits);
    for (const el of [ringPart, low]) el?.classList.toggle("swipes", on);
  }
  let quiet = 0; // until when a tap is the end of a swipe
  for (const el of [title, body, full]) {
    let from;
    el.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button || !isRunning() || (el !== full && !e.target.closest(".swipes")) || e.target.closest(".run-many")) return;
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

// "seconds": also how long a hold is, where the ring doesn't set it.
const wheelsOf = (entry, set, seconds = false) => {
  const load = loadKind(entry);
  return [
    ...(load === "none" ? [] : [load === "kg" ? { kind: "kg", label: "Kg", value: set.kg ?? 20 } : { kind: "load", label: "BW", value: { kg: set.kg, band: set.band } }]),
    ...(entry.count !== "time" ? [{ kind: "count", label: "Reps", value: set.amount }] : seconds ? [{ kind: "hold", label: "Seconds", value: set.amount }] : []),
  ];
};
function changeOf(entry, [...values]) {
  const load = loadKind(entry);
  const change = load === "none" ? {} : load === "kg" ? { kg: values.shift() } : { ...values.shift() };
  if (values.length) change.amount = values.shift();
  return change;
}

const isEndless = ({ kind, open }) => kind === "work" && open;
// What the ring says while an exercise runs by itself.
const face = (now) => (now.wait ? waitingFace(now) : isEndless(now) ? { left: 1, done: 1, above: "Work", time: longClock(Math.max(0, Math.floor(now.gone))), below: "no limit" } : timedFace(now));
const timedFace = ({ entry, kind, side, paused, left, length, moving }) => ({ left: length ? left / length : 0, time: clock(Math.ceil(left)), below: paused ? "Paused" : `of ${clock(length)}`,
  above: kind === "rest" ? (moving ? "Move" : "Rest") : kind === "work" ? (entry.count === "time" ? "Hold" : "Work") : side === 2 ? "Switch sides" : "Get ready" });
// What comes after "Done early" shows its time and waits.
function waitingFace({ entry, set, then, open, pause, moving }) {
  const rest = then === "rest";
  return { left: 1, above: rest ? (moving ? "Move" : "Rest") : entry.count === "time" ? "Hold" : "Work", time: rest ? clock(pause) : open ? "0:00" : clock(workOf(entry, set)), below: "Next" };
}
function turn(dial, now) {
  dial.el.classList.toggle("ring-rest", now.kind !== "work");
  dial.el.classList.toggle("ring-full", Boolean(isEndless(now) || now.wait));
  dial.el.classList.toggle("ring-paused", Boolean(now.paused));
  dial.show(face(now));
}
const keyOf = ({ entry, kind, set, side, paused, wait, then }) => `${entry.id ?? entry} ${kind} ${set} ${side} ${Boolean(paused)} ${Boolean(wait)} ${then}`;

// The last set is done. Away from the full screen first: if saving fails, you are not stuck there.
async function ended(app, entry) {
  const live = app.sessions.live();
  const sheet = document.querySelector("dialog[open]");
  if (sheet) { // finish that first: you may be adding a set
    app.sessions.save().catch(() => {}); // checked below
    await new Promise((resolve) => sheet.addEventListener("close", () => setTimeout(resolve), { once: true }));
    if (app.sessions.live() !== live) return;
  }
  if (location.hash.endsWith("/run")) await arrive(app, live.circuit ? NOW : at(entry));
  saved(app, `Set ${entry.sets.length}`, () => {
    if (!nextTurn(live, entry) && [NOW, ...teamOf(live, entry).map((e) => at(e))].includes(location.hash)) leave(app); // otherwise you are busy with something else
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
    const what = run ? `${run.entry.id} ${run.kind} ${run.set} ${run.side} ${Boolean(run.wait)}` : resting ? "rest" : undefined;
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
    let swapped;
    if (exercise.id !== entry.exercise) {
      const live = sessions.live();
      const now = Date.now();
      if (live?.run) moveRun(live, now);
      const alone = teamOf(sessions.current(), entry).length < 2;
      const turn = live?.run?.entry === entry.id && live.run.kind !== "rest" && live.run.then !== "rest"; // the others go on
      if (alone && live?.run?.entry === entry.id) stopRun(live, now);
      const { program, workout } = sessions.current();
      const own = sessions.swap(entry, exercise, app.programs.get(program)?.workouts.find((w) => w.id === workout)?.exercises);
      if (!alone && own && turn) takeOver(live, own, now);
      else if (live?.run) fitRun(live, now);
      if (!alone && own) swapped = own;
    }
    clearSearch();
    await arrive(app, list);
    keep(app, "The swap");
    if (swapped) weigh(app, [swapped]);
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
  const workout = { ...newWorkout(into), circuit: session.circuit, exercises: session.exercises.filter((e) => e.sets.length).map((e) => (
    { ...asPlan(e), id: crypto.randomUUID(), exercise: e.exercise, sets: e.planned.goals.slice(0, e.planned.here) })) };
  tidy(workout.exercises);
  for (const { superset, items } of partsOf(workout.exercises)) if (superset) share(items, (plan, n) => { plan.sets = setCount(plan.sets, n); }, { sets: Math.max(...items.map((plan) => plan.sets.length)) });
  const address = `#program/edit/${into.id}`;
  if (program) draft(`${address}/${workout.id}`, () => ({ workout, back: "#program" }));
  else draft(address, () => ({ program: { ...into, workouts: [{ ...workout, name: session.name }] }, back: "#program" }));
  location.hash = program ? `${address}/${workout.id}` : address;
}
