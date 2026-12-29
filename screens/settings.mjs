import { openWheels, KINDS } from "../picker.mjs";
import { agoText, countsOf, damagedIn, fileName, lastWorkout, lossOf, makeBackup, putBack, readBackup } from "../backup.mjs";
import { dropEveryDraft } from "../drafts.mjs";
import { runAt, stopRun, teamOf } from "../sessions.mjs";
import { findNewVersion, useNewVersion } from "../offline.mjs";
import { VERSION } from "../version.mjs";
import { ask, chevron, dayText, h, heading, notSaved, settingSwitch } from "../ui.mjs";

const HERE = "#habit/settings";
const SAFE = "Nothing on this phone has changed.";
let picked; // the file to restore from, read and checked, with what is on the phone now

export function settings(app, [first]) {
  if (first === "restore") return picked ? restore(app) : HERE;
  picked = undefined;
  const { settings: saved } = app;
  const last = h("p", { class: "muted", "aria-live": "polite" });
  const show = () => { last.textContent = saved.get("backup") ? `Last saved ${dayText(saved.get("backup"))}, ${agoText(saved.get("backup"), Date.now())}` : "Not saved yet"; };
  show();
  return [
    heading("Settings", "Back", "#habit"),
    h("section", { class: "card stack" },
      h("div", {}, h("h2", {}, "Backup"), last),
      h("button", { type: "button", class: "button button-main", onclick: () => saveBackup(app, show) }, "Save a backup"),
      ...pick(app, "Restore from a file"),
      h("p", { class: "muted" }, "Everything is stored only on this phone. A backup is a file you keep in Files or iCloud Drive.")),
    h("section", { class: "card stack" }, workSwitch(app),
      h("p", { class: "muted", id: "work-time" }, "Start runs all sets of an exercise: work, rest, work. Off: no time limit, you tap when a set is done.")),
    h("section", { class: "card" },
      settingSwitch("sounds", "Timer sounds", saved),
      settingSwitch("remind", "Remind me to back up", saved),
      proteinRow(saved)),
    versionCard(),
  ];
}

function versionCard() {
  const status = h("p", { class: "muted", "aria-live": "polite" });
  const button = h("button", { type: "button", class: "button" });
  const say = (words, name, onclick) => {
    status.textContent = words;
    button.hidden = !name;
    Object.assign(button, { textContent: name ?? "", onclick: onclick ?? null });
  };
  async function look() {
    say("Looking for a new version");
    const found = await findNewVersion(() => say("Downloading the new version. Leave Kraft open."));
    if (found === "ready") say("A new version is ready. Your workouts stay.", "Update now", update);
    else if (found === "latest") say("This is the latest version.");
    else if (found === "slow") say("The new version is still downloading. Leave Kraft open.", "Look again", look);
    else say("Can't look for a new version now. Check your internet.", "Look again", look);
  }
  async function update() {
    say("Updating");
    await useNewVersion(15_000); // starts Kraft again
    say("The update didn't start. Close Kraft completely and open it again.", "Try again", update);
  }
  look();
  return h("section", { class: "card stack", "aria-label": "Version" }, h("div", {}, h("div", { class: "row" }, h("h2", {}, "Version"), h("span", { class: "value" }, VERSION)), status), button);
}

// An exercise that runs meanwhile stops, and keeps the sets that are done.
function workSwitch(app) {
  const { sessions } = app;
  const keep = () => sessions.save().catch((error) => notSaved("Your workout", error, keep));
  const el = settingSwitch("work", "Work time", app.settings, () => {
    const live = sessions.live();
    const now = Date.now();
    if (!live?.run) return;
    if (teamOf(live, runAt(live, now).entry).some((e) => e.count !== "time" && e.work)) stopRun(live, now);
    else live.run.open = !app.settings.get("work"); // a hold goes on
    keep();
  });
  el.setAttribute("aria-describedby", "work-time");
  return el;
}

// Save

async function saveBackup(app, saved) {
  let made;
  let given = false;
  async function hand() {
    try {
      const now = made?.now ?? Date.now();
      made ??= { now, file: new File([await makeBackup(app.data, now)], fileName(now), { type: "application/json" }) };
      given ||= await giveFile(made.file);
      if (!given) return; // closed without saving
      await app.settings.set("backup", now);
      saved();
    } catch (error) {
      if (given) notSaved("The backup date", error, hand);
      else notSaved("The backup", error, hand); // with the file ready: the phone may refuse to open the sheet long after the tap
    }
  }
  await hand();
}
// Through the phone's share sheet, where "Save to Files" is. A PC downloads it.
async function giveFile(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (["AbortError", "InvalidStateError"].includes(error?.name)) return false; // closed, or a double tap: it is open already
      throw error;
    }
  }
  const href = URL.createObjectURL(file);
  h("a", { href, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 60e3);
  // Nothing tells whether a download worked.
  return new Promise((resolve) => { ask("Is the file saved?", `Look for ${file.name} in your downloads.`, "Yes, it's there", () => resolve(true), { look: "button-main", no: "No" }); });
}

// Restore

function pick(app, label, look = "") {
  const input = h("input", { type: "file", accept: ".json,application/json", hidden: "", "aria-label": "Backup file", onchange: () => {
    const [file] = input.files;
    input.value = ""; // the same file can be picked again
    if (file) read(file);
  } });
  async function read(file) {
    try {
      const found = await readBackup(await file.text());
      picked = found.problem ? found : { ...found, phone: await app.data.everything() };
    } catch (error) {
      return notSaved("The backup", error, () => read(file), "opened", SAFE);
    }
    if (!location.hash.startsWith(HERE)) picked = undefined; // a slow file, and you went on with something else
    else app.go(`${HERE}/restore`);
  }
  return [h("button", { type: "button", class: `button ${look}`, onclick: () => input.click() }, label), input];
}

const PROBLEMS = {
  damaged: ["This file can't be read", `It is damaged, or not a backup from this app. ${SAFE}`],
  newer: ["Update Kraft first", `This backup is from a newer version of Kraft. Open Kraft again with internet to update it, then pick the file once more. ${SAFE}`],
};
function restore(app) {
  const top = heading("Restore", "Cancel", HERE);
  if (picked.problem) {
    const [title, text] = PROBLEMS[picked.problem];
    return [top, h("section", { class: "card empty" }, h("h2", {}, title), h("p", { class: "muted" }, text)), ...(picked.problem === "newer"
      ? [h("button", { type: "button", class: "button button-main", onclick: () => location.reload() }, "Open again"), ...pick(app, "Pick another file")]
      : pick(app, "Pick another file", "button-main"))];
  }
  const backup = picked;
  const card = (title) => {
    const below = h("p", { class: "muted" });
    const el = h("section", { class: "card" }, h("h2", {}, title), below);
    return { el, show(text, all) {
      below.textContent = text;
      el.replaceChildren(...[...el.children].slice(0, 2), ...Object.entries(countsOf(all)).map(([name, count]) => h("div", { class: "list-row list-plain" }, h("span", {}, name), h("span", { class: "value" }, count))));
    } };
  };
  const there = card("In the backup");
  const here = card("On this phone now");
  const loss = h("p", { "aria-live": "polite" });
  function show() {
    const last = lastWorkout(backup.phone);
    here.show(last ? `Last workout ${dayText(last)}` : "No workouts yet", backup.phone);
    const text = lossOf(backup.phone, backup);
    const same = loss.textContent === text;
    if (!same) loss.textContent = text;
    return same;
  }
  // The phone as it is now: something may have been saved since the file was picked. False when that changes what you'd lose.
  const look = async () => { backup.phone = await app.data.everything(); return show(); };
  there.show(`Saved ${new Date(backup.saved).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`, backup.data);
  show();
  look().catch(() => {}); // asked again before replacing

  const spoken = h("p", { class: "spoken", "aria-live": "polite" });
  const first = h("button", { type: "button", class: "button", onclick: () => {
    if (first.getAttribute("aria-disabled") === "true") return;
    saveBackup(app, () => { first.textContent = spoken.textContent = "This phone is backed up"; first.setAttribute("aria-disabled", "true"); });
  } }, "Save a backup of this phone first");
  let busy = false;
  async function replace() {
    if (busy) return;
    busy = true;
    try {
      if (!await look()) return loss.scrollIntoView({ block: "center" });
      await putBack(app.data, backup);
      dropEveryDraft(); // they are about what was here before
      new BroadcastChannel("kraft").postMessage("replaced");
      sessionStorage.setItem("kraft-restored", "yes");
      history.replaceState(null, "", "#habit");
      location.reload(); // everything is read again
    } catch (error) {
      notSaved("The backup", error, replace, "restored", SAFE);
    } finally {
      busy = false;
    }
  }
  const damaged = damagedIn(backup.data);
  return [
    top, there.el, here.el, loss,
    ...(damaged ? [h("p", {}, damaged)] : []),
    first,
    h("button", { type: "button", class: "button button-danger", onclick: replace }, "Replace with the backup"),
    spoken,
  ];
}

function proteinRow(saved) {
  const value = h("span", { class: "value" });
  const show = () => { value.textContent = KINDS.protein.text(saved.get("protein")); };
  async function save(grams) {
    try {
      await saved.set("protein", grams);
      show();
    } catch (error) {
      notSaved("Your protein goal", error, () => save(grams));
    }
  }
  const row = h("button", { type: "button", class: "list-row", onclick: () => openWheels(row, "Protein goal", [{ kind: "protein", label: "Grams per kg", named: true, value: saved.get("protein") }], save) },
    h("span", {}, "Protein goal"), value, chevron());
  show();
  return row;
}
