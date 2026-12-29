import { openData } from "./data.mjs";
import { keepOffline, useNewVersion, watchForNewVersion } from "./offline.mjs";
import { loadExercises } from "./exercises.mjs";
import { dropEveryDraft, keepDrafts, updateDrafts } from "./drafts.mjs";
import { loadPrograms } from "./programs.mjs";
import { programScreen } from "./screens/program.mjs";
import { clearLeftovers } from "./backup.mjs";
import { loadHabits } from "./habits.mjs";
import { habitScreen } from "./screens/habit.mjs";
import { loadTimers } from "./timers.mjs";
import { timerScreen, watchTimer } from "./screens/timer.mjs";
import { watch, workoutScreen } from "./screens/workout.mjs";
import { loadSessions } from "./sessions.mjs";
import { loadSettings } from "./settings.mjs";
import { h } from "./ui.mjs";

// The part before the slash is the tab that lights up. Each finds its own way from there.
const TABS = { workout: workoutScreen, timer: timerScreen, habit: habitScreen, program: programScreen };
// The color at the top of its first screen. Not blue: that means selected.
const TONES = { workout: "tone-coral", timer: "tone-orange", habit: "tone-green", program: "tone-purple" };
const VIEWS = ["week", "month", "year"]; // of the calendar: still the first screen of Habit
const main = document.getElementById("screen");

function start(app) {
  const tabs = document.querySelector(".tabs");
  function show() {
    const [first, ...rest] = location.hash.slice(1).split("/");
    const name = Object.hasOwn(TABS, first) ? first : "workout";
    const parts = TABS[name](app, name === first ? rest : []);
    if (typeof parts === "string") return location.replace(parts); // that address has nothing to show (any more)
    for (const tab of document.querySelectorAll(".tabs a")) {
      if (tab.hash === `#${name}`) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    main.replaceChildren(...parts);
    const opens = !parts.running && !parts.grown && (!rest[0] || name !== first || (name === "habit" && VIEWS.includes(rest[0])));
    main.classList.remove(...Object.values(TONES));
    main.classList.toggle("tab-top", opens);
    if (opens) main.classList.add(TONES[name]);
    main.classList.toggle("running", Boolean(parts.running)); // full screen, without the tabs
    for (const el of [tabs, ...tabs.children]) el.style.opacity = "";
    app.grown(Boolean(parts.grown));
    tabs.hidden = Boolean(parts.running || parts.grown);
    app.came = location.hash || "#workout"; // where the next screen was opened from
    keepDrafts();
    scrollTo(0, 0);
  }
  // So a screen reader says where you are.
  function toTitle() {
    const title = main.querySelector("h1");
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }
  app.toTitle = toTitle;
  // An exercise that fills the whole screen, without the tabs.
  app.grown = (on) => {
    main.classList.toggle("grown", on);
    tabs.hidden = on;
  };
  app.go = (address) => {
    if (location.hash !== address) return location.replace(address);
    show();
    if (!document.activeElement || document.activeElement === document.body) toTitle(); // what you tapped is gone
  };
  addEventListener("hashchange", () => {
    for (const sheet of document.querySelectorAll("dialog[open]")) sheet.close(); // it belonged to the screen before
    show();
    toTitle();
  });
  // The phone closed Kraft while a timer ran: straight back to it.
  if (!location.hash && app.timers.run()) history.replaceState(null, "", "#timer/now");
  show();
  new BroadcastChannel("kraft").onmessage = () => { dropEveryDraft(); location.reload(); }; // another opened copy restored a backup: this one is out of date
  watch(app);
  watchTimer(app);
  // Only from the first screen of a tab: deeper in, you may be half-way through something, such as correcting a workout or picking a backup.
  watchForNewVersion(() => Boolean(location.hash.includes("/") || app.sessions.live() || app.timers.run() || document.querySelector("dialog[open]")));
  if (sessionStorage.getItem("kraft-restored")) {
    sessionStorage.removeItem("kraft-restored");
    toTitle();
    const spoken = h("p", { class: "spoken", role: "status" });
    document.body.append(spoken);
    setTimeout(() => { spoken.textContent = "The backup is restored"; }, 600); // a screen reader only reads what changes
  }
}

function cannotOpen(error) {
  const why = {
    VersionError: "Your data is safe. It was saved by a newer version of Kraft. Try again to update. If that doesn't help, close Kraft and open it again.",
    BlockedError: "Your data is safe. Kraft is open somewhere else. Close it there, then try again.",
  }[error?.name] ?? "Your data is safe. Try again, or close Kraft and open it again.";
  main.replaceChildren(
    h("h1", {}, "Kraft"),
    h("section", { class: "card empty", role: "alert" },
      h("h2", {}, "Your data can't be opened"),
      h("p", { class: "muted" }, why)),
    h("button", { type: "button", class: "button button-main", onclick: () => location.reload() }, "Try again"));
}

await useNewVersion();
try {
  const data = openData();
  const settings = await loadSettings(data);
  const exercises = await loadExercises(data);
  updateDrafts((id) => exercises.get(id).count === "time");
  start({ data, settings, exercises, habits: await loadHabits(data), programs: await loadPrograms(data, settings), timers: await loadTimers(data), sessions: await loadSessions(data, exercises, settings) });
  clearLeftovers();
  navigator.storage?.persist?.(); // asks the phone to never clear the data by itself
} catch (error) {
  cannotOpen(error);
}
keepOffline();
