// The Habit tab: days trained, body weight, daily ticks, and progress for each exercise.
//
// Addresses, all after "habit":
//   nothing, week, year          the calendar
//   week/D, month/D              an earlier one
//   day/D                        one day
//   day/D/fix/S                  correcting a workout of that day
//   day/D/add, day/D/add/P/W     a workout you forgot to log
//     .../swap/X, .../more, .../add-to/S   in both: swapping an exercise, adding one, and adding one to a superset, each with the
//                              screens to find it under it
//   weight, exercises, exercise/X, settings
import { CATEGORIES, search } from "../exercises.mjs";
import { barsOf, blanksBefore, dateOf, exercisesDone, hours, isDay, lineOf, monthOf, monthStart, proteinGoal, timesOf, totals, weekOf, weightIn, yearDots } from "../habits.mjs";
import { linkedCards, linking } from "../linking.mjs";
import { numberRow, openWheels } from "../picker.mjs";
import { longClock, minutes, sizeOf, some } from "../programs.mjs";
import { bestOf, dayOf, gain, lastWords, loadKind, loadText } from "../sessions.mjs";
import { whileShown } from "../signals.mjs";
import { join, partsOf, tidy } from "../supersets.mjs";
import { ask, chevron, choice, dayText, figure, h, heading, linked, linkRow, notSaved, pictureOf, sheetOf, svg } from "../ui.mjs";
import { arrive, clearSearch, finding, swapList } from "./exercises.mjs";
import { settings } from "./settings.mjs";
import { scrollToTop } from "../upright.mjs";

const TAB = "#habit";
const FIRST_KG = 75; // where the wheel starts before the first weigh-in
const BARS = 7;

const today = () => dayOf(Date.now());
const textOf = (day) => dayText(dateOf(day));
// "21 to 27 December", "30 Nov to 6 Dec", "29 Dec 2025 to 4 Jan"
function weekName(first, last) {
  if (first.slice(0, 7) === last.slice(0, 7)) return `${dateOf(first).getDate()} to ${textOf(last)}`;
  const [from, to] = [first, last].map((d) => `${dateOf(d).getDate()} ${monthName(d, "short").slice(0, 3)}`);
  const [a, b] = [first.slice(0, 4), last.slice(0, 4)];
  const now = today().slice(0, 4);
  return `${from}${a !== b && a !== now ? ` ${a}` : ""} to ${to}${b !== now ? ` ${b}` : ""}`;
}
const monthName = (day, how = "long") => dateOf(day).toLocaleDateString("en-GB", { month: how });
const stat = (name, value, look = "") => h("div", { class: "card stat" }, h("p", { class: "muted" }, name), h("p", { class: `big ${look}` }, value));

let calendar = TAB; // the calendar you came from: Back leads there
let typed = "";
let fixing; // a workout being corrected or added stays while you look at something else

export function habitScreen(app, [first, ...rest]) {
  if (!first) return main(app, "month");
  if (["week", "month", "year"].includes(first)) return main(app, first, isDay(rest[0]) ? rest[0] : undefined);
  if (first === "settings") return settings(app, rest);
  if (first === "weight") return app.habits.weight() ? weightScreen(app) : TAB;
  if (first === "exercises") return allExercises(app);
  if (first === "exercise") return progress(app, rest.join("/"));
  if (first === "day" && isDay(rest[0]) && rest[0] <= today()) return dayScreens(app, rest);
  return TAB;
}

// The main screen

function main(app, view, from) {
  const day = today();
  const home = view === "month" ? TAB : `${TAB}/${view}`;
  const startOf = (d) => (view === "week" ? weekOf(d)[0] : view === "month" ? monthStart(d) : monthStart(d, 11));
  const now = startOf(day);
  let shown = from && view !== "year" && from <= day ? startOf(from) : now;

  const title = h("h2", { "aria-live": "polite" });
  const sums = h("section", { class: "tiles", "aria-label": "Totals" });
  const picture = h("div", {});
  const move = (by) => {
    const at = dateOf(shown);
    shown = view === "week" ? dayOf(new Date(at.getFullYear(), at.getMonth(), at.getDate() + 7 * by)) : monthStart(shown, -by);
    draw();
    history.replaceState(null, "", calendar); // no new step, so the screen doesn't jump
    app.came = calendar;
    if (later.disabled && by > 0) earlier.focus({ preventScroll: true });
  };
  const arrow = (by, look, name) => h("button", { type: "button", class: "arrow", "aria-label": name, onclick: () => move(by) }, h("span", { class: `icon ${look}` }));
  const earlier = arrow(-1, "icon-chevron-left", `Earlier ${view}`);
  const later = arrow(1, "icon-chevron-right", `Later ${view}`);

  function draw() {
    const list = view === "week" ? weekOf(shown) : view === "month" ? monthOf(shown) : [];
    calendar = shown === now ? home : `${TAB}/${view}/${shown}`; // Back from a day leads here
    later.disabled = shown === now;
    title.textContent = view === "year" ? "Last 12 months" : view === "week" ? (shown === now ? "This week" : weekName(list[0], list.at(-1)))
      : `${monthName(shown)}${shown.slice(0, 4) === day.slice(0, 4) ? "" : ` ${shown.slice(0, 4)}`}`;
    const sum = totals(app.sessions.done(), shown, list.length && list.at(-1) < day ? list.at(-1) : day);
    sums.replaceChildren(stat("Workouts", String(sum.workouts)), stat("Time", hours(sum.minutes)));
    picture.replaceChildren(view === "year" ? year(app, day) : days(app, list, day));
  }
  draw();

  const views = { week: "Week", month: "Month", year: "Year" };
  const top = h("div", { class: "row" }, h("h1", {}, "Habit"), h("div", { class: "segment", role: "group", "aria-label": "Calendar view" },
    ...Object.entries(views).map(([id, name]) => h("a", { href: id === "month" ? TAB : `${TAB}/${id}`, ...(id === view ? { "aria-current": "page" } : {}) }, name))));
  // Left open overnight: the ticks and the calendar move on to the new day.
  whileShown(top, () => { if (today() !== day && !document.querySelector("dialog[open]")) app.go(location.hash); });
  return [
    top, sums,
    h("section", { class: `card${view === "year" ? " stack" : ""}` },
      view === "year" ? title : h("div", { class: "row calendar-head" }, title, h("div", { class: "arrows" }, earlier, later)), picture),
    weightCard(app, view === "year" ? now : monthStart(day), view === "year" ? "Last 12 months" : monthName(day), day),
    ...topThree(app),
    h("section", { class: "card", "aria-label": "Settings" }, linkRow("Settings and backup", `${TAB}/settings`)),
  ];
}

function days(app, list, now) {
  const { days: trained } = totals(app.sessions.done(), list[0], list.at(-1));
  return h("div", { class: "calendar" },
    ...["M", "T", "W", "T", "F", "S", "S"].map((d) => h("span", { class: "muted", "aria-hidden": "true" }, d)),
    ...Array.from({ length: blanksBefore(list[0]) }, () => h("span", {})),
    ...list.map((day) => {
      const number = h("span", {}, String(dateOf(day).getDate()));
      if (day > now) return h("span", { class: "day" }, number); // nothing to see there yet
      return h("a", { class: "day", href: `${TAB}/day/${day}`, "aria-label": `${textOf(day)}${trained.has(day) ? ", trained" : ""}`,
        ...(trained.has(day) ? { "data-done": "" } : {}), ...(day === now ? { "aria-current": "date" } : {}) }, number);
    }));
}

function year(app, now) {
  const { days: trained } = totals(app.sessions.done(), monthStart(now, 11), now);
  const { names, dots } = yearDots(now, trained);
  const path = (list) => list.map((d) => `M${d.x.toFixed(1)} ${d.y}h.01`).join("");
  return svg("svg", { class: "dots", viewBox: "0 0 360 202", role: "img", "aria-label": `Trained on ${some(trained.size, "day")} in the last 12 months` },
    ...names.map(({ day, x, y }) => svg("text", { x, y }, monthName(day, "short").slice(0, 3))),
    svg("path", { d: path(dots.filter((d) => !d.on)) }), svg("path", { class: "on", d: path(dots.filter((d) => d.on)) }));
}

// Weight and ticks

const signed = (kg) => (kg ? `${kg > 0 ? "+" : "−"}${Math.abs(kg).toFixed(1)} kg` : "Same");
const kgText = (kg) => `${kg.toFixed(1)} kg`;

function chart(points, height, edge, period) {
  const at = lineOf(points, 320, height, edge);
  return svg("svg", { class: "line-chart", viewBox: `0 0 320 ${height}`, role: "img", "aria-label": `Weight, ${period}, from ${points[0].kg.toFixed(1)} to ${kgText(points.at(-1).kg)}` },
    svg("path", { d: `M${at.map((p) => `${p.x} ${p.y}`).join("L")}` }), svg("circle", { cx: at.at(-1).x, cy: at.at(-1).y, r: 4 }));
}

// Opens the wheel, saves, and then draws the new number. "find" gives the button to come back to.
function weigh(app, day, title, start, find, drawn) {
  async function save(kg) {
    try {
      await app.habits.setWeight(day, kg);
      const lost = !document.activeElement || document.activeElement === document.body || document.activeElement === find();
      drawn();
      if (lost) find()?.focus({ preventScroll: true }); // it was drawn again
    } catch (error) {
      notSaved("Your weight", error, () => save(kg));
    }
  }
  openWheels({ focus: (how) => requestAnimationFrame(() => find()?.focus(how)) }, title, [{ kind: "bodyweight", label: "Kg", value: start }], save, "Save");
}
function weighButton(app, find, drawn) {
  return h("button", { type: "button", class: "button button-main", "data-name": "weigh",
    onclick: () => weigh(app, today(), "Weight today", app.habits.weight()?.kg ?? FIRST_KG, find, drawn) }, "Add today's weight");
}

function weightCard(app, from, period, day) {
  const card = h("section", { class: "card" });
  function show() {
    const latest = app.habits.weight();
    const { points, change } = weightIn(app.habits.weights(), from, day);
    card.classList.toggle("stack", !latest);
    card.replaceChildren(
      ...(latest ? [
        h("div", { class: "row" }, h("h2", {}, "Weight"), h("span", { class: "muted" }, points.length ? period : textOf(latest.date))),
        h("div", { class: "row" }, h("span", { class: "big" }, kgText(latest.kg)), ...(change === undefined ? [] : [h("span", { class: change ? "good" : "muted" }, signed(change))])),
        ...(points.length > 1 ? [chart(points, 70, 8, period)] : []),
      ] : [h("div", {}, h("h2", {}, "Weight"), h("p", { class: "muted" }, "Add it now and then to see a line here."))]),
      weighButton(app, () => card.querySelector("[data-name=weigh]"), show),
      ticks(app, day, "Taken today"),
      ...(latest ? [linkRow("All weights", `${TAB}/weight`)] : []));
  }
  show();
  return card;
}

function ticks(app, day, label) {
  const { habits } = app;
  const kg = habits.weight(day)?.kg;
  const tick = (name, title, below) => {
    const show = () => el.setAttribute("aria-pressed", habits.ticked(day, name));
    async function save(on) {
      const saving = habits.tick(day, name, on);
      show();
      try {
        await saving;
      } catch (error) {
        show();
        notSaved(title, error, () => save(on));
      }
    }
    const el = h("button", { type: "button", class: "tick", onclick: () => save(!habits.ticked(day, name)) },
      h("span", {}, title, h("span", { class: "muted" }, below)), h("span", { class: "dot" }));
    show();
    return el;
  };
  return h("div", { class: "ticks", role: "group", "aria-label": label }, tick("creatine", "Creatine", "3–5 g"),
    tick("protein", "Protein", kg ? `${proteinGoal(kg, app.settings.get("protein"))} g` : "Goal from weight"));
}

function weightScreen(app) {
  const day = today();
  const periods = { Month: [0, `In ${monthName(day)}`], "3 months": [2, "In 3 months"], Year: [11, "In 12 months"] };
  let on = "Month";
  const body = h("div", { class: "results" });
  const find = (name) => () => body.querySelector(`[data-name="${name}"]`);
  function show() {
    const [back, name] = periods[on];
    const all = app.habits.weights();
    const { points, change } = weightIn(all, monthStart(day, back), day);
    body.replaceChildren(
      h("section", { class: "tiles", "aria-label": "Totals" }, stat("Latest", kgText(all.at(-1).kg)), change === undefined ? (all.length === 1 ? stat("Weighed", "Once") : stat(name, "Not yet")) : stat(name, signed(change), change ? "good" : "")),
      ...(points.length > 1 ? [h("section", { class: "card" }, chart(points, 150, 10, on === "Month" ? monthName(day) : `last ${on === "Year" ? "12 months" : on}`),
        h("div", { class: "row muted" }, h("span", {}, textOf(points[0].date)), h("span", {}, textOf(points.at(-1).date))))] : []),
      weighButton(app, find("weigh"), show),
      h("h2", {}, "All weights"),
      h("section", { class: "card", "aria-label": "All weights, tap one to correct it" }, ...all.toReversed().map(({ date, kg }) =>
        h("button", { type: "button", class: "list-row", "data-name": date, onclick: () => weigh(app, date, textOf(date), kg, find(date), show) },
          h("span", {}, textOf(date)), h("span", { class: "value" }, kgText(kg)), chevron()))));
  }
  show();
  return [heading("Weight", "Back", calendar), choice("Period", Object.fromEntries(Object.keys(periods).map((p) => [p, p])), on, (p) => { on = p; show(); }), body];
}

// Exercises

// An exercise with its best, as it is called now.
const nameOf = ({ exercises: list }, { exercise: id, name }) => (list.has(id) ? list.get(id).name : name);
const topOf = (times) => bestOf(times.map((t) => t.best), times.at(-1).entry.count === "time");
function exerciseRow(app, { id, times }) {
  const { entry } = times.at(-1);
  const { best, entry: how } = times.find((t) => t.best === topOf(times));
  return h("a", { class: "list-row", href: `${TAB}/exercise/${id}` }, pictureOf(app, entry),
    h("span", {}, nameOf(app, entry), h("span", { class: "muted" }, lastWords(how, [best]))), chevron());
}
function topThree(app) {
  const all = exercisesDone(app.sessions.done());
  if (!all.length) return [h("section", { class: "card" }, h("h2", {}, "Exercises"), h("p", { class: "muted" }, "Your progress shows up here after the first workout."))];
  return [h("h2", {}, "Exercises"), h("section", { class: "card", "aria-label": "Exercises" }, ...all.slice(0, 3).map((e) => exerciseRow(app, e)),
    linked("All exercises", `${all.length} with progress`, `${TAB}/exercises`))];
}

function allExercises(app) {
  const all = exercisesDone(app.sessions.done());
  if (!all.length) return TAB;
  const box = h("input", { class: "field field-text", type: "search", name: "search", autocomplete: "off", placeholder: "Name of exercise", maxlength: "100", value: typed });
  const found = h("div", { class: "results" });
  const known = all.map((e) => ({ ...e, name: nameOf(app, e.times.at(-1).entry), category: e.times.at(-1).entry.category }));
  function show() {
    typed = box.value;
    const list = typed.trim() ? search(known, typed.trim()) : known;
    found.replaceChildren(...(list.length ? Object.entries(CATEGORIES).flatMap(([id, name]) => {
      const rows = list.filter((e) => e.category === id);
      return rows.length ? [h("h2", {}, name), h("section", { class: "card", "aria-label": name }, ...rows.map((e) => exerciseRow(app, e)))] : [];
    }) : [h("section", { class: "card empty" }, h("h2", {}, "No match"), h("p", { class: "muted" }, "Only exercises you have done show up here."))]));
  }
  box.addEventListener("input", show);
  box.addEventListener("keydown", (e) => { if (e.key === "Enter") box.blur(); });
  show();
  const top = heading("Exercises", "Back", calendar);
  top.querySelector(".link").addEventListener("click", () => { typed = ""; });
  return [top, h("label", { class: "label" }, h("span", { class: "muted" }, "Search"), box), found];
}

let listed; // whether the open exercise was found in the list of all of them
function progress(app, id) {
  const times = timesOf(app.sessions.done(), id);
  if (!times.length) return TAB;
  if (app.came !== location.hash) listed = app.came === `${TAB}/exercises`;
  const { entry } = times.at(-1);
  const best = topOf(times);
  const { title, unit, bars } = barsOf(times);
  const shown = bars.slice(-BARS);
  const first = times[0];
  const gained = best !== first.best;
  const thisYear = first.day.slice(0, 4) === today().slice(0, 4);
  const short = best.band ? `${best.band} mm band` : unit === "kg" ? `${best.kg ?? 0} kg` : unit === "added kg" && best.kg ? `+${best.kg} kg` : `${best.amount} ${unit === "seconds" ? "s" : best.amount === 1 ? "rep" : "reps"}`;
  const since = thisYear ? monthName(first.day) : `${monthName(first.day, "short")} ${first.day.slice(0, 4)}`;
  return [
    heading(nameOf(app, entry), "Back", listed ? `${TAB}/exercises` : calendar),
    h("section", { class: "tiles", "aria-label": "Totals" }, stat("Best", short),
      times.length > 1 ? (gained ? stat(`Since ${since}`, gain(entry, best, first.best).replace("Thinner band", "Thinner"), "good") : stat(`Since ${since}`, "Same")) : stat("Done", "Once")),
    ...(times.length > 1 ? [h("section", { class: "card" }, h("h2", {}, title),
      h("div", { class: "bars", role: "img", "aria-label": `${title}: ${shown.map((b) => b.text).join(", ")}` }, ...shown.map(({ part, text }) => {
        const bar = h("i");
        bar.style.setProperty("--height", `${Math.round(part * 100)}%`);
        return h("div", {}, bar, h("span", { class: "muted" }, text));
      })),
      h("div", { class: "row muted" }, h("span", {}, textOf(times.at(-shown.length).day)), h("span", {}, textOf(times.at(-1).day))))] : []),
    h("section", { class: "card", "aria-label": "Every time" }, ...times.toReversed().map((t) =>
      h("div", { class: "list-row list-plain" }, h("span", {}, textOf(t.day)), h("span", { class: "muted" }, t.words)))),
  ];
}

// One day

function dayScreens(app, [day, what, ...rest]) {
  if (what === "fix") return fix(app, day, rest);
  if (what === "add") return rest.length ? add(app, day, rest) : pick(app, day);
  return oneDay(app, day);
}

const most = (items) => Math.max(...items.map((e) => e.sets.length));
const lengthOf = (s) => hours(Math.max(1, Math.round((s.end - s.start) / 60e3)));
// What was done, with those of a superset together.
function doneCards(app, s) {
  const did = s.exercises.filter((e) => e.sets.length).map((e) => ({ ...e }));
  tidy(did);
  const row = (e) => h("div", { class: "list-row list-plain" }, pictureOf(app, e), h("span", {}, nameOf(app, e), h("span", { class: "muted" }, lastWords(e))));
  if (!did.some((e) => e.superset)) return [h("section", { class: "card", "aria-label": `Exercises in ${s.name}` }, ...did.map(row))];
  return linkedCards(did, { toRow: row, top: (items) => h("p", { class: "list-row list-plain superset-top muted" }, `Superset, ${some(most(items), "set")}`) });
}
function oneDay(app, day) {
  const { sessions } = app;
  const here = `${TAB}/day/${day}`;
  const list = sessions.done().filter((s) => s.day === day);
  const live = sessions.live()?.day === day && sessions.live();
  async function remove(session) {
    try {
      await sessions.remove(session.id);
      if (location.hash === here) app.go(here);
    } catch (error) {
      notSaved(session.name, error, () => remove(session), "deleted");
    }
  }
  const about = (s) => (s.timer ? [
    h("div", { class: `tile tone-${s.tone ?? "green"}` }, h("strong", {}, s.name), h("small", {}, `${longClock(Math.round((s.end - s.start) / 1000))}, ${s.timer.short}`)),
    h("section", { class: "card", "aria-label": `Result of ${s.name}` }, ...s.timer.lines.map(([name, text]) => h("div", { class: "list-row list-plain" }, h("span", {}, name), h("span", { class: "muted" }, text)))),
  ] : [
    h("div", { class: `tile tone-${s.tone ?? "green"}` }, h("strong", {}, s.name), h("small", {}, s.circuit ? `Circuit, ${some(most(s.exercises), "round")}, ${lengthOf(s)}`
      : `${lengthOf(s)}, ${some(s.exercises.reduce((n, e) => n + e.sets.length, 0), "set")}`)),
    ...doneCards(app, s),
  ]);
  const change = (s) => [
    ...(s.timer ? [] : [h("a", { class: "button", href: `${here}/fix/${s.id}`, ...(list.length > 1 ? { "aria-label": `Correct workout, ${s.name}` } : {}) }, "Correct workout")]),
    h("button", { type: "button", class: "button button-danger", ...(list.length > 1 ? { "aria-label": `Delete ${s.name} from history` } : {}),
      onclick: () => ask(`Delete ${s.name}?`, s.timer ? `The result of ${textOf(day)} is removed from Habit. Your timers and favorites stay the same.` : `Its sets on ${textOf(day)} are removed from Habit and from your progress. Your program stays the same.`, "Delete from history", () => remove(s)) }, "Delete from history"),
  ];
  const taken = h("section", { class: "card" }, ticks(app, day, `Taken ${textOf(day)}`));
  const top = heading(textOf(day), "Back", calendar);
  const running = live ? [h("section", { class: "card empty" }, h("h2", {}, `${live.name} is under way`), h("p", { class: "muted" }, "It shows up here when it is finished.")),
    h("a", { class: "button", href: "#workout/now" }, "Go to workout")] : [];
  // A timer is no reason to keep a forgotten workout out.
  const forgot = !live && list.every((s) => s.timer) ? [h("a", { class: "button", href: `${here}/add` }, "Add a workout")] : [];
  if (list.length === 1) return [top, ...running, ...about(list[0]), taken, ...forgot, ...change(list[0])];
  if (list.length) return [top, ...running, ...list.flatMap((s) => [...about(s), ...change(s)]), taken, ...forgot];
  if (live) return [top, ...running, taken];
  return [
    top,
    h("section", { class: "card empty" }, h("h2", {}, "No workout this day"), h("p", { class: "muted" }, "Forgot to log one? Add it here.")),
    h("a", { class: "button", href: `${here}/add` }, "Add a workout"),
    taken,
  ];
}

// Which workout you forgot to log
function pick(app, day) {
  const { programs } = app;
  const here = `${TAB}/day/${day}`;
  const active = programs.active();
  const list = [active, ...programs.all().filter((p) => p !== active)].filter((p) => p?.workouts.length);
  return [
    heading("Add a workout", "Cancel", here),
    ...(list.length ? [h("p", { class: "muted" }, `Done on ${textOf(day)}. Pick which one.`)] : []),
    ...(list.length ? list.flatMap((p) => [h("h2", {}, p.name), h("section", { class: "card", "aria-label": p.name },
      ...p.workouts.map((w) => linked(w.name, sizeOf(w), `${here}/add/${p.id}/${w.id}`)))])
      : [h("section", { class: "card empty" }, h("h2", {}, "No workouts yet"), h("p", { class: "muted" }, "Create one in Program first.")), h("a", { class: "button button-main", href: "#program" }, "Go to Program")]),
  ];
}

function add(app, day, [programId, workoutId, ...more]) {
  const program = app.programs.get(programId);
  const workout = program?.workouts.find((w) => w.id === workoutId);
  if (!workout) return `${TAB}/day/${day}`;
  const last = app.sessions.done().findLast((s) => s.workout === workout.id);
  const long = last ? Math.max(1, Math.round((last.end - last.start) / 60e3)) : minutes(workout, app.exercises.get, app.settings.get("work"));
  return form(app, day, [`add/${program.id}/${workout.id}`, ...more], "Add workout", () => app.sessions.forgotten(program, workout, day, long, Date.now()), `For ${textOf(day)}, with the numbers from last time.`);
}
function fix(app, day, [id, ...more]) {
  const session = app.sessions.get(id);
  return session?.day === day && !session.timer ? form(app, day, [`fix/${id}`, ...more], "Save changes", () => structuredClone(session)) : `${TAB}/day/${day}`;
}

// A whole workout, for correcting it or adding it afterwards. "place" is its address, and what is open under it.
function form(app, day, [place, step, ...rest], yes, make, about = `Done on ${textOf(day)}. Tap a number to change it.`) {
  const back = `${TAB}/day/${day}`;
  const address = `${back}/${place}`;
  if (fixing?.address !== address) fixing = { address, session: make(), missed: new Map() };
  const { session } = fixing;
  if (step) return changing(app, session, address, day, [step, ...rest]);
  const problem = h("p", { class: "problem", role: "alert" });
  const top = heading(session.name, "Cancel", back);
  top.querySelector(".link").addEventListener("click", () => { fixing = undefined; });

  function missing() {
    if (session.exercises.every((e) => !e.sets.length)) return "Give at least one exercise a set.";
    const empty = session.exercises.find((e) => loadKind(e) === "kg" && e.sets.some((s) => s.kg === null));
    return empty ? `Set the weight of ${nameOf(app, empty)} first.` : "";
  }
  async function save() {
    problem.textContent = missing();
    if (problem.textContent) {
      const empty = [...document.querySelectorAll("main .set-row .field")].find((f) => f.textContent === "–" && !f.dataset.missed);
      if (!empty) return scrollToTop(document.body.scrollHeight);
      empty.scrollIntoView({ block: "center" });
      return empty.focus({ preventScroll: true });
    }
    button.disabled = true; // one tap, one workout
    tidy(session.exercises);
    try {
      await app.sessions.record(session);
      if (fixing?.session === session) fixing = undefined;
      if (location.hash === address) app.go(back);
    } catch (error) {
      button.disabled = false;
      notSaved(session.name, error, save); // also when you already went somewhere else
    }
  }
  const button = h("button", { type: "button", class: "button button-main", onclick: save }, yes);
  const cards = h("div", { class: "results" });
  const list = session.exercises;
  const { circuit } = session;
  const changed = () => { problem.textContent = ""; };
  const hint = h("p", { class: "muted" });
  const say = (text = list.length > 1 && !circuit ? "Hold an exercise to move it. Drop it on another to link them." : "") => { hint.textContent = text; hint.hidden = !text; };
  // Only what you did is logged, so linking never adds or takes away a set.
  const links = circuit ? undefined : linking(cards, { list, nameOf: (e) => nameOf(app, e), draw: show, changed, hint: say, fold: () => linkedCards(list, {
    toRow: (e) => h("div", { class: "list-row list-plain" }, pictureOf(app, e), h("span", {}, nameOf(app, e), h("span", { class: "muted" }, lastWords(e) || "No sets")), chevron()),
    side: (e) => [links.button(e)],
    top: (items, id) => h("p", { class: "list-row list-plain superset-top muted", "data-top": id }, `Superset, ${some(most(items), "set")}`),
    end: [h("div", { class: "list-row list-plain", "data-end": "" }, h("span", {}, "Add exercise"), h("span", { class: "icon icon-plus" }))],
  }) });
  const adding = (href, look = "") => h("a", { class: `list-row ${look}`, href, ...(look ? { "aria-label": "Add exercise to the superset" } : {}) }, h("span", {}, "Add exercise"), h("span", { class: "icon icon-plus" }));
  // One number of sets or rounds for all of them.
  const countRow = (items, label) => numberRow("sets", label, most(items), (count) => {
    // Who missed one keeps missing it, also when the number goes down and up again.
    const was = most(items);
    const { missed } = fixing;
    for (const e of items) if (e.sets.length < was) missed.set(e.id, Math.max(missed.get(e.id) ?? 0, e.sets.length));
    if (items.every((e) => missed.has(e.id))) for (const e of items) missed.delete(e.id);
    for (const e of items) resize(app, e, Math.min(count, missed.get(e.id) ?? count));
    for (const part of parts) part.show();
    changed();
  }, { steps: true });
  let parts;
  function show() {
    const word = circuit ? "round" : "set";
    parts = [];
    const partOf = (entry, team, link = []) => {
      const part = entryForm(app, entry, { changed: () => { changed(); for (const p of parts) p.show(); }, open: () => change(entry), team, word, link });
      parts.push(part);
      return part;
    };
    cards.replaceChildren(...(circuit ? list.map((e) => partOf(e, list).el) : partsOf(list).map(({ superset, items }) => (superset
      ? h("section", { class: "card superset", "aria-label": "Superset" }, h("h2", { "data-top": superset }, "Superset"), countRow(items, "Sets"), ...items.map((e) => partOf(e, items, [links.button(e, "join join-inline")]).el), adding(`${address}/add-to/${superset}`, "add-small"))
      : items.map((e) => partOf(e, undefined, [links.button(e, "join join-inline")]).el))).flat()),
    h("section", { class: "card", "aria-label": "More exercises", "data-end": "" }, adding(`${address}/more`)));
    say();
  }
  function change(entry) {
    const name = nameOf(app, entry);
    const find = () => cards.querySelector(`[data-id="${entry.id}"] .link`);
    const sheet = sheetOf({ "aria-label": `Change ${name}`, onclose: () => { sheet.remove(); find()?.focus({ preventScroll: true }); } },
      h("div", { class: "row" }, h("h2", {}, name), h("button", { type: "button", class: "link", onclick: () => sheet.close() }, "Cancel")),
      h("div", { class: "stack" },
        h("a", { class: "button", href: `${address}/swap/${entry.id}`, onclick: () => sheet.close() }, "Swap exercise"),
        // The last one stays: without it there is no workout. "Delete from history" is for that.
        ...(session.exercises.length > 1 ? [h("button", { type: "button", class: "button button-danger", onclick: remove }, "Remove exercise")] : [])));
    function remove() {
      const at = session.exercises.indexOf(entry);
      session.exercises.splice(at, 1);
      tidy(session.exercises);
      problem.textContent = "";
      show();
      sheet.close();
      cards.querySelectorAll("[data-id] .link")[Math.min(at, session.exercises.length - 1)].focus({ preventScroll: true });
    }
    document.body.append(sheet);
    sheet.showModal();
    sheet.focus();
  }
  show();
  const long = Math.max(1, Math.round((session.end - session.start) / 60e3));
  return [
    top,
    h("p", { class: "muted" }, about),
    h("section", { class: "card numbers" }, numberRow("length", "Time", long, (now) => { session.end = session.start + now * 60e3; }), ...(circuit ? [countRow(list, "Rounds")] : [])),
    cards, hint, ...(links ? [links.spoken] : []), problem, button,
  ];
}

// Swapping or adding an exercise in it. It is all kept with the rest, and saved with it.
function changing(app, session, address, day, [step, ...rest]) {
  const { sessions } = app;
  const plans = app.programs.get(session.program)?.workouts.find((w) => w.id === session.workout)?.exercises;
  const list = session.exercises;
  const chosen = async (entry, put) => {
    put(entry);
    const { id } = entry;
    clearSearch();
    await arrive(app, address);
    const card = document.querySelector(`main [data-id="${id}"]`);
    card?.scrollIntoView({ block: "center" });
    card?.querySelector(".link").focus({ preventScroll: true });
  };
  const inCircuit = session.circuit ? most(list) : 0;
  if (step === "more") return finding(app, `${address}/more`, address, rest, "Add exercise",
    (exercise) => chosen(sessions.pastEntry(session, exercise, undefined, plans, inCircuit), (own) => list.push(own)));
  if (step === "add-to") {
    const [superset, ...under] = rest;
    const mates = list.filter((e) => e.superset === superset);
    if (!superset || !mates.length) return address;
    return finding(app, `${address}/add-to/${superset}`, address, under, "Add exercise",
      (exercise) => chosen(sessions.pastEntry(session, exercise, undefined, plans, most(mates)), (own) => join(list, own, superset)));
  }
  const [id, deeper, ...far] = rest;
  const at = list.findIndex((e) => e.id === id);
  if (step !== "swap" || at < 0) return address;
  const old = list[at];
  const here = `${address}/swap/${id}`;
  const choose = (exercise) => (exercise.id === old.exercise ? app.go(address) : chosen(sessions.pastEntry(session, exercise, old, plans, old.superset ? most(list.filter((e) => e.superset === old.superset)) : inCircuit), (own) => list.splice(at, 1, own)));
  if (deeper === "add") return finding(app, `${here}/add`, here, far, `Swap ${nameOf(app, old)}`, choose);
  if (deeper) return here;
  return swapList(app, old, { back: address, here, choose, last: (e) => sessions.before(e), when: sessions.lastTime, about: `Only for ${textOf(day)}. Your program stays the same.` });
}

// Another number of sets, all done. New ones are like the last.
const taken = new WeakMap(); // the last one that went, in case you want it back
function resize(app, entry, count) {
  while (entry.sets.length > count) taken.set(entry, entry.sets.pop());
  while (entry.sets.length < count) entry.sets.push(anotherSet(app, entry));
}
function anotherSet(app, entry) {
  const load = loadKind(entry);
  const { goal, ...set } = entry.sets.at(-1) ?? taken.get(entry) ?? { kg: load === "bw" ? 0 : app.sessions.before(entry.exercise)?.sets.at(-1).kg ?? null, band: null, amount: entry.planned.goals.at(-1) };
  return { ...set, at: set.at ?? 1 };
}

// One exercise: { el, show }. With a "team" (its superset or circuit) the number of sets is theirs, and one it missed is a dash to fill in.
function entryForm(app, entry, { changed, open, team, word, link }) {
  const load = loadKind(entry);
  const timed = entry.count === "time";
  const name = nameOf(app, entry);
  const rows = h("div", {});
  const Word = `${word[0].toUpperCase()}${word.slice(1)}`;
  const headings = [Word, ...(load === "none" ? [] : [load === "kg" ? "Kg" : "BW"]), timed ? "Seconds" : "Reps"];
  const look = `set-row set-row-plain${load === "none" ? " set-row-one" : ""}`;

  function change(i) {
    const missed = i >= entry.sets.length;
    const set = missed ? anotherSet(app, entry) : entry.sets[i];
    const wheels = [
      ...(load === "none" ? [] : [load === "kg" ? { kind: "kg", label: "Kg", value: set.kg ?? 20 } : { kind: "load", label: "BW", value: { kg: set.kg, band: set.band } }]),
      { kind: timed ? "hold" : "count", label: timed ? "Seconds" : "Reps", value: set.amount },
    ];
    const at = document.activeElement?.dataset?.name;
    openWheels({ focus: (how) => requestAnimationFrame(() => (rows.querySelector(`[data-name="${at}"]`) ?? rows.querySelector(`[data-name="${i} 0"]`))?.focus(how)) }, `${name}, ${word} ${i + 1}`, wheels, (...values) => {
      const amount = values.pop();
      if (missed) {
        entry.sets.push(set);
        fixing?.missed.delete(entry.id);
      }
      if (load === "kg") for (const other of entry.sets) if (other === set || other.kg === null) other.kg = values[0]; // one weight fills all empty ones
      if (load === "bw") Object.assign(set, values[0]);
      if (amount !== set.amount) {
        set.amount = amount;
        delete set.goal;
      }
      changed();
      show();
    });
  }
  function show() {
    const all = team ? most(team) : entry.sets.length;
    const labels = headings.slice(1);
    rows.replaceChildren(...(all ? [h("div", { class: `${look} set-head muted`, "aria-hidden": "true" }, ...headings.map((text) => h("span", {}, text)))] : []),
      ...Array.from({ length: all }, (_, i) => {
        const set = entry.sets[i];
        const texts = set ? [...(load === "none" ? [] : [loadText(entry, set)]), String(set.amount)] : labels.map(() => "–");
        // The next missed one is filled in first.
        return h("div", { class: `${look} set-todo` }, h("span", {}, String(i + 1)), ...texts.map((text, n) =>
          h("button", { type: "button", class: "field", "data-name": `${i} ${n}`, ...(set ? {} : { "data-missed": "" }), "aria-label": `${name}, ${word} ${i + 1}, ${labels[n]}, ${set ? text : "not done"}`, onclick: () => change(set ? i : entry.sets.length) }, text)));
      }));
  }
  show();
  const called = h("h2", {}, name);
  const alone = !team || word === "round";
  const el = h(alone ? "section" : "div", { class: alone ? "card" : "entry", ...(alone ? { "aria-label": name } : { role: "group", "aria-label": name }), "data-id": entry.id },
    h("div", { class: "row entry-head" }, pictureOf(app, entry), h("div", {}, called, ...(entry.instead ? [h("p", { class: "muted" }, `Instead of ${entry.instead}`)] : [])),
      ...link, h("button", { type: "button", class: "link", "aria-label": `Change ${name}`, onclick: open }, "Change")),
    ...(team ? [] : [numberRow("sets", "Sets", entry.sets.length, (count) => {
      resize(app, entry, count);
      show();
      changed();
    }, { steps: true })]),
    rows);
  return { el, show };
}
