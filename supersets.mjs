// Supersets: exercises done in turns. A superset is only a mark: things next to each other in a list with the same "superset"
// belong together. They share the number of sets, the rest after the last one, and the time to move in between.
//
// The same rules for what Program asks for, a workout under way and one from the past. "resize" gives one of them another number of
// sets, because that differs. It can also say how many sets one counts for ("count") and be told that one is about to join a superset
// ("joins"). Without "resize", as in Habit, only the links change and never a number. Each of these changes the list it gets.

export const MOVE = 10; // seconds, to start with

// The list in parts: a superset, or exercises on their own: [{ superset (its id, or null), items }]
export function partsOf(list) {
  const parts = [];
  for (const item of list) {
    const superset = item.superset ?? null;
    if (parts.length && parts.at(-1).superset === superset) parts.at(-1).items.push(item);
    else parts.push({ superset, items: [item] });
  }
  return parts;
}
export const matesOf = (list, item) => (item.superset ? list.filter((i) => i.superset === item.superset) : [item]);

// All of a superset get these numbers. Without any, those of its first exercise.
export function share(items, resize, { sets = items[0].sets.length, rest = items[0].rest, move = items[0].move } = {}) {
  for (const item of items) {
    resize(item, sets);
    Object.assign(item, { rest, move });
  }
}
// One that joins gets the numbers of those that are there already. They stay as they are.
function follow(item, mates, resize) {
  if (!resize) return;
  const count = resize.count ?? ((i) => i.sets.length);
  const those = mates.filter((i) => i !== item && !i.planned); // not the sets that were done before a swap
  const [first] = those.length ? those : mates.filter((i) => i !== item);
  if (!first) return;
  resize.joins?.(item);
  resize(item, Math.max(...(those.length ? those : [first]).map(count)));
  Object.assign(item, { rest: first.rest, move: first.move });
}
// One exercise left is a normal one again. "keep" is a superset that was only just begun.
export function tidy(list, keep) {
  for (const { superset, items } of partsOf(list)) if (superset && items.length === 1 && superset !== keep) items[0].superset = null;
}

// The link button: in a superset of its own, or out of the one it is in, to just below it.
export function toggle(list, item) {
  if (!item.superset) {
    item.superset = crypto.randomUUID();
    return;
  }
  const mates = matesOf(list, item);
  item.superset = null;
  if (mates.length > 1 && mates.at(-1) !== item) {
    list.splice(list.indexOf(item), 1);
    list.splice(list.indexOf(mates.at(-1)) + 1, 0, item);
  }
  tidy(list);
}
// Puts it in the superset with that id, after its last exercise.
export function join(list, item, superset, resize) {
  const mates = list.filter((i) => i !== item && i.superset === superset);
  const at = list.indexOf(item);
  if (at >= 0) list.splice(at, 1);
  list.splice(list.indexOf(mates.at(-1)) + 1, 0, item);
  item.superset = superset;
  follow(item, mates, resize);
}
// Dropped on top of another exercise: the two are linked, and it comes right after that one.
export function link(list, item, target, resize) {
  if (item === target) return;
  target.superset ??= crypto.randomUUID();
  put(list, item, target, "below", resize);
}
// Dropped above or below another one. Next to one in a superset it joins that. "outside" is before the whole superset.
// "alone" is one that can't join any more, because it is done: it goes before or after the whole superset.
export function put(list, item, target, where, resize, alone = false) {
  if (item === target) return;
  if (alone && target.superset && item.superset !== target.superset) {
    const mates = matesOf(list, target);
    item.superset = null;
    list.splice(list.indexOf(item), 1);
    list.splice(where === "below" ? list.indexOf(mates.at(-1)) + 1 : list.indexOf(mates[0]), 0, item);
    return tidy(list);
  }
  list.splice(list.indexOf(item), 1);
  list.splice(list.indexOf(target) + (where === "below" ? 1 : 0), 0, item);
  const joins = where === "outside" ? null : target.superset ?? null;
  const joined = joins && item.superset !== joins;
  item.superset = joins;
  if (joined) follow(item, matesOf(list, item), resize);
  return tidy(list);
}
// A whole superset, moved to before or after what "target" is part of.
export function putAll(list, superset, target, where) {
  const items = list.filter((i) => i.superset === superset);
  if (items.includes(target)) return;
  const others = matesOf(list, target);
  const rest = list.filter((i) => !items.includes(i));
  rest.splice(where === "below" ? rest.indexOf(others.at(-1)) + 1 : rest.indexOf(others[0]), 0, ...items);
  list.splice(0, list.length, ...rest);
}
// To the very end, on its own.
export function putLast(list, item) {
  list.splice(list.indexOf(item), 1);
  list.push(item);
  item.superset = null;
  tidy(list);
}
// One step up (-1) or down (1). At the edge of a superset it goes in or out first.
export function nudge(list, item, step, resize, alone = false) {
  const at = list.indexOf(item);
  const next = list[at + step];
  if (item.superset && next?.superset !== item.superset) {
    item.superset = null;
    tidy(list);
    return true;
  }
  if (!next) return false;
  if (!item.superset && next.superset) {
    if (alone) put(list, item, next, step < 0 ? "above" : "below", resize, true);
    else {
      item.superset = next.superset;
      follow(item, matesOf(list, item), resize);
    }
    return true;
  }
  [list[at], list[at + step]] = [next, item];
  return true;
}
