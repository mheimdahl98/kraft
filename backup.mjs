// A backup: everything Kraft remembers, in one file.
//
// File: { app: "kraft", version (of the data), saved (ms), sum (SHA-256 of the rest, so one wrong letter shows), data: { store: [values] } }
import { openData, STEPS } from "./data.mjs";
import { isExercise } from "./exercises.mjs";
import { isWeight } from "./habits.mjs";
import { isProgram, some } from "./programs.mjs";
import { DEFAULTS } from "./settings.mjs";
import { dayOf, isSession, listed } from "./sessions.mjs";
import { isTimer } from "./timers.mjs";

const DAY = 24 * 3600e3;
const REMIND = 14; // days

async function sumOf({ version, saved, data }) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([version, saved, data])));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// With the time, so a second one on a day doesn't replace the first.
export const fileName = (now) => `kraft-${dayOf(now)}-${[new Date(now).getHours(), new Date(now).getMinutes()].map((n) => String(n).padStart(2, "0")).join("")}.json`;
export async function makeBackup(data, now) {
  const all = await data.everything();
  all.timers = all.timers.filter((t) => t.id !== "run"); // one that is counting right now means nothing later
  all.done = all.done.map((s) => (s.end ? s : { ...s, rest: null, hold: null })); // the same for a rest
  const file = { version: data.version, saved: now, data: all };
  return JSON.stringify({ app: "kraft", sum: await sumOf(file), ...file });
}

const READING = "kraft-backup-";
// Gives { saved, data }, ready to be put on the phone, or { problem: "damaged" or "newer" }. Changes nothing.
export async function readBackup(text, { steps = STEPS } = {}) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return { problem: "damaged" };
  }
  if (file?.app !== "kraft" || !Number.isInteger(file.version) || file.version < 1 || !Number.isFinite(file.saved) || !file.data || file.sum !== await sumOf(file)) return { problem: "damaged" };
  if (file.version > steps.length) return { problem: "newer" };
  // Through a database of its own: an older backup is changed over by the same steps as old data on the phone, and an
  // entry the phone would refuse comes out here, before anything is replaced.
  const name = `${READING}${crypto.randomUUID()}`;
  const old = openData({ name, steps: steps.slice(0, file.version) });
  try {
    await old.replaceAll(file.data);
    await old.close();
  } catch (error) {
    await old.destroy().catch(() => {});
    if (["DataError", "DataCloneError", "TypeError"].includes(error?.name)) return { problem: "damaged" };
    throw error; // the phone's fault, not the file's
  }
  const next = openData({ name, steps });
  try {
    return { saved: file.saved, data: await next.everything() };
  } finally {
    await next.destroy().catch(() => {});
  }
}

// Kraft was closed while it read a file: that copy can go.
export async function clearLeftovers() {
  try {
    for (const { name } of await indexedDB.databases()) if (name.startsWith(READING)) indexedDB.deleteDatabase(name);
  } catch { /* next time */ }
}

// Replaces everything. The backup was made at "saved", so that is also when the last one was.
export const putBack = (data, { saved, data: stores }) => data.replaceAll({ ...stores,
  done: stores.done.map((s) => (s.saved ? { ...s, saved: crypto.randomUUID() } : s)), // a new mark: a copy still open from before can't save over it
  settings: [...stores.settings.filter((s) => s.name !== "backup"), { name: "backup", value: saved }] });

// What is in it, and what would be lost

export const countsOf = ({ done, weights, programs }) => ({ Workouts: done.filter((s) => isSession(s) && s.end).length, Weights: weights.filter(isWeight).length, Programs: programs.filter(isProgram).length });
export const lastWorkout = ({ done }) => Math.max(0, ...done.filter((s) => isSession(s) && s.end).map((s) => s.start));
export function damagedIn({ done, weights, programs, exercises, timers }) {
  const lists = [["workout", done, isSession], ["weight", weights, isWeight], ["program", programs, isProgram], ["exercise", exercises, isExercise], ["timer", timers, isTimer]];
  const found = lists.map(([one, list, isWhole]) => [one, list.filter((e) => !isWhole(e)).length]).filter(([, n]) => n);
  return found.length ? `${listed(found.map(([one, n]) => some(n, one)))} in the backup ${found.length === 1 && found[0][1] === 1 ? "is" : "are"} damaged and won't show in Kraft.` : "";
}

const isFavorite = (t) => typeof t.name === "string";
const settingsOf = ({ settings }, notes) => settings.filter((s) => s.name !== "backup" && s.name.startsWith("note ") === notes && (!notes || s.value));
const tickedIn = (session) => session.exercises?.flatMap((e) => e.sets ?? []).filter((s) => s.at).length ?? 0;
export function lossOf(phone, { saved, data }) {
  const favorites = ({ timers }) => timers.filter(isFavorite);
  const lists = [
    ["workout", "id", phone.done.filter((s) => s.end), data.done], ["weight", "date", phone.weights, data.weights], ["program", "id", phone.programs, data.programs],
    ["exercise of your own", "id", phone.exercises, data.exercises, "exercises of your own"], ["favorite timer", "id", favorites(phone), favorites(data)],
    ["day with creatine or protein", "date", phone.ticks.filter((t) => t.creatine || t.protein), data.ticks, "days with creatine or protein"], ["note", "name", settingsOf(phone, true), settingsOf(data, true)],
  ];
  const lost = [];
  let newer = true;
  let changed = false;
  const live = phone.done.find((s) => !s.end);
  const liveThere = live && data.done.find((s) => s.id === live.id);
  if (live && !liveThere) lost.push("the workout you are doing now");
  else if (live && tickedIn(live) > tickedIn(liveThere)) lost.push("the last sets of the workout you are doing now");
  else if (live) changed = sameAs(live) !== sameAs(liveThere);
  if (phone.timers.some((t) => t.id === "run")) lost.push("the timer you have open");
  for (const [one, key, here, there, more] of lists) {
    const kept = new Map(there.map((e) => [e[key], e]));
    const gone = here.filter((e) => !kept.has(e[key]));
    if (gone.length) lost.push(gone.length > 1 && more ? `${gone.length} ${more}` : some(gone.length, one));
    newer &&= gone.every((e) => (e.start ? e.start > saved : e.date ? e.date > dayOf(saved) : false));
    changed ||= here.some((e) => kept.has(e[key]) && sameAs(e) !== sameAs(kept.get(e[key])));
  }
  // Choices you made here, against what the backup has or what Kraft starts with.
  changed ||= settingsOf(phone, false).some(({ name, value }) => value !== (data.settings.find((s) => s.name === name)?.value ?? DEFAULTS[name]));
  changed ||= phone.timers.some((t) => t.id !== "run" && !isFavorite(t) && sameAs(t) !== sameAs(data.timers.find((b) => b.id === t.id) ?? {}));
  const sentence = (text) => text[0].toUpperCase() + text.slice(1);
  const one = lost.length === 1 && /^(1|the (workout|timer)) /.test(lost[0]);
  const words = lost.length ? `${sentence(listed(lost))} ${one ? "is" : "are"} ${newer ? "newer than" : "not in"} the backup and would be lost.` : changed ? "" : "Nothing would be lost.";
  return ["The backup replaces everything on this phone.", words, changed ? "Where the two differ, you get what the backup has." : ""].filter(Boolean).join(" ");
}
// Regardless of the order things were written in, and of the mark a workout gets with every save.
const sameAs = ({ saved, rest, hold, ...e }) => JSON.stringify(e, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

// When

const daysSince = (ms, now) => Math.round((new Date(now).setHours(12, 0, 0, 0) - new Date(ms).setHours(12, 0, 0, 0)) / DAY);
export function agoText(ms, now) {
  const days = Math.max(0, daysSince(ms, now));
  if (days < 2) return days ? "yesterday" : "today";
  if (days < 14) return `${days} days ago`;
  return days < 61 ? `${Math.floor(days / 7)} weeks ago` : `${Math.floor(days / 30.4)} months ago`;
}
// Without any backup, the two weeks start at the first thing worth keeping.
export function isDue({ settings, sessions, habits }, now) {
  if (!settings.get("remind")) return false;
  const first = [sessions.done()[0]?.start, habits.weights()[0] && new Date(`${habits.weights()[0].date}T12:00`).getTime()].filter(Boolean);
  const since = settings.get("backup") ?? (first.length ? Math.min(...first) : undefined);
  return since !== undefined && daysSince(since, now) >= REMIND;
}
