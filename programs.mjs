// Programs, their workouts, and what each exercise asks for. A program is saved as one whole, workouts included, so a save
// can never be half done.
//
// Program: { id, name, workouts: [workout] }      Which one is in use is the setting "program".
// Workout: { id, name, tone, exercises: [plan], circuit: null or { rounds, between, after (seconds of rest) } }
//          In a circuit every exercise has a set for each round, and its own rest is not used.
// Plan:    { id, exercise (its id), sets: [reps or seconds, one per set], different, rest (seconds), added, sides,
//            work (seconds of work for each set of reps, 0 for no limit: you say when a set is done),
//            superset (an id shared with the ones next to it, or null), move (seconds to get to the next one of the superset) }

import { MOVE, matesOf } from "./supersets.mjs";

export const LONGEST_NAME = 40;
const TONES = ["blue", "coral", "purple", "orange", "green"];

export const cleaned = (name) => name.trim().replace(/\s+/g, " ").slice(0, LONGEST_NAME).trim();
export const newProgram = (name = "") => ({ id: crypto.randomUUID(), name, workouts: [] });

// The first color this program does not use yet, or the least used one.
export function nextTone({ workouts }) {
  const used = (tone) => workouts.filter((w) => w.tone === tone).length;
  return TONES.reduce((best, tone) => (used(tone) < used(best) ? tone : best));
}
export const newWorkout = (program) => ({ id: crypto.randomUUID(), name: "", tone: nextTone(program), exercises: [], circuit: null });
export const newCircuit = () => ({ rounds: 3, between: 15, after: 120 });

export const newPlan = ({ id, count, added, sides }) => ({
  id: crypto.randomUUID(), exercise: id, sets: Array(3).fill(count === "time" ? 30 : 10), different: false, rest: 90, added, sides, work: count === "time" ? 0 : 40, superset: null, move: MOVE,
});

// "Pull day" becomes "Pull day 2", or the next number that is free.
export function copyName(name, taken) {
  const base = name.replace(/ \d+$/, "");
  for (let n = 2; ; n++) {
    const next = `${base.slice(0, LONGEST_NAME - String(n).length - 1).trim()} ${n}`;
    if (!taken.includes(next) && next !== name) return next;
  }
}
export const copyWorkout = (workout, program) => ({
  ...structuredClone(workout), id: crypto.randomUUID(), name: copyName(workout.name, program.workouts.map((w) => w.name)), tone: nextTone(program),
});
export const copyProgram = (program, all) => ({
  id: crypto.randomUUID(), name: copyName(program.name, all.map((p) => p.name)),
  workouts: structuredClone(program.workouts).map((w) => ({ ...w, id: crypto.randomUUID() })),
});

// A circuit has a set for every round.
export function setRounds(workout, rounds = workout.circuit.rounds) {
  workout.circuit.rounds = rounds;
  for (const plan of workout.exercises) plan.sets = setCount(plan.sets, rounds);
}

// Things in the order of these ids. New ones, which are not in it, come last.
export function inOrder(things, ids) {
  const at = ({ id }) => (ids.includes(id) ? ids.indexOf(id) : ids.length);
  return [...things].sort((a, b) => at(a) - at(b));
}

export const setCount = (sets, count) => Array.from({ length: count }, (_, i) => sets[i] ?? sets.at(-1));
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
// How long a workout took: with hours once there are any.
export const longClock = (s) => (s < 3600 ? clock(s) : `${Math.floor(s / 3600)}:${clock(s % 3600).padStart(5, "0")}`);
export const some = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

// "BW + weight, 3 × 6, rest 2:30". "timed" is the setting for work times. The time stays on one line with its word.
// "within" a "circuit" or "superset" the number of sets and the rest are said once, for all of them: "BW + weight, 6 reps".
export function describe({ sets, different, rest, added, sides, work }, { count }, timed = true, within) {
  const unit = count === "time" ? " s" : "";
  const target = different ? `${sets.join(", ")}${unit || " reps"}` : within ? `${sets[0]}${unit || (sets[0] === 1 ? " rep" : " reps")}` : `${sets.length} × ${sets[0]}${unit}`;
  if (within) return [added && "BW + weight", target, sides && "each side", within === "circuit" && timed && work && `${clock(work)}\u00a0work`].filter(Boolean).join(", ");
  return [added && "BW + weight", target, sides && "each side", timed && work && `${clock(work)}\u00a0work`, rest ? `rest\u00a0${clock(rest)}` : "no rest"].filter(Boolean).join(", ");
}

// A guess: 4 seconds a rep, the rests, and 2 minutes to get ready for each exercise. To the nearest 5 minutes.
export function minutes({ exercises, circuit }, exerciseOf, timed = true) {
  const seconds = exercises.reduce((sum, plan) => {
    const { exercise, sets, sides, work } = plan;
    const each = (exerciseOf(exercise).count === "time" ? 1 : 4) * (sides ? 2 : 1);
    const last = (circuit ? exercises : matesOf(exercises, plan)).at(-1) === plan;
    const rest = circuit ? (last ? circuit.after : circuit.between) : last ? plan.rest : plan.move;
    return sum + (circuit ? 0 : 120) + sets.reduce((all, n) => all + (timed && work ? work * (sides ? 2 : 1) : n * each) + rest, 0);
  }, circuit ? 60 : 0);
  return Math.max(5, Math.round(seconds / 300) * 5);
}

// One damaged entry must not keep the whole app from opening. It stays on the phone, but is not shown.
export const isProgram = (p) => typeof p.name === "string" && Array.isArray(p.workouts)
  && p.workouts.every((w) => Array.isArray(w?.exercises) && w.exercises.every((e) => Array.isArray(e?.sets) && e.sets.length));

export async function loadPrograms(data, settings) {
  const list = (await data.all("programs")).filter(isProgram);
  const sort = () => list.sort((a, b) => a.name.localeCompare(b.name));
  sort();
  const get = (id) => list.find((p) => p.id === id);

  // One change at a time, each made from what the one before it left. Otherwise two quick saves could undo each other.
  let last = Promise.resolve();
  const inTurn = (work) => (last = last.catch(() => {}).then(work));
  const change = (id, make) => inTurn(async () => {
    const next = structuredClone(make(get(id))); // later changes on the screen don't count until they are saved too
    await data.put("programs", next);
    const at = list.findIndex((p) => p.id === id);
    if (at < 0) list.push(next);
    else list[at] = next;
    sort();
  });
  return {
    all: () => [...list],
    get,
    active: () => get(settings.get("program")),
    use: (id) => settings.set("program", id),
    add: (program) => change(program.id, () => program),
    // A new name and order. What is in the workouts is saved on their own screen.
    arrange: (id, name, order) => change(id, (p) => ({ ...p, name, workouts: inOrder(p.workouts, order) })),
    saveWorkout: (id, workout) => change(id, (p) => ({ ...p, workouts: p.workouts.some((w) => w.id === workout.id)
      ? p.workouts.map((w) => (w.id === workout.id ? workout : w)) : [...p.workouts, workout] })),
    removeWorkout: (id, workoutId) => change(id, (p) => ({ ...p, workouts: p.workouts.filter((w) => w.id !== workoutId) })),
    remove: (id) => inTurn(async () => {
      await data.remove("programs", id);
      const at = list.findIndex((p) => p.id === id);
      if (at >= 0) list.splice(at, 1);
    }),
  };
}

// How big a workout is, in the same words everywhere.
export const sizeOf = ({ circuit, exercises }) => (circuit ? `Circuit, ${some(circuit.rounds, "round")}` : some(exercises.length, "exercise"));
