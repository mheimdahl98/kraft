// The five timers: their settings, where a running one is at any moment, and its result.
//
// Plan: { type, and its numbers in seconds or counts }. A Mix has { parts: [{ id, ...plan } or { id, type: "rest", time }], repeat }
// Run:  { id, key, plan, name (of the favorite, or null), from (the screen it was started on), start (when the work began or will, ms),
//         held (ms paused before), paused (since when, or null), marks: [{ at (seconds), in (the stretch it was tapped in) }],
//         extra (only when time was added): { [number of the stretch, or "limit <turn>-<part>" of a For time]: seconds } }
// Everything on the screen is worked out from these and the clock, so it is right after the phone was locked.
import { clock, longClock, some } from "./programs.mjs";

const READY = 10; // seconds to get ready
const TWICE = 1; // a tap this soon after a stretch began was meant for the one before
const LONGEST = 24 * 3600;
export const TIMERS = {
  "for-time": { name: "For time", about: "Count up until you are done", part: "Counts up, with a time limit", tone: "blue", first: { limit: 1200, rounds: 3, rest: 60 } },
  amrap: { name: "AMRAP", about: "As many rounds as you can", part: "As many rounds as you can", tone: "coral", first: { time: 720, blocks: 2, rest: 120 } },
  emom: { name: "EMOM", about: "A new round every minute", part: "A new round every minute", tone: "purple", first: { every: 60, rounds: 10 } },
  tabata: { name: "Tabata", about: "0:20 work, 0:10 rest", part: "0:20 work, 0:10 rest", tone: "orange", first: { work: 20, rest: 10, rounds: 8, sets: 2, setRest: 60 } },
  mix: { name: "Mix", about: "Build your own from the others", tone: "green", first: { parts: [], repeat: 1 } },
};
export const nameOf = ({ type }) => (type === "rest" ? "Rest" : TIMERS[type].name);
export const firstPlan = (type) => ({ type, ...structuredClone(TIMERS[type].first) });
const hasTimer = ({ type, parts }) => type !== "mix" || parts.some((p) => p.type !== "rest");
// Why it can't start, or nothing.
export const problemOf = (plan) => (!hasTimer(plan) ? "Add a timer first." : totalOf(plan) > LONGEST ? "Make it shorter: a timer can take 24 hours at most." : "");
// In a Mix, For time needs a limit, so the total time is known.
export const asPart = (plan) => ({ ...plan, id: crypto.randomUUID(), ...(plan.type === "for-time" && !plan.limit ? { limit: TIMERS["for-time"].first.limit } : {}) });

const isCount = (n) => Number.isInteger(n) && n > 0;
const isTime = (n) => Number.isFinite(n) && n >= 0;
function isPlan(plan) {
  if (plan?.type === "mix") return isCount(plan.repeat) && Array.isArray(plan.parts) && plan.parts.every((p) => typeof p?.id === "string" && (p.type === "rest" ? isTime(p.time) : p.type !== "mix" && isPlan(p)));
  if (!Object.hasOwn(TIMERS, plan?.type ?? "")) return false;
  return Object.keys(TIMERS[plan.type].first).every((key) => (["rounds", "blocks", "sets"].includes(key) ? isCount : isTime)(plan[key]));
}

// In words

export function describe(plan) {
  if (plan.type === "rest") return clock(plan.time);
  if (plan.type === "emom") return `${some(plan.rounds, "round")} of ${clock(plan.every)}`;
  if (plan.type === "amrap") return plan.blocks > 1 ? `${plan.blocks} blocks of ${clock(plan.time)}` : clock(plan.time);
  if (plan.type === "tabata") return `${some(plan.rounds, "round")} of ${clock(plan.work)}${plan.rest ? ` and ${clock(plan.rest)}` : ""}${plan.sets > 1 ? `, ${plan.sets} sets` : ""}`;
  if (plan.type === "mix") return `${some(plan.parts.length, "part")}${plan.repeat > 1 ? `, ${plan.repeat} times` : ""}`;
  return `${some(plan.rounds, "round")}${plan.limit ? `, limit ${clock(plan.limit)}` : ""}`;
}
// Under the name while it runs.
function running(plan) {
  if (plan.type === "emom") return `Every ${clock(plan.every)}`;
  if (plan.type === "tabata") return `${clock(plan.work)} work, ${plan.rest ? `${clock(plan.rest)} rest` : "no rest"}`;
  if (plan.type === "for-time") return some(plan.rounds, "round");
  return describe(plan);
}
const lower = (text) => text[0].toLowerCase() + text.slice(1);
export const withType = ({ name, plan }, text) => (name ? `${nameOf(plan)}, ${lower(text)}` : text);

// Undefined when it can take as long as it wants.
export function totalOf(plan) {
  if (plan.type === "rest") return plan.time;
  if (plan.type === "emom") return plan.every * plan.rounds;
  if (plan.type === "amrap") return plan.time * plan.blocks + plan.rest * (plan.blocks - 1);
  if (plan.type === "tabata") return (plan.work + plan.rest) * plan.rounds * plan.sets + plan.setRest * (plan.sets - 1);
  if (plan.type === "mix") return plan.repeat * plan.parts.reduce((sum, p) => sum + totalOf(p), 0);
  return plan.limit || undefined;
}

const limitOf = ({ turn = 1, part = 1 }) => `limit ${turn}-${part}`;

// The timeline: every stretch of work or rest, one after another, in seconds from the start. Only For time depends on when
// you tapped: until then its round goes on to the limit, and what comes after it moves up once it is done.

export function timeline(plan, marks = [], extra = {}) {
  const all = [];
  let t = 0;
  const nameFor = ({ turn = 1, part = 1, round, block }) => [turn, part, round ?? block].join("-"); // of a stretch where you tap rounds
  const add = (kind, planned, more) => {
    const length = planned > 0 ? planned + (extra[all.length] ?? 0) : 0;
    if (length > 0) all.push({ kind, from: t, to: t + length, ...more });
    t += Math.max(0, length);
  };
  const lay = {
    rest: ({ time }, place) => add("rest", time, { type: "rest", ...place }),
    emom({ every, rounds }, place) {
      for (let round = 1; round <= rounds; round++) add("work", every, { type: "emom", round, rounds, ...place });
    },
    amrap({ time, blocks, rest }, place) {
      for (let block = 1; block <= blocks; block++) {
        add("work", time, { type: "amrap", block, blocks, id: nameFor({ ...place, block }), ...place });
        if (block < blocks) add("rest", rest, { type: "amrap", block, blocks, ...place });
      }
    },
    tabata({ work, rest, rounds, sets, setRest }, place) {
      for (let set = 1; set <= sets; set++) {
        for (let round = 1; round <= rounds; round++) {
          add("work", work, { type: "tabata", set, sets, round, rounds, ...place });
          add("rest", rest, { type: "tabata", set, sets, round, rounds, ...place });
        }
        if (set < sets) add("rest", setRest, { type: "tabata", set, sets, between: true, ...place });
      }
    },
    "for-time"({ limit, rounds, rest }, place) {
      const more = { type: "for-time", rounds, began: t, limit: limit ? t + limit + (extra[limitOf(place)] ?? 0) : Infinity, ...place };
      for (let round = 1; round <= rounds && t < more.limit; round++) {
        const id = nameFor({ ...place, round });
        const at = marks.find((m) => m.in === id)?.at;
        const done = at !== undefined;
        add("work", (done ? at : more.limit) - t, { round, done, id, ...more });
        if (done && round < rounds) add("rest", Math.min(rest, more.limit - t), { round, ...more });
      }
    },
  };
  if (plan.type !== "mix") lay[plan.type](plan, {});
  else for (let turn = 1; turn <= plan.repeat; turn++) for (const [i, part] of plan.parts.entries()) lay[part.type](part, { part: i + 1, turn });
  return all;
}

const known = new WeakMap(); // the timeline of a run, until another round is tapped
function timelineOf(run) {
  const marks = JSON.stringify([run.marks.map((m) => m.at), run.extra]);
  if (known.get(run)?.marks !== marks) known.set(run, { marks, all: timeline(run.plan, run.marks, run.extra) });
  return known.get(run).all;
}

// Running

export const newRun = (plan, { name = null, from }, now) => ({ id: "run", key: crypto.randomUUID(), plan: structuredClone(plan), name, from, start: now + READY * 1000, held: 0, paused: null, marks: [] });
const secondsOf = (run, now) => ((run.paused ?? now) - run.start - run.held) / 1000;

// The stretch it is in, with "at" (seconds since the start) and "left" (of the stretch). Or { ready } before, or { over } after.
export function where(run, now) {
  const at = secondsOf(run, now);
  if (at < 0) return { kind: "ready", from: -READY, to: 0, at, left: -at };
  const all = timelineOf(run);
  const i = all.findIndex((s) => s.to > at);
  const end = all.at(-1)?.to ?? 0;
  if (i < 0) return { over: true, at: end };
  const { part, turn } = all[i];
  const next = part && all.slice(i).find((s) => s.part !== part || s.turn !== turn);
  const added = run.extra?.[keyOf({ ...all[i], number: i })] ?? 0;
  return { ...all[i], number: i, added, at, left: all[i].to - at, total: end - at, next: next && run.plan.parts[next.part - 1] };
}
export const startNow = (run, now) => { if (secondsOf(run, now) < 0) run.start = now; };
// More or less time for the stretch it is in, and only for this one. For time gets another limit.
export const canAdd = (place) => !place.over && place.kind !== "ready" && place.limit !== Infinity || (place.kind === "rest" && place.type === "for-time");
const countsUp = ({ kind, type }) => kind === "work" && type === "for-time";
const keyOf = (place) => (countsUp(place) ? limitOf(place) : place.number);
export function stepOf(place) { // seconds for one tap. From the length without what was added, so + undoes −
  const length = (countsUp(place) ? place.limit - place.began : place.to - place.from) - place.added;
  return length >= 300 ? 60 : length >= 60 ? 15 : 5;
}
export function addTime(run, by, now) {
  const place = where(run, now);
  if (!canAdd(place)) return;
  const room = LONGEST - (timelineOf(run).at(-1).to === Infinity ? 0 : timelineOf(run).at(-1).to);
  const key = keyOf(place);
  const change = Math.max(Math.min(by, room, place.kind === "rest" && place.type === "for-time" ? place.limit - place.to : Infinity), -place.left, 0.1 - (place.to - place.from)); // at most until now; it never disappears
  run.extra = { ...run.extra, [key]: (run.extra?.[key] ?? 0) + change };
}
export const pause = (run, now) => { run.paused ??= now; };
export function goOn(run, now) {
  if (run.paused === null) return;
  run.held += now - run.paused;
  run.paused = null;
}
const roundsIn = ({ marks }, { id }) => marks.filter((m) => m.in === id).length;
// Says whether it counted.
export function roundDone(run, now) {
  const place = where(run, now);
  if (run.paused !== null || place.kind !== "work" || !["amrap", "for-time"].includes(place.type)) return false;
  if (place.at - place.from < TWICE) return false;
  run.marks.push({ at: place.at, in: place.id });
  return true;
}
export function undoRound(run, now) {
  const place = where(run, now);
  if (place.type === "amrap" && roundsIn(run, place)) run.marks.pop();
}

// What the screen says at this moment.
export function wordsOf(run, now) {
  const place = where(run, now);
  const { plan } = run;
  if (place.kind === "ready") return { place, sub: withType(run, describe(plan)), above: "Get ready", time: clock(Math.ceil(place.left)), below: `of ${clock(READY)}`, part: place.left / READY };
  const { type, kind, round, rounds, set, sets, block, blocks, left } = place;
  const rest = kind === "rest";
  const part = plan.type === "mix" ? plan.parts[place.part - 1] : plan;
  const counting = type === "for-time" && !rest;
  const open = place.limit === Infinity;
  const above = {
    rest: "Rest", emom: `Round ${round} of ${rounds}`, amrap: blocks > 1 ? `Block ${block} of ${blocks}` : "Time left",
    tabata: `${sets > 1 ? `Set ${set}${place.between ? ` of ${sets}` : ", "}` : ""}${place.between ? "" : `${sets > 1 ? "round" : "Round"} ${round} of ${rounds}`}`,
    "for-time": `Round ${round} of ${rounds}`,
  }[type];
  const inTotal = place.total > left ? `${longClock(Math.ceil(place.total))} left in total` : ""; // the ring says it already
  const line = open ? "No time limit" : type === "for-time" ? `${longClock(Math.ceil(place.limit - place.at))} left of ${clock(place.limit - place.began)}` : type === "amrap" && !rest && plan.type !== "mix" ? "" : inTotal;
  const sub = plan.type === "mix" ? `${plan.repeat > 1 ? `Repeat ${place.turn} of ${plan.repeat}, part` : "Part"} ${place.part} of ${plan.parts.length}, ${nameOf(part)}` : running(plan);
  return {
    place, sub: withType(run, sub), above, below: rest ? (type === "rest" ? `of ${clock(place.to - place.from)}` : "Rest") : type === "amrap" ? `of ${clock(place.to - place.from)}` : "Work",
    time: counting ? longClock(Math.floor(place.at - place.began)) : clock(Math.ceil(left)),
    part: counting && open ? 1 : counting ? left / (place.limit - place.began) : left / (place.to - place.from),
    line: place.next ? `${line ? `${line}. ` : ""}Next: ${nameOf(place.next)}${place.next.type === "rest" ? ` ${clock(place.next.time)}` : ""}` : line,
    rounds: type === "amrap" && !rest ? roundsIn(run, place) : undefined,
    last: counting && round === rounds,
  };
}

// The result: the time, one short total, and a line for each round, block or part.
const whole = ({ from, to }) => Math.floor(to) - Math.floor(from); // so the lines add up to the time
const timeOf = (list) => longClock(list.reduce((sum, s) => sum + whole(s), 0));
function partResult(run, part, list) {
  const work = list.filter((s) => s.kind === "work");
  const rest = list.filter((s) => s.kind === "rest");
  const resting = rest.length ? [["Rest", timeOf(rest)]] : [];
  if (part.type === "for-time") {
    const done = work.filter((s) => s.done);
    const over = done.length < part.rounds;
    const lines = [...work.map((s) => [`Round ${s.round}`, s.done ? timeOf([s]) : "Not finished"]), ...resting];
    return { short: over ? `${done.length} of ${some(part.rounds, "round")}` : some(part.rounds, "round"), over, lines };
  }
  if (part.type === "amrap") {
    const counts = work.map((s) => roundsIn(run, s));
    return { short: some(counts.reduce((a, b) => a + b, 0), "round"), lines: counts.map((n, i) => [`Block ${i + 1}`, some(n, "round")]) };
  }
  return { short: some(work.length, "round"), lines: [["Work", timeOf(work)], ...resting] };
}
export function resultOf(run) {
  const { plan } = run;
  const all = timelineOf(run);
  const seconds = Math.floor(all.at(-1)?.to ?? 0);
  const time = longClock(seconds);
  if (plan.type !== "mix") {
    const { short, over, lines } = partResult(run, plan, all);
    const about = plan.type !== "for-time" ? describe(plan) : plan.limit ? `Limit ${clock(Math.round(plan.limit + (run.extra?.[limitOf({})] ?? 0)))}${over ? " reached" : ""}` : "No time limit";
    return { seconds, time, short, about: withType(run, about), lines: lines.length > 1 ? lines : [] };
  }
  const lines = [];
  const groups = new Map();
  for (const s of all) {
    const key = `${s.turn} ${s.part}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  for (let turn = 1; turn <= plan.repeat; turn++) {
    for (const [i, part] of plan.parts.entries()) {
      const list = groups.get(`${turn} ${i + 1}`);
      if (part.type === "rest" || !list) continue;
      const { short } = partResult(run, part, list);
      lines.push([`${nameOf(part)}${plan.repeat > 1 ? `, repeat ${turn}` : ""}`, part.type === "for-time" ? `${short} in ${timeOf(list)}` : short]);
    }
  }
  const rests = all.filter((s) => s.type === "rest");
  return { seconds, time, short: some(lines.length, "timer"), about: withType(run, describe(plan)), lines: [...lines, ...(rests.length ? [["Rests", timeOf(rests)]] : [])] };
}
// As it is kept in Habit, under the same key, so saving it twice keeps one.
export function asWorkout(run) {
  const { seconds, short, lines } = resultOf(run);
  return { id: run.key, name: run.name ?? nameOf(run.plan), tone: TIMERS[run.plan.type].tone, start: run.start, end: run.start + Math.max(1, seconds) * 1000,
    timer: { short, lines: [[run.name ? nameOf(run.plan) : "Settings", describe(run.plan)], ...lines] } };
}

// What is saved: the last settings of each timer (under its type), favorites (with a name), and the one that is running.
export const isTimer = (t) => isPlan(t.plan);

export async function loadTimers(data) {
  const all = (await data.all("timers")).filter(isTimer);
  const last = new Map(all.filter((t) => Object.hasOwn(TIMERS, t.id)).map((t) => [t.id, t.plan]));
  const favorites = all.filter((t) => typeof t.name === "string" && Number.isFinite(t.made)).sort((a, b) => a.made - b.made);
  let run = all.find((t) => t.id === "run" && [t.start, t.held].every(Number.isFinite) && Array.isArray(t.marks) && t.marks.every((m) => Number.isFinite(m?.at) && typeof m.in === "string") && Object.values(t.extra ?? {}).every(Number.isFinite) && !problemOf(t.plan));
  // One after another. Another opened copy may have started its own timer since: that one is left alone.
  let saving = Promise.resolve();
  const inTurn = (work) => { const result = saving.then(work); saving = result.catch(() => {}); return result; };
  const mine = (key) => (there) => !there || there.key === key;
  const write = (value, key) => inTurn(() => data.replace("timers", "run", value, mine(key)));
  return {
    last: (type) => (last.has(type) ? structuredClone(last.get(type)) : firstPlan(type)),
    favorites: () => [...favorites],
    favorite: (id) => favorites.find((f) => f.id === id),
    async save({ id = crypto.randomUUID(), name, plan, made = Date.now() }) {
      const next = structuredClone({ id, name, plan, made });
      const known = favorites.some((f) => f.id === id);
      await data.replace("timers", id, next, (there) => there || !known); // deleted in another copy: it doesn't come back
      const at = favorites.findIndex((f) => f.id === id);
      favorites.splice(at < 0 ? favorites.length : at, 1, next);
    },
    async remove(id) {
      await data.remove("timers", id);
      favorites.splice(0, favorites.length, ...favorites.filter((f) => f.id !== id));
    },
    run: () => run,
    // After a pause or a round. Quiet when it fails: the timer goes on, a message would be in the way, and "saveStart" and
    // saving the result do speak up.
    keep: () => { write(structuredClone(run), run.key).catch(() => {}); },
    start(plan, more, now) {
      run = newRun(plan, more, now);
      if (!more.name) last.set(plan.type, structuredClone(plan));
    },
    // The timer that just started, and its settings for next time.
    async saveStart() {
      const now = structuredClone(run);
      await inTurn(() => data.put("timers", now));
      if (!now.name) await inTurn(() => data.put("timers", { id: now.plan.type, plan: now.plan }));
    },
    clear() {
      write(undefined, run.key).catch(() => {});
      run = undefined;
    },
  };
}
