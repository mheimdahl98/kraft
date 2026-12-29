// Workouts under way and workouts done: what is filled in from last time, logging sets, rests and holds, and new bests.
//
// Session: { id, workout (id, or null when free), program, name, tone, start, end (ms, null while under way), day (of the start),
//            rest: { end, length } or null, run or null, exercises: [entry] }
//            run: { entry, kind ("ready", "work" or "rest"), set (being done, or just done while resting), side, start (of this kind), paused (when, or null), held (seconds of the first side), open (sets have no time limit) }
//                 only when needed: extra (seconds added to this part), wait (true: until you tap Start), then ("rest": what comes after getting ready), gap ("move": the short rest, before another exercise in the same round)
//            paused (since when) and resumed (the last time), only while under way. After a pause "start" moves up, so end - start is the time you trained.
//            circuit: null or { rounds, between, after }, as in Program: then all exercises take turns, one set each
//            timer: { short, lines } when it was a timer: then there are no exercises
//            saved (a new id with every save: tells whether another opened copy changed it)
// Entry:   { id, exercise (id), plan (id in Program, if it came from there), and a copy of its name, category, with and count; sets, different, rest (s), added, sides, work (s, 0 for none), superset (an id, or null), move (s),
//            asked (what Program said), started, skipped, instead (name of the exercise it replaced) }
//            planned: { sets, goals, here } once done, or once part of it was swapped. "here" leaves out what was swapped. Done: only the sets that were ticked.
// Set:     { kg, band (mm), amount (reps or seconds), at (when it was ticked, or null), goal (when a hold stopped early, or fewer reps were done) }
import { newPlan } from "./programs.mjs";
import { matesOf, partsOf, share, tidy } from "./supersets.mjs";

export const BANDS = [13, 22, 32, 45];
const READY = 3; // seconds to get ready, or to switch sides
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
export const heldFor = (set, seconds) => { if (seconds < set.amount) Object.assign(set, { goal: set.goal ?? set.amount, amount: seconds }); };
// Without the sets it only had because it was linked for this workout.
const nextTime = ({ sets }, own) => ({ sets: own.sets, goals: Array.from({ length: own.sets }, (_, i) => (sets[i] ?? sets.at(-1))).map((s) => s.goal ?? s.amount) });
const plannedOf = ({ sets }) => ({ sets: sets.length, goals: sets.map((s) => s.goal ?? s.amount) });
export const asPlan = ({ sets, different, rest, added, sides, work, superset = null, move }) => ({ sets: sets.map((s) => s.goal ?? s.amount), different, rest, added, sides, work, superset, move });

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

// How a superset shares its number of sets while you train. After a swap half-way, the sets done before it ("earlier") count too.
// What an exercise had before you linked it is for next time: a superset made during a workout is for that one only.
export const sharing = Object.assign((entry, count) => setSetCount(entry, count - (entry.earlier ?? 0)), {
  count: (entry) => entry.sets.length + (entry.earlier ?? 0),
  joins: (entry) => { entry.own ??= { sets: sharing.count(entry), rest: entry.rest }; },
});

// Rest. Counted from a saved end time, so it is right after the phone was locked.

export const restLeft = ({ rest, paused }, now) => (rest ? Math.max(0, (rest.end - (paused ?? now)) / 1000) : 0);
export function startRest(session, seconds, from) {
  session.rest = seconds > 0 ? { end: from + seconds * 1000, length: seconds } : null;
}
export function changeRest(session, by, now) {
  const left = restLeft(session, now) + by;
  session.rest = left > 0 ? { end: (session.paused ?? now) + left * 1000, length: Math.max(session.rest.length, Math.ceil(left)) } : null;
}

// Turns. In a circuit all exercises go together, in a superset those of it, and otherwise one goes alone.

export const teamOf = (session, entry) => (session.circuit ? session.exercises : matesOf(session.exercises, entry));
export const setsLeft = (entry) => (entry.skipped ? 0 : entry.sets.filter((s) => !s.at).length);
// Whose turn it is after a set of "entry": the first of those with the most sets left. So everyone is in the same round again after sets
// ticked by hand, a swap, or one that was added later. "gap" is the rest before it: "move" within a round, "rest" after one.
export function nextTurn(session, entry) {
  const team = teamOf(session, entry);
  const most = Math.max(...team.map(setsLeft));
  if (most <= 0) return undefined;
  const next = team.find((e) => setsLeft(e) === most);
  const gap = team.indexOf(next) > team.indexOf(entry) ? "move" : "rest";
  return { entry: next, set: nextSet(next), gap, seconds: gapOf(session, entry, gap) };
}
// The same while that set is still being done: what comes after it.
export function turnAfter(session, entry, index) {
  const set = entry.sets[index];
  const { at } = set;
  set.at ??= 1;
  const next = nextTurn(session, entry);
  set.at = at;
  return next;
}
// Which set or round those that go together are at: [2, 3] for the second of three.
export function roundOf(session, entry) {
  const team = teamOf(session, entry);
  const all = Math.max(...team.map((e) => e.sets.length));
  return [Math.min(all, all - Math.max(...team.map(setsLeft)) + 1), all];
}
// An exercise was swapped while it was its turn: the new one gets ready.
export function takeOver(session, entry, now) {
  const { run } = session;
  const paused = pauseOf(session, now);
  go(session, "ready", paused ?? now, { entry: entry.id, set: nextSet(entry), side: 1, held: null, ...(run.wait ? { wait: true } : { paused }) });
}
// A pause of its own stays one, and one of the whole workout ends with it.
const pauseOf = ({ run, paused }, now) => (run.paused !== null && run.paused !== paused ? now : paused ?? null);
const gapOf = ({ circuit }, entry, gap) => (gap === "move" ? (circuit ? circuit.between : entry.move) : circuit ? circuit.after : entry.rest);
// What goes together has the same number of sets and the same rests. For a workout that is still to start.
export function evenOut({ circuit, exercises }) {
  if (circuit) for (const entry of exercises) {
    entry.superset = null;
    setSetCount(entry, circuit.rounds);
  }
  tidy(exercises);
  for (const { superset, items } of partsOf(exercises)) if (superset) share(items, setSetCount);
}
// An exercise added to a circuit under way joins in the round that is going on.
export function joinCircuit(session, entry) {
  const left = Math.max(...session.exercises.filter((e) => e !== entry).map(setsLeft));
  setSetCount(entry, left > 0 ? left : session.start ? 1 : session.circuit.rounds);
}

// One tap runs a whole exercise: get ready, work (or hold), rest, work, until the last set. With "each side", once more for the
// other side. Counted from saved times, so it is right after the phone was locked. When it is "open", a set lasts until you say so.

export const workOf = (entry, set) => (entry.count === "time" ? entry.sets[set].amount : entry.work);

// "open" is for all sets of it. A set of reps without a work time is open too.
export function startRun(session, from, now, open = false) {
  const { entry } = nextTurn(session, from) ?? { entry: from };
  session.rest = null;
  session.run = { entry: entry.id, kind: "ready", set: nextSet(entry), side: 1, start: now, paused: null, held: null, open };
}
export function runAt(session, now) {
  const { run, exercises } = session;
  const entry = exercises.find((e) => e.id === run.entry);
  const open = entry.count !== "time" && Boolean(run.open || !entry.work);
  const length = Math.max(0, (run.kind === "ready" ? READY : run.kind === "rest" ? gapOf(session, entry, run.gap) : open ? Infinity : workOf(entry, run.set)) + (run.extra ?? 0));
  const gone = run.wait ? 0 : ((run.paused ?? now) - run.start) / 1000;
  return { ...run, entry, open, length, gone, pause: gapOf(session, entry, run.gap), moving: run.gap === "move" && !session.circuit, left: Math.min(length, Math.max(0, length - gone)) };
}
function go({ run }, kind, start, more = {}) {
  for (const key of ["extra", "wait", "then", "gap"]) delete run[key];
  Object.assign(run, { kind, start, paused: null }, more);
}
// The rest before the next turn, and the turn itself.
const resting = ({ gap }) => (gap === "move" ? { gap } : {});
const turn = ({ entry, set }) => ({ entry: entry.id, set, side: 1, held: null });
// Nothing is logged without its weight: such a turn waits for Start, which asks it.
const unweighed = ({ entry, set }) => loadKind(entry) === "kg" && entry.sets[set].kg === null;
const begin = (session, next, at) => (unweighed(next) ? go(session, "ready", at, { ...turn(next), wait: true }) : go(session, "work", at, turn(next)));

// The work of one side is over. "seconds" is how long a hold lasted, when it stopped early. "early": what comes next waits for Start.
function worked(session, at, { seconds = null, early = false } = {}) {
  const wait = early ? { wait: true } : {};
  const { run } = session;
  const { entry } = runAt(session, at);
  // What the shorter side lasted. The first side is remembered: more or less time on the second must not change it.
  const full = entry.count === "time" && entry.sides && run.side === 1 ? entry.sets[run.set].amount : null;
  const held = seconds === null ? run.held ?? full : Math.min(seconds, run.held ?? seconds);
  if (entry.sides && run.side === 1) return go(session, "ready", at, { side: 2, held, ...wait });
  if (held !== null) heldFor(entry.sets[run.set], held);
  tickSet(entry, run.set, at);
  const next = nextTurn(session, entry);
  if (!next) {
    session.run = null;
    session.rest = null; // nothing left to rest for
    return undefined;
  }
  if (next.seconds) return early ? go(session, "ready", at, { held: null, then: "rest", ...resting(next), ...wait }) : go(session, "rest", at, { held: null, ...resting(next) });
  return early ? go(session, "ready", at, { ...turn(next), ...wait }) : begin(session, next, at);
}
// Goes on to where it should be by now. Gives what began last: "work", "ready", "rest" or "end", or nothing when nothing changed.
export function moveRun(session, now) {
  let began;
  while (session.run && !session.run.paused && !session.run.wait) {
    const { kind, start, length, entry } = runAt(session, now);
    const end = start + length * 1000;
    if (now < end) break;
    if (kind === "ready" && session.run.then) go(session, session.run.then, end, resting(session.run));
    else if (kind === "ready") go(session, unweighed({ entry, set: session.run.set }) ? "ready" : "work", end, unweighed({ entry, set: session.run.set }) ? { wait: true } : {});
    else if (kind === "rest") begin(session, nextTurn(session, entry), end);
    else worked(session, end);
    began = session.run?.kind ?? "end";
  }
  return began;
}
// A set without a limit can't be paused: nothing counts down, and there would be no way to go on.
export function pauseRun(session, now) {
  const { run } = session;
  if (!(runAt(session, now).open && run.kind === "work") && !run.wait) run.paused ??= now;
}
export function resumeRun({ run }, now) {
  run.start += now - run.paused;
  run.paused = null;
}

// Pausing the whole workout: its time, a rest, and an exercise that runs. A set without a limit goes on: it has no time to hold.
export const trainedFor = ({ start, paused }, now) => Math.max(0, (paused ?? now) - start);
export function pauseWorkout(session, now) {
  if (session.paused) return;
  session.paused = now;
  if (session.run) pauseRun(session, now);
}
export function resumeWorkout(session, now) {
  const { paused, run, rest } = session;
  if (!paused) return;
  session.start += now - paused;
  if (rest) rest.end += now - paused;
  if (run?.paused === paused) resumeRun(session, now); // not one you had paused by itself
  delete session.paused;
  session.resumed = now;
}

// Ends the work before its time. A hold is logged with its whole seconds; before the first one there is nothing to log.
export function endWork(session, now) {
  const { entry, gone, open } = runAt(session, now);
  if (entry.count !== "time") return worked(session, now, { early: !open }); // without a limit this is just how a set ends
  return gone >= 1 ? worked(session, now, { seconds: Math.floor(gone), early: true }) : undefined;
}
export const endRest = (session, now) => go(session, "ready", now, { ...turn(nextTurn(session, runAt(session, now).entry)), wait: true });
// Start, after something was ended early: 3 seconds, and then what was waiting.
export const startNext = (session, now) => go(session, "ready", now, session.run.then ? { then: session.run.then, ...resting(session.run) } : {});

// More or less time for the part that counts now, and only for this one. A hold is logged with the time it really took.
export const canAdd = ({ kind, open }) => kind === "rest" || (kind === "work" && !open);
export function addToRun(session, by, now) {
  const { entry, kind, set, side, held, gone, left, length, open } = runAt(session, now);
  const { run } = session;
  if (!canAdd({ kind, open })) return;
  if (kind === "work" && entry.count === "time") {
    const it = entry.sets[set];
    const was = it.amount;
    const goal = it.goal ?? was;
    it.amount = Math.max(1, Math.ceil(gone), was + by);
    if (it.amount === goal) delete it.goal;
    else it.goal = goal;
    if (side === 2 && it.amount > was) run.held = held ?? was; // the first side was shorter
    return;
  }
  run.extra = (run.extra ?? 0) + Math.max(-left, Math.min(by, 3600 - length));
}
// Stops the whole run. Sets that are done stay, and so do the seconds of a hold under way.
export function stopRun(session, now) {
  const { entry, kind, set, side, held, gone } = runAt(session, now);
  const seconds = kind === "work" && gone >= 1 ? Math.floor(gone) : 0;
  const kept = seconds && held ? Math.min(seconds, held) : seconds || held || (side === 2 && entry.sets[set].amount);
  if (entry.count === "time" && kind !== "rest" && session.run.then !== "rest" && kept) {
    heldFor(entry.sets[set], kept);
    tickSet(entry, set, now);
  }
  const it = entry.sets[set];
  if (it && !it.at && it.goal !== undefined) { // time added to a set that was not done doesn't stay
    it.amount = it.goal;
    delete it.goal;
  }
  session.run = null;
  session.rest = null;
}
// Sets can be ticked, added and removed while the exercise runs. Call this after such a change: it goes on from where that leaves it.
// "just" is the set that was ticked by hand, of the exercise "by": its rest starts anew.
export function fitRun(session, now, just, by) {
  const { run } = session;
  if (!run) return;
  const entry = session.exercises.find((e) => e.id === run.entry);
  const next = entry && nextTurn(session, entry);
  if (!next) {
    session.run = null;
    return;
  }
  const set = entry.sets[run.set];
  const paused = pauseOf(session, now);
  const from = paused ?? now;
  const rested = run.kind === "rest" || run.then === "rest";
  const ticker = by ?? entry;
  if (rested && ticker.sets[just]?.at) {
    const after = nextTurn(session, ticker);
    if (after.seconds) go(session, "rest", from, { entry: ticker.id, set: just, paused, ...resting(after) });
    else go(session, "ready", from, { ...turn(after), paused });
    return;
  }
  if (rested && set?.at) { // the same rest, but another exercise may come after it now, and then it can be the short or the long one
    if ((run.gap ?? "rest") === next.gap) return;
    delete run.gap;
    Object.assign(run, resting(next));
    const { gone, length } = runAt(session, now);
    if (!run.wait && gone > length) run.start = (run.paused ?? now) - length * 1000;
    return;
  }
  if (!rested && set && !set.at && !entry.skipped) return;
  const rests = !rested && !entry.skipped && set?.at && next.seconds;
  const waits = run.wait && !rests; // what waited for Start still does
  go(session, rests ? "rest" : "ready", from, { ...(rests ? { set: run.set, side: 1, held: null, ...resting(next) } : turn(next)), ...(waits ? { wait: true } : { paused }) });
}
// Another rest or work time, also while it counts. When more than the new time is gone already, that part ends now: without this, all
// that "should" have happened since then would be logged too. A set that gets a limit, or loses it, counts from the start again.
export function setTimes(session, entry, times, now, open = false) {
  if (session?.run?.entry === entry.id) moveRun(session, now);
  const mine = () => session?.run?.entry === entry.id;
  const was = mine() && runAt(session, now).open;
  Object.assign(entry, times);
  if (!mine()) return;
  const { run } = session;
  run.open = open;
  if (runAt(session, now).open !== was && run.kind === "work") return void Object.assign(run, { start: now, paused: null });
  const { gone, length, paused } = runAt(session, now);
  if (gone > length) session.run.start = (paused ?? now) - length * 1000;
}
// Corrects a set that was just done. Another weight also counts for the sets still to do; fewer reps don't, now or next time.
export function correctSet(entry, index, change) {
  const { kg, band, amount, goal = amount } = entry.sets[index];
  Object.assign(entry.sets[index], change, { goal }); // next time it asks for what was planned
  if (entry.sets[index].amount === goal) delete entry.sets[index].goal;
  if (!("kg" in change) && !("band" in change)) return;
  for (const set of entry.sets) if (!set.at && set.kg === kg && set.band === band) Object.assign(set, { kg: entry.sets[index].kg, band: entry.sets[index].band });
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
  if (live?.run && !live.exercises.some((e) => e.id === live.run.entry)) live.run = null;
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
  const askedOf = (plan) => ({ sets: plan.sets, different: plan.different, rest: plan.rest, added: plan.added, sides: plan.sides, work: plan.work ?? 0, move: plan.move ?? 10 });
  // The place in Program that asks for this exercise, unless another exercise in the workout has it.
  const placeFor = (plans, exercise, others) => plans.find((p) => p.exercise === exercise.id && !others.some((e) => e.plan === p.id));
  function entryFor(exercise, { plan, workout, from } = {}) {
    const here = lastHere(exercise.id, workout, plan?.id, from);
    const old = here || lastEntry(exercise.id, from);
    const asked = plan ? askedOf(plan) : null;
    // Last time counts, unless Program was changed since: then Program does, and only the weight comes from last time.
    const again = old && (!asked || (here && JSON.stringify(here.asked) === JSON.stringify(asked)));
    const base = again ? old : asked ?? newPlan(exercise);
    const goals = again ? old.planned.goals : base.sets;
    const count = again ? old.planned.sets : base.sets.length;
    const { name, category, with: how, count: counts } = exercise;
    const entry = {
      id: crypto.randomUUID(), exercise: exercise.id, plan: plan?.id ?? null, name, category, with: how, count: counts, different: base.different, rest: base.rest,
      added: Boolean(base.added), sides: Boolean(base.sides), work: base.work ?? 0, superset: plan?.superset ?? null, move: base.move ?? 10, asked, started: false, skipped: false,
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

  // The exercises of a workout, those that go together evened out.
  function filled(workout, from = () => undefined) {
    const made = workout.exercises.map((plan) => entryFor(exercises.get(plan.exercise), { plan, workout: workout.id, from: from(plan) }));
    evenOut({ circuit: workout.circuit, exercises: made });
    return made;
  }

  // Changes the history. A workout that is open but not started then gets the new numbers, except where you changed something.
  function rewrite(change) {
    const plans = pending?.source ? JSON.parse(pending.source).exercises : [];
    const same = ({ id, skipped, ...rest }) => JSON.stringify(rest);
    const again = () => {
      const all = pending?.source ? filled(JSON.parse(pending.source)) : [];
      return (e) => all.find((f) => f.plan === e.plan && f.exercise === e.exercise) ?? entryFor(exercises.get(e.exercise), { plan: plans.find((p) => p.id === e.plan), workout: pending.workout });
    };
    let fresh = again();
    const untouched = (pending?.exercises ?? []).filter((e) => exercises.get(e.exercise) && same(e) === same(fresh(e)));
    change();
    fresh = again();
    for (const e of untouched) {
      const { id, skipped, ...now } = fresh(e);
      Object.assign(e, now);
    }
  }

  const session = (more) => ({ id: crypto.randomUUID(), workout: null, program: null, name: "Free workout", tone: null, start: null, end: null, rest: null, run: null, exercises: [], circuit: null, ...more });

  return {
    entryFor, before,
    // Without a time limit for its sets: turned off for this exercise, or for all of them in Settings.
    isOpen: ({ count, work }) => count !== "time" && !(settings.get("work") && work),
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
        circuit: workout.circuit ? { ...workout.circuit } : null, exercises: filled(workout) }) };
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
    // Back to what Program asks for ("plans"), it takes its place there again, so next time looks at this workout.
    swap(entry, exercise, plans = []) {
      const { exercises: list } = live ?? pending;
      if (!list.includes(entry)) return undefined; // already swapped
      const own = entryFor(exercise);
      const todo = entry.sets.filter((s) => !s.at);
      if (!lastEntry(exercise.id) && exercise.count === entry.count) for (const s of own.sets) s.amount = todo[0]?.amount ?? s.amount;
      setSetCount(own, Math.max(1, todo.length));
      Object.assign(own, { rest: entry.rest, superset: entry.superset, move: entry.move, ...(entry.own ? { own: entry.own } : {}) });
      if (own.count !== "time" && entry.count !== "time" && !lastEntry(exercise.id)) own.work = entry.work;
      const first = entry.instead ?? entry.name;
      if (first !== own.name) own.instead = first;
      const part = ticked(entry);
      if (part.length) own.earlier = part.length + (entry.earlier ?? 0);
      const place = placeFor(plans, exercise, part.length ? list : list.filter((e) => e !== entry));
      if (place) Object.assign(own, { plan: place.id, asked: askedOf(place) });
      if (part.length) Object.assign(entry, { planned: plannedOf(entry), sets: part, skipped: false }); // next time it asks for all of them again
      list.splice(list.indexOf(entry) + (part.length ? 1 : 0), part.length ? 0 : 1, own);
      return own;
    },
    // Keeps what was ticked and calls the rest skipped. Gives the id, or nothing when no set was done: then nothing is kept.
    finish: (now) => inTurn(async () => {
      if (!live) return undefined;
      const { paused, resumed = 0, ...rest } = live;
      const { id } = rest;
      const stopped = paused ?? now;
      const all = live.exercises.flatMap(ticked).map((s) => s.at);
      if (!all.length) {
        await write(undefined, id);
        live = undefined;
        return undefined;
      }
      const touched = Math.max(resumed, ...all);
      tidy(live.exercises);
      const ready = await write({ ...rest, end: Math.max(live.start + 1000, stopped - touched > LEFT_ALONE ? touched : stopped), rest: null, run: null,
        exercises: live.exercises.map(({ own, earlier, ...e }) => ({ ...e, skipped: !isDone(e), planned: { ...(e.planned ?? plannedOf(e)), ...(own ? nextTime(e, own) : {}), here: e.sets.length }, sets: ticked(e), rest: own?.rest ?? e.rest })) }, id, kept);
      done.push(ready);
      done.sort((a, b) => a.start - b.start);
      live = undefined;
      return id;
    }),
    // A workout you forgot to log, with last time's numbers. Nothing is saved before "record".
    forgotten(program, workout, day, minutes, now) {
      const [year, month, date] = day.split("-").map(Number);
      const start = day === dayOf(now) ? Math.max(new Date(year, month - 1, date).getTime(), now - minutes * 60e3) : new Date(year, month - 1, date, 12).getTime();
      const made = session({ workout: workout.id, program: program.id, name: workout.name, tone: workout.tone, circuit: workout.circuit ? { ...workout.circuit } : null, start, end: start + minutes * 60e3, day });
      const earlier = done.filter((s) => s.start < start);
      const then = (plan) => (entriesOf(plan.exercise, earlier).length ? earlier : done); // the numbers of that time
      made.exercises = filled(workout, then).map((entry) => {
        for (const set of entry.sets) set.at = start;
        return { ...entry, started: true, planned: { ...plannedOf(entry), here: entry.sets.length } };
      });
      return made;
    },
    // An exercise for a workout of the past, all sets done, with the numbers of that time. Instead of "old" it keeps its sets and reps.
    // "sets": how many the others in its superset or circuit have.
    // The workout is a copy: nothing is saved before "record". "plans" is what Program asks for in that workout. "was" is what was there
    // before any swap: going back to it gives everything back.
    pastEntry(past, exercise, old, plans = [], sets = 0) {
      if (old?.was?.exercise === exercise.id) return { ...structuredClone(old.was), superset: old.superset, move: old.move }; // the links as they are now
      const others = done.filter((s) => s.id !== past.id);
      const earlier = others.filter((s) => s.start < past.start);
      const plan = placeFor(plans, exercise, past.exercises.filter((e) => e !== old));
      const own = entryFor(exercise, { plan, workout: past.workout, from: entriesOf(exercise.id, earlier).length ? earlier : others });
      if (old) {
        const same = own.count === old.count;
        if (old.sets.length) own.sets = old.sets.map(({ amount }, i) => ({ ...(own.sets[i] ?? own.sets.at(-1)), ...(same ? { amount } : {}) }));
        Object.assign(own, { rest: old.rest, different: old.different, superset: old.superset, move: old.move });
        const first = old.instead ?? old.name;
        if (first !== own.name) own.instead = first;
        own.was = old.was ?? structuredClone(old);
      }
      if (!old) own.superset = null;
      if (sets && !old?.sets.length) setSetCount(own, sets);
      for (const set of own.sets) set.at = past.start;
      return { ...own, started: true, planned: { ...plannedOf(own), here: own.sets.length } };
    },
    // Saves a workout that was corrected or added afterwards.
    record: (changed) => inTurn(async () => {
      const ready = await write({ ...changed, exercises: changed.exercises.map(({ was, ...e }) => {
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
