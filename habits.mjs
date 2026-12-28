// Body weight, the two daily ticks, and what Habit works out from the workouts done. Days are text, "2026-12-28", in local time.
import { bestOf, dayOf, loadKind, lastWords } from "./sessions.mjs";

// Days

export function dateOf(day) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}
export const isDay = (text) => /^\d{4}-\d\d-\d\d$/.test(text ?? "") && dayOf(dateOf(text)) === text;
const plus = (day, days) => { const d = dateOf(day); return dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)); };
const weekday = (day) => (dateOf(day).getDay() + 6) % 7; // Monday is 0
export const weekOf = (day) => Array.from({ length: 7 }, (_, i) => plus(day, i - weekday(day)));
// The first day of the month, or of the month that many months earlier.
export const monthStart = (day, back = 0) => { const d = dateOf(day); return dayOf(new Date(d.getFullYear(), d.getMonth() - back, 1)); };
export function monthOf(day) {
  const first = dateOf(monthStart(day));
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return Array.from({ length }, (_, i) => plus(dayOf(first), i));
}
export const blanksBefore = weekday;

// Totals

export function totals(done, from, to) {
  const list = done.filter((s) => s.day >= from && s.day <= to);
  return { workouts: list.length, days: new Set(list.map((s) => s.day)), minutes: Math.round(list.reduce((sum, s) => sum + s.end - s.start, 0) / 60e3) };
}
// "45 min", "9 h 40", "108 h"
export function hours(minutes) {
  if (minutes && minutes < 60) return `${minutes} min`;
  if (minutes >= 6000) return `${Math.round(minutes / 60)} h`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60}` : ""}`;
}

// The last 12 months as dots, six months to a row. A column is a week. The gaps between months fill what is left of the width.
export function yearDots(today, days, width = 360, step = 10) {
  const months = Array.from({ length: 12 }, (_, i) => monthOf(monthStart(today, 11 - i)));
  const names = [];
  const dots = [];
  for (const [row, six] of [months.slice(0, 6), months.slice(6)].entries()) {
    const columns = six.map((all) => Math.ceil((weekday(all[0]) + all.length) / 7));
    const gap = (width - step * columns.reduce((a, b) => a + b)) / 5;
    let left = 0;
    for (const [i, all] of six.entries()) {
      names.push({ day: all[0], x: left + 1, y: row * 110 + 12 });
      for (const [n, day] of all.entries()) {
        const place = weekday(all[0]) + n;
        if (day <= today) dots.push({ x: left + step / 2 + Math.floor(place / 7) * step, y: row * 110 + 27 + (place % 7) * step, on: days.has(day) });
      }
      left += columns[i] * step + gap;
    }
  }
  return { names, dots };
}

// Weight. A line needs two points: with one weigh-in in the period, it starts at the one before.
export function weightIn(all, from, to) {
  const inside = all.filter((w) => w.date >= from && w.date <= to);
  const before = all.findLast((w) => w.date < from);
  const points = inside.length === 1 && before ? [before, ...inside] : inside;
  return { points, change: points.length > 1 ? Math.round((points.at(-1).kg - points[0].kg) * 10) / 10 : undefined };
}
// Where the points go, spread by date. Changes under a kilo stay small, so an ordinary day doesn't look like a cliff.
export function lineOf(points, width, height, edge) {
  const times = points.map((p) => dateOf(p.date).getTime());
  const kgs = points.map((p) => p.kg);
  const [low, high] = [Math.min(...kgs), Math.max(...kgs)];
  const span = Math.max(1, high - low);
  const top = (high + low + span) / 2;
  return points.map((p, i) => ({
    x: Math.round(edge + ((times[i] - times[0]) / (times.at(-1) - times[0])) * (width - 2 * edge)),
    y: Math.round(edge + ((top - p.kg) / span) * (height - 2 * edge)),
  }));
}
export const proteinGoal = (kg, perKg) => Math.round((kg * perKg) / 5) * 5;

// Progress

// Every workout with this exercise, oldest first: its best set, how that one was done, and all sets in words. It can be in a
// workout twice, once with added kg and once without.
export const timesOf = (done, id) => done.flatMap(({ id: session, day, exercises }) => {
  const entries = exercises.filter((e) => e.exercise === id && e.sets.length);
  const sets = entries.flatMap((e) => e.sets);
  if (!sets.length) return [];
  const best = bestOf(sets, entries[0].count === "time");
  const alike = entries.every((e) => loadKind(e) === loadKind(entries[0]));
  const words = alike ? lastWords(entries[0], sets) : entries.map((e) => lastWords(e)).join(", then ");
  return [{ session, day, entry: entries.find((e) => e.sets.includes(best)), sets, best, words }];
});
// Every exercise ever done, the ones you do most first.
export function exercisesDone(done) {
  const ids = new Set(done.toReversed().flatMap((s) => s.exercises.filter((e) => e.sets.length).map((e) => e.exercise)));
  return [...ids].map((id) => ({ id, times: timesOf(done, id) })).sort((a, b) => b.times.length - a.times.length);
}
// The bars of an exercise: 0 to 1 high, with the number under it. By weight if there ever was any, or else by reps or time.
export function barsOf(times) {
  const { entry } = times.at(-1);
  const timed = entry.count === "time";
  const loaded = times.some(({ best }) => (best.kg && !timed) || best.band);
  const unit = timed ? "seconds" : "reps";
  if (!loaded) {
    const most = Math.max(...times.map((t) => t.best.amount));
    return { title: timed ? "Longest hold, seconds" : "Most reps in a set", unit, bars: times.map(({ best }) => ({ part: best.amount / most, text: String(best.amount) })) };
  }
  const banded = times.some(({ best }) => best.band);
  const of = ({ kg, amount }) => (timed ? amount : kg ?? 0);
  const most = Math.max(1, ...times.filter((t) => !t.best.band).map((t) => of(t.best)));
  // Any band is below no band, and the thicker it is the lower.
  const partOf = (best) => (best.band ? 0.5 - best.band / 100 : banded ? 0.55 + 0.45 * (of(best) / most) : of(best) / most);
  const kind = timed ? unit : loadKind(entry) === "kg" ? "kg" : "added kg";
  return { title: `${timed ? "Longest hold" : "Heaviest set"}, ${kind}${banded ? " or band" : ""}`, unit: kind, bars: times.map(({ best }) => ({ part: Math.max(0.04, partOf(best)), text: best.band ? `${best.band} mm` : String(of(best)) })) };
}

// What is saved: one weight and one line of ticks for a day.
export const isWeight = (w) => isDay(w.date) && Number.isFinite(w.kg);

export async function loadHabits(data) {
  const weights = (await data.all("weights")).filter(isWeight).sort((a, b) => (a.date < b.date ? -1 : 1));
  const kept = new Map((await data.all("ticks")).map((t) => [t.date, t])); // what is saved
  const ticks = new Map(kept); // what is shown
  return {
    weights: () => [...weights],
    // The latest, or the one that counted on that day.
    weight: (day) => (day ? weights.findLast((w) => w.date <= day) ?? weights[0] : weights.at(-1)),
    async setWeight(date, kg) {
      await data.put("weights", { date, kg });
      const at = weights.findIndex((w) => w.date >= date);
      weights.splice(at < 0 ? weights.length : at, weights[at]?.date === date ? 1 : 0, { date, kg });
    },
    ticked: (date, name) => Boolean(ticks.get(date)?.[name]),
    async tick(date, name, on) {
      const show = (line, value) => ticks.set(date, { creatine: false, protein: false, ...line, date, [name]: value });
      show(ticks.get(date), on); // at once, so ticking both quickly keeps both
      try {
        // Only this tick: the other one may have been changed in another opened copy.
        kept.set(date, await data.change("ticks", date, (line) => ({ creatine: false, protein: false, ...line, date, [name]: on })));
      } catch (error) {
        show(ticks.get(date), Boolean(kept.get(date)?.[name]));
        throw error;
      }
    },
  };
}
