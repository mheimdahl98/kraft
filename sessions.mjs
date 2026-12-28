// Workouts under way and workouts done: what is filled in from last time, logging sets, rests and holds, and new bests.
//
// Session: { id, workout (id, or null when free), program, name, tone, start, end (ms, null while under way), day (of the start),
//            rest: { end, length } or null, hold: { entry, set, start } or null, exercises: [entry] }
//            timer: { short, lines } when it was a timer: then there are no exercises
//            saved (a new id with every save: tells whether another opened copy changed it)
// Entry:   { id, exercise (id), plan (id in Program, if it came from there), and a copy of its name, category, with and count; sets, different, rest (s), added, sides,
//            asked (what Program said), started, skipped, instead (name of the exercise it replaced) }
//            planned: { sets, goals, here } once done, or once part of it was swapped. "here" leaves out what was swapped. Done: only the sets that were ticked.
// Set:     { kg, band (mm), amount (reps or seconds), at (when it was ticked, or null), goal (when a hold stopped early) }
import { newPlan } from "./programs.mjs";

export const BANDS = [13, 22, 32, 45];
const READY = 5; // seconds to get ready before a hold
const LEFT_ALONE = 60 * 60 * 1000; // a workout nobody touched for this long ended at its last set

// Loads and sets in words

export const loadKind = ({ with: how, added }) => (how !== "bodyweight" ? "kg" : added ? "bw" : "none");
export const loadText = (entry, { kg, band }) => (loadKind(entry) === "kg" ? (kg === null ? "–" : String(kg)) : band ? `${band} mm` : `+${kg ?? 0}`);
export function loadWords(entry, { kg, band }) {
  const kind = loadKind(entry);
  if (kind === "kg") return `${kg ?? 0} kg`;
  if (kind === "none") return "";
  return band ? `BW, ${band} mm band` : kg ? `BW + ${kg} kg` : "";
}
export const listed = (all) => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);
const unitOf = ({ count }) => (count === "time" ? "s" : "reps");
function byLoad(entry, sets) {
  const groups = [];
  for (const set of sets) {
    const load = loadWords(entry, set);
    if (groups.at(-1)?.load === load) groups.at(-1).amounts.push(set.amount);
    else groups.push({ load, amounts: [set.amount] });
  }
  return groups;
}
// Many equal sets are counted instead of written out.
const MANY = 7;
const every = (amounts, unit, all) => (amounts.length < MANY || amounts.some((a) => a !== amounts[0]) ? `${listed(amounts)}${unit}` : `${amounts[0]}${unit} in ${all ? "all " : ""}${amounts.length} sets`);
const times = (entry, { load, amounts }, all) => (load ? `${load} × ${every(amounts, entry.count === "time" ? " s" : "", all)}` : every(amounts, ` ${unitOf(entry)}`, all));
// "BW + 15 kg × 6, 6 and 5"
export const lastWords = (entry, sets = entry.sets) => byLoad(entry, sets).map((g, _, all) => times(entry, g, all.length === 1)).join(", then ");
// "BW + 15 kg, 6, 6 and 5 reps"
export function doneWords(entry) {
  const groups = byLoad(entry, ticked(entry));
  if (groups.length !== 1 || !groups[0].load) return groups.map((g) => times(entry, g, groups.length === 1)).join(", then ");
  return `${groups[0].load}, ${every(groups[0].amounts, ` ${unitOf(entry)}`, true)}`;
}

// Sets

export const ticked = ({ sets }) => sets.filter((s) => s.at);
export const nextSet = ({ sets }) => sets.findIndex((s) => !s.at);
export const isDone = (entry) => !entry.skipped && nextSet(entry) < 0;
export const isSettled = (entry) => entry.skipped || isDone(entry);
// A hold that stopped early keeps what it was meant to be.
export const heldFor = (set, seconds) => { if (seconds < set.amount) Object.assign(set, { goal: set.amount, amount: seconds }); };
const plannedOf = ({ sets }) => ({ sets: sets.length, goals: sets.map((s) => s.goal ?? s.amount) });
export const asPlan = ({ sets, different, rest, added, sides }) => ({ sets: sets.map((s) => s.goal ?? s.amount), different, rest, added, sides });

// Changes the numbers of one set, or without "index" of every set still to do, or the last one when all are done. With different numbers per set, later sets that had the same
// number follow along. A set that is done keeps its numbers, unless it is the one being changed.
export function setNumbers(entry, index, change) {
  const next = nextSet(entry);
  if (!entry.different || index === undefined) {
    const targets = next < 0 ? [entry.sets.at(-1)] : entry.sets.filter((s) => !s.at);
    for (const set of targets) Object.assign(set, change);
    return;
  }
  const set = entry.sets[index];
  const before = { ...set };
  Object.assign(set, change);
  const loadChanged = ("kg" in change || "band" in change) && (before.kg !== set.kg || before.band !== set.band);
  for (const later of entry.sets.slice(index + 1)) {
    if (later.at) continue;
    if (loadChanged && later.kg === before.kg && later.band === before.band) Object.assign(later, { kg: set.kg, band: set.band });
    if ("amount" in change && later.amount === before.amount) later.amount = set.amount;
  }
}
export function setDifferent(entry, on) {
  entry.different = on;
  const from = entry.sets[nextSet(entry)];
  if (!on && from) for (const set of entry.sets) if (!set.at) Object.assign(set, { kg: from.kg, band: from.band, amount: from.amount });
}
export function setSetCount(entry, count) {
  const wanted = Math.max(1, ticked(entry).length, count);
  while (entry.sets.length < wanted) {
    const { kg, band, amount, goal } = entry.sets.at(-1);
    entry.sets.push({ kg, band, amount: goal ?? amount, at: null });
  }
  while (entry.sets.length > wanted) entry.sets.splice(entry.sets.findLastIndex((s) => !s.at), 1);
}

// Rest. Counted from a saved end time, so it is right after the phone was locked.

export const restLeft = ({ rest }, now) => (rest ? Math.max(0, (rest.end - now) / 1000) : 0);
export function startRest(session, seconds, from) {
  session.rest = seconds > 0 ? { end: from + seconds * 1000, length: seconds } : null;
}
export function changeRest(session, by, now) {
  const left = restLeft(session, now) + by;
  session.rest = left > 0 ? { end: now + left * 1000, length: Math.max(session.rest.length, Math.ceil(left)) } : null;
}

// Holds: get ready, hold, and for each side once more.
export function holdAt(session, now) {
  const { entry: id, set, start } = session.hold;
  const entry = session.exercises.find((e) => e.id === id);
  const of = entry.sets[set].amount;
  const steps = [["ready", READY], ["hold", of], ...(entry.sides ? [["ready", READY], ["hold", of]] : [])];
  let from = start;
  for (const [i, [kind, length]] of steps.entries()) {
    const end = from + length * 1000;
    if (now < end) return { kind, length, left: (end - now) / 1000, side: i < 2 ? 1 : 2, entry, set, over: false };
    from = end;
  }
  return { over: true, end: from, entry, set };
}
// What to log when a hold is stopped: whole seconds, or nothing if it had not started.
export function heldSeconds({ kind, length, left, side, entry, set }) {
  const held = kind === "hold" ? Math.floor(length - left) : 0;
  return held || (side === 2 ? entry.sets[set].amount : 0);
}

export function tickSet(entry, index, at) {
  entry.sets[index].at = at;
  entry.started = true;
  entry.skipped = false;
}

// Bests. No band beats a band, a thinner band beats a thicker one, then kg, then reps. For holds the time comes before kg.
const rank = ({ kg, band, amount }, timed) => [band ? -band : 0, ...(timed ? [amount, kg ?? 0] : [kg ?? 0, amount])];
const better = (a, b, timed) => {
  const [x, y] = [rank(a, timed), rank(b, timed)];
  const i = x.findIndex((v, at) => v !== y[at]);
  return i >= 0 && x[i] > y[i];
};
export const bestOf = (sets, timed = false) => sets.reduce((best, set) => (better(set, best, timed) ? set : best));
export function gain(entry, now, before) {
  if (now.band !== before.band) return now.band ? "Thinner band" : "No band";
  const more = (now.kg ?? 0) - (before.kg ?? 0);
  const extra = now.amount - before.amount;
  if (more && !(entry.count === "time" && extra)) return `+${Math.round(more * 100) / 100} kg`;
  return `+${extra} ${entry.count === "time" ? "s" : extra === 1 ? "rep" : "reps"}`;
}

export function dayOf(ms) {
  const d = new Date(ms);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

// One damaged entry must not keep the whole app from opening.
export const isSession = (s) => Number.isFinite(s.start) && Array.isArray(s.exercises)
  && s.exercises.every((e) => typeof e?.name === "string" && Array.isArray(e.sets) && (e.sets.length || s.end));

export async function loadSessions(data, exercises, settings) {
  const saved = (await data.all("done")).filter(isSession).sort((a, b) => a.start - b.start);
  const done = saved.filter((s) => s.end);
  const ours = new Set(saved.map((s) => s.saved)); // as this copy of Kraft knows it
  let live = saved.findLast((s) => !s.end);
  let kept = Boolean(live); // it is on the phone: if it is gone from there, it was replaced elsewhere and must not come back
  let pending; // opened, but not started: nothing is saved yet

  // Always writes the latest state, one write at a time.
  let last = Promise.resolve();
  const inTurn = (work) => (last = last.catch(() => {}).then(work));

  const entriesOf = (id, from = done) => from.flatMap((s) => s.exercises.filter((e) => e.exercise === id && e.sets.length));
  const lastEntry = (id, from) => entriesOf(id, from).at(-1);

  // The last time in this workout. An exercise can be in it twice: then the one from the same place in Program.
  const lastHere = (id, workout, plan, from = done) => {
    const all = workout ? entriesOf(id, from.filter((s) => s.workout === workout)) : [];
    return (plan && all.findLast((e) => e.plan === plan)) || all.at(-1);
  };
  const before = (id, workout, plan) => lastHere(id, workout, plan) || lastEntry(id);
  const write = async (value, id = value.id, known = false) => {
    const next = value && { ...structuredClone(value), saved: crypto.randomUUID() };
    if (next) ours.add(next.saved);
    await data.replace("done", id, next, (there) => (there ? ours.has(there.saved) : !known));
    return next;
  };

  // An exercise with everything filled in. "plan" is what Program asks for, or what the exercise it replaces had.
  // "from" is where last time's numbers are looked up.
  function entryFor(exercise, { plan, workout, from } = {}) {
    const here = lastHere(exercise.id, workout, plan?.id, from);
    const old = here || lastEntry(exercise.id, from);
    const asked = plan ? { sets: plan.sets, different: plan.different, rest: plan.rest, added: plan.added, sides: plan.sides } : null;
    // Last time counts, unless Program was changed since: then Program does, and only the weight comes from last time.
    const again = old && (!asked || (here && JSON.stringify(here.asked) === JSON.stringify(asked)));
    const base = again ? old : asked ?? newPlan(exercise);
    const goals = again ? old.planned.goals : base.sets;
    const count = again ? old.planned.sets : base.sets.length;
    const { name, category, with: how, count: counts } = exercise;
    const entry = {
      id: crypto.randomUUID(), exercise: exercise.id, plan: plan?.id ?? null, name, category, with: how, count: counts, different: base.different, rest: base.rest,
      added: Boolean(base.added), sides: Boolean(base.sides), asked, started: false, skipped: false,
    };
    const load = loadKind(entry);
    entry.sets = Array.from({ length: count }, (_, i) => {
      const at = base.different ? i : 0;
      const last = old && (old.sets[at] ?? old.sets.at(-1));
      return {
        kg: load === "none" ? null : last?.band ? 0 : last?.kg ?? (load === "bw" ? 0 : null),
        band: load === "bw" ? last?.band ?? null : null, amount: goals[at] ?? goals.at(-1), at: null,
      };
    });
    return entry;
  }

  // Changes the history. A workout that is open but not started then gets the new numbers, except where you changed something.
  function rewrite(change) {
    const plans = pending?.source ? JSON.parse(pending.source).exercises : [];
    const same = ({ id, skipped, ...rest }) => JSON.stringify(rest);
    const fresh = (e) => entryFor(exercises.get(e.exercise), { plan: plans.find((p) => p.id === e.plan), workout: pending.workout });
    const untouched = (pending?.exercises ?? []).filter((e) => exercises.get(e.exercise) && same(e) === same(fresh(e)));
    change();
    for (const e of untouched) {
      const { id, skipped, ...now } = fresh(e);
      Object.assign(e, now);
    }
  }

  const session = (more) => ({ id: crypto.randomUUID(), workout: null, program: null, name: "Free workout", tone: null, start: null, end: null, rest: null, hold: null, exercises: [], ...more });

  return {
    entryFor, before,
    lastTime: (id) => done.findLast((s) => s.exercises.some((e) => e.exercise === id && e.sets.length))?.start,
    // A note stays with the exercise, whatever happens to the workout.
    note: (id) => settings.get(`note ${id}`) ?? "",
    setNote: (id, text) => settings.set(`note ${id}`, text),
    live: () => live,
    pending: () => pending,
    current: () => live ?? pending,
    get: (id) => done.find((s) => s.id === id),
    done: () => [...done],
    lastDone: (workout) => done.findLast((s) => s.workout === workout)?.start,
    // The one after the last one done, and after the last the first again.
    nextIn({ workouts }) {
      const latest = done.findLast((s) => workouts.some((w) => w.id === s.workout));
      return workouts[(workouts.findIndex((w) => w.id === latest?.workout) + 1) % workouts.length];
    },
    // Opened again without starting: swaps, skips and changed numbers are still there, unless Program was changed meanwhile.
    prepare(program, workout, home) {
      const source = JSON.stringify(workout);
      if (pending?.source === source) return Object.assign(pending, { home });
      pending = { home, source, ...session({ workout: workout.id, program: program.id, name: workout.name, tone: workout.tone,
        exercises: workout.exercises.map((plan) => entryFor(exercises.get(plan.exercise), { plan, workout: workout.id })) }) };
      return pending;
    },
    prepareFree(home) {
      pending = { home, ...session() };
      return pending;
    },
    forget: () => { pending = undefined; },
    begin(now) {
      if (live) return;
      const { home, source, back, ...rest } = pending; // only the workout itself is kept
      live = Object.assign(rest, { start: now, day: dayOf(now) });
      pending = undefined;
      kept = false;
    },
    save: () => inTurn(async () => {
      if (!live) return;
      await write(live, live.id, kept);
      kept = true;
    }),
    // Another exercise for the sets still to do. It keeps the number of sets and the rest, and uses its own last numbers. Sets
    // already done stay logged under the first exercise.
    swap(entry, exercise) {
      const { exercises: list } = live ?? pending;
      if (!list.includes(entry)) return undefined; // already swapped
      const own = entryFor(exercise);
      const todo = entry.sets.filter((s) => !s.at);
      if (!lastEntry(exercise.id) && exercise.count === entry.count) for (const s of own.sets) s.amount = todo[0]?.amount ?? s.amount;
      setSetCount(own, Math.max(1, todo.length));
      own.rest = entry.rest;
      const first = entry.instead ?? entry.name;
      if (first !== own.name) own.instead = first;
      const part = ticked(entry);
      if (part.length) Object.assign(entry, { planned: plannedOf(entry), sets: part, skipped: false }); // next time it asks for all of them again
      list.splice(list.indexOf(entry) + (part.length ? 1 : 0), part.length ? 0 : 1, own);
      return own;
    },
    // Keeps what was ticked and calls the rest skipped. Gives the id, or nothing when no set was done: then nothing is kept.
    finish: (now) => inTurn(async () => {
      if (!live) return undefined;
      const { id } = live;
      const all = live.exercises.flatMap(ticked).map((s) => s.at);
      if (!all.length) {
        await write(undefined, id);
        live = undefined;
        return undefined;
      }
      const touched = Math.max(...all);
      const ready = await write({ ...live, end: Math.max(live.start + 1000, now - touched > LEFT_ALONE ? touched : now), rest: null, hold: null,
        exercises: live.exercises.map((e) => ({ ...e, skipped: !isDone(e), planned: { ...(e.planned ?? plannedOf(e)), here: e.sets.length }, sets: ticked(e) })) }, id, kept);
      done.push(ready);
      done.sort((a, b) => a.start - b.start);
      live = undefined;
      return id;
    }),
    // A workout you forgot to log, with last time's numbers. Nothing is saved before "record".
    forgotten(program, workout, day, minutes, now) {
      const [year, month, date] = day.split("-").map(Number);
      const start = day === dayOf(now) ? Math.max(new Date(year, month - 1, date).getTime(), now - minutes * 60e3) : new Date(year, month - 1, date, 12).getTime();
      const made = session({ workout: workout.id, program: program.id, name: workout.name, tone: workout.tone, start, end: start + minutes * 60e3, day });
      const earlier = done.filter((s) => s.start < start);
      made.exercises = workout.exercises.map((plan) => {
        const from = entriesOf(plan.exercise, earlier).length ? earlier : done; // the numbers of that time
        const entry = entryFor(exercises.get(plan.exercise), { plan, workout: workout.id, from });
        for (const set of entry.sets) set.at = start;
        return { ...entry, started: true, planned: { ...plannedOf(entry), here: entry.sets.length } };
      });
      return made;
    },
    // Saves a workout that was corrected or added afterwards.
    record: (changed) => inTurn(async () => {
      const ready = await write({ ...changed, exercises: changed.exercises.map((e) => {
        const { first = e.planned } = e.planned; // as it was before any correction, so a set too many can be taken back
        const goals = [...first.goals];
        for (const [i, s] of e.sets.entries()) goals[i] = s.goal ?? s.amount;
        const planned = { sets: Math.max(first.sets, e.sets.length), here: Math.max(first.here, e.sets.length), goals, first };
        return { ...e, planned, skipped: e.sets.length < planned.here };
      }) }, changed.id, done.some((s) => s.id === changed.id)); // deleted in another copy: it doesn't come back
      rewrite(() => {
        const at = done.findIndex((s) => s.id === ready.id);
        done.splice(at < 0 ? done.length : at, 1, ready);
        done.sort((a, b) => a.start - b.start);
      });
    }),
    // A finished timer, kept as a workout without exercises: { id, name, tone, start, end, timer: { short, lines: [[name, text]] } }
    recordTimer: (made) => inTurn(async () => {
      if (done.some((s) => s.id === made.id)) return;
      done.push(await write(session({ ...made, day: dayOf(made.start) })));
      done.sort((a, b) => a.start - b.start);
    }),
    remove: (id) => inTurn(async () => {
      await write(undefined, id);
      rewrite(() => {
        const at = done.findIndex((s) => s.id === id);
        if (at >= 0) done.splice(at, 1);
      });
    }),
    // What was better than ever before. A first time is not a best: there is nothing to beat.
    bests(done1) {
      const earlier = done.filter((s) => s.start < done1.start);
      return [...new Set(done1.exercises.filter((e) => e.sets.length).map((e) => e.exercise))].flatMap((id) => {
        const old = entriesOf(id, earlier).flatMap((e) => e.sets);
        const mine = done1.exercises.filter((e) => e.exercise === id);
        const timed = mine[0].count === "time";
        const best = bestOf(mine.flatMap((e) => e.sets), timed);
        if (!old.length || !better(best, bestOf(old, timed), timed)) return [];
        const entry = mine.find((e) => e.sets.includes(best));
        return [{ entry, words: lastWords(entry, [best]), gain: gain(entry, best, bestOf(old, timed)) }];
      });
    },
  };
}
