// A list of exercises where you make supersets: tap the link button, or hold an exercise and move it. Between two others it moves there,
// on top of another one the two are linked. On a keyboard: Alt with the arrow up or down. The rules are in supersets.mjs.
import { join, link, matesOf, nudge, partsOf, put, putAll, putLast, toggle } from "./supersets.mjs";
import { numberRow } from "./picker.mjs";
import { clock, some } from "./programs.mjs";
import { h } from "./ui.mjs";

const HOLD = 350; // ms
const HINT = "Hold an exercise to move it. Drop it on another to link them.";
const KEYS = { "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown" };
export { join };

// What is held and where it can go, in the element "host". Marks on the things in it: data-id for an exercise, data-top for the top of a
// superset (its id), data-end for what comes after the last one.
//   list, nameOf          the exercises, and what one is called
//   resize                gives an exercise another number of sets
//   canLink(item)         false for one that is done
//   draw                  shows the list again after a change
//   changed(what)         after a change
//   hint(text)            says what letting go would do, or nothing
//   fold                  gives a short list to show while one is held, for a long screen
export function linking(host, { list, nameOf, resize, canLink = () => true, draw, changed = () => {}, hint = () => {}, fold }) {
  const spoken = h("p", { class: "spoken", "aria-live": "polite" });
  const itemOf = (id) => list.find((i) => i.id === id);
  let from, timer, drag, y;
  let ended = -Infinity; // when the last one was let go

  function lift(grip) {
    const { id, top } = grip.dataset;
    let held = top ? grip.closest(".superset, .card") : grip;
    let grab = from.clientY - held.getBoundingClientRect().top;
    document.body.style.minHeight = `${document.documentElement.scrollHeight}px`; // so the page doesn't jump
    if (fold) {
      for (const el of host.children) el.hidden = true; // still there: the finger is on it
      const short = h("div", { class: "results folded" }, ...fold());
      host.append(short);
      const row = short.querySelector(top ? `[data-top="${top}"]` : `[data-id="${id}"]`);
      held = top ? row.closest(".superset") : row;
      grab = Math.min(grab, row.offsetHeight / 2);
      scrollBy(0, held.getBoundingClientRect().top - y + grab);
    }
    const box = held.getBoundingClientRect();
    held.classList.add("held");
    if (id) host.style.setProperty("--held", `${held.offsetHeight}px`); // the room it needs
    held.style.marginBottom = `${-box.height}px`; // the list closes behind it
    const shown = (query) => [...host.querySelectorAll(query)].filter((el) => !held.contains(el) && el.offsetHeight);
    const mates = id && itemOf(id).superset && matesOf(list, itemOf(id));
    const places = [
      ...shown("[data-id]").filter((el) => !top || !itemOf(el.dataset.id).superset).map((el) => ({ el, kind: "exercise" })),
      ...shown("[data-top]").filter((el) => !(mates?.length === 1 && el.dataset.top === mates[0].superset)).map((el) => ({ el: top ? el.closest(".superset, .card") : el, kind: "top", superset: el.dataset.top })),
      ...shown("[data-end]").map((el) => ({ el, kind: "end" })),
    ].map((place) => ({ ...place, box: place.el.getBoundingClientRect() }));
    drag = { held, id, top, grab, places, scroll: scrollY };
    host.setPointerCapture(from.pointerId);
    follow();
  }

  const clear = () => { for (const { el } of drag.places) el.classList.remove("onto", "gap-above", "gap-below"); };
  function over() {
    const { held, id, top, places, scroll, grab } = drag;
    const at = y + scrollY - scroll;
    const away = ({ box }) => Math.max(box.top - at, at - box.bottom, 0);
    const near = places.reduce((best, place) => (!best || away(place) < away(best) ? place : best), undefined);
    clear();
    held.style.transform = "none";
    if (near) {
      const part = (at - near.box.top) / near.box.height; // the middle half is "on top of", the edges are "between"
      const links = near.kind === "exercise" && id && canLink(itemOf(id)) && canLink(itemOf(near.el.dataset.id));
      drag.near = near;
      drag.where = near.kind === "end" || (near.kind === "top" && id) ? "above" : links ? (part < 0.25 ? "above" : part > 0.75 ? "below" : "onto") : part < 0.5 ? "above" : "below";
      near.el.classList.add(drag.where === "onto" ? "onto" : `gap-${drag.where}`);
    }
    // Under your finger, wherever the gap has pushed its own place in the list. To link, it snaps in just below the name it goes with.
    const own = held.getBoundingClientRect().top;
    const want = drag.where === "onto" ? near.el.getBoundingClientRect().top + near.box.height : y - grab;
    held.style.transform = `translateY(${want - own}px) scale(${top ? 1 : 1.03})`;
    const name = id ? nameOf(itemOf(id)) : "the superset";
    hint(drag.where === "onto" ? `Let go to link ${name} with ${nameOf(itemOf(near.el.dataset.id))}.` : `Let go to move ${name} here.`);
  }
  // Keeps going while it is held, so the page also scrolls when the finger rests near the edge.
  function follow() {
    if (!drag) return;
    if (!host.isConnected) return void stop(); // the screen changed
    if (Math.abs(y - from.clientY) > 8) drag.moved = true; // one near the edge doesn't run off when you lift it
    if (drag.moved && y < 90) scrollBy(0, -6);
    else if (drag.moved && y > innerHeight - 130) scrollBy(0, 6);
    over();
    requestAnimationFrame(follow);
  }

  function stop() {
    clearTimeout(timer);
    from = undefined;
    if (!drag) return undefined;
    const was = drag;
    clear();
    drag = undefined;
    was.held.classList.remove("held");
    was.held.style.transform = was.held.style.marginBottom = document.body.style.minHeight = "";
    host.style.removeProperty("--held");
    ended = performance.now();
    hint();
    return was;
  }
  function drop() {
    if (drag) over();
    const was = stop();
    if (!was) return;
    if (was.near) move(was);
    draw();
    const moved = was.id && host.querySelector(`[data-id="${was.id}"]`);
    if (fold) (moved || host.querySelector(`[data-top="${was.top}"]`))?.scrollIntoView({ block: "center" });
  }
  function move({ id, top, near, where }) {
    const before = JSON.stringify(list.map((i) => [i.id, i.superset]));
    const target = near.kind === "exercise" ? itemOf(near.el.dataset.id) : near.kind === "top" ? list.find((i) => i.superset === near.superset) : list.at(-1);
    if (top) putAll(list, top, target, near.kind === "end" ? "below" : where);
    else if (near.kind === "end") putLast(list, itemOf(id));
    else if (where === "onto") link(list, itemOf(id), target, resize);
    else put(list, itemOf(id), target, near.kind === "top" ? "outside" : where, resize, !canLink(itemOf(id)));
    if (before === JSON.stringify(list.map((i) => [i.id, i.superset]))) return;
    if (where === "onto") spoken.textContent = `${nameOf(itemOf(id))} linked with ${nameOf(target)}`;
    else if (top) sayAll(top);
    else say(itemOf(id));
    changed("The order");
  }
  const say = (item) => { spoken.textContent = `${nameOf(item)}, ${list.indexOf(item) + 1} of ${list.length}${item.superset ? ", in a superset" : ""}`; };

  const allOf = (superset) => list.filter((i) => i.superset === superset);
  const sayAll = (superset) => { const all = allOf(superset); spoken.textContent = `Superset, ${namesOf(all.map(nameOf))}, ${list.indexOf(all[0]) + 1} of ${list.length}`; };

  host.addEventListener("pointerdown", (e) => {
    if (from || e.button) return;
    ended = -Infinity;
    const grip = e.target.closest("[data-id], [data-top]");
    if (!grip || e.target.closest(fold ? "button, a" : ".join")) return;
    from = e;
    y = e.clientY;
    timer = setTimeout(() => lift(grip), HOLD);
  });
  host.addEventListener("pointermove", (e) => {
    if (!from || e.pointerId !== from.pointerId) return;
    if (drag) y = e.clientY;
    else if (Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 8) stop(); // scrolling, not holding
  });
  host.addEventListener("pointerup", (e) => { if (e.pointerId === from?.pointerId) { if (drag) y = e.clientY; drop(); } });
  host.addEventListener("pointercancel", (e) => { if (e.pointerId === from?.pointerId && stop()) draw(); }); // nothing was let go: as it was
  host.addEventListener("touchmove", (e) => { if (drag) e.preventDefault(); }, { passive: false }); // the page stays still
  host.addEventListener("contextmenu", (e) => { if (from) e.preventDefault(); });
  // Letting go must not open the exercise. Safari can send that click a little later.
  host.addEventListener("click", (e) => { if (performance.now() - ended < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
  host.addEventListener("keydown", (e) => {
    const row = e.target.closest("[data-id], [data-top]");
    if (!row || !e.altKey || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const { top } = row.dataset;
    if (top) { // the whole superset
      const all = allOf(top);
      const up = e.key === "ArrowUp";
      const next = up ? list[list.indexOf(all[0]) - 1] : list[list.indexOf(all.at(-1)) + 1];
      if (!next) return;
      putAll(list, top, next, up ? "above" : "below");
      draw();
      host.querySelector(`[data-top="${top}"]`)?.focus();
      sayAll(top);
      changed("The order");
      return;
    }
    const item = itemOf(row.dataset.id);
    if (!nudge(list, item, e.key === "ArrowUp" ? -1 : 1, resize, !canLink(item))) return;
    draw();
    host.querySelector(`[data-id="${item.id}"] :is(a, button)`)?.focus();
    say(item);
    changed("The order");
  });

  // The link button of one exercise.
  function button(item, look = "join") {
    const name = nameOf(item);
    return h("button", { type: "button", class: look, "aria-pressed": Boolean(item.superset), "aria-label": `Superset, ${name}`, ...(fold ? KEYS : {}), onclick: () => {
      toggle(list, item);
      draw();
      host.querySelector(`[data-id="${item.id}"] .join`)?.focus({ preventScroll: true });
      spoken.textContent = item.superset ? `${name} is in a superset now. Add an exercise to it.` : `${name} is on its own again.`;
      changed("The superset");
    } }, h("span", { class: "icon icon-link" }));
  }
  return { spoken, button };
}

// What a superset is called and its numbers, the same in Program and Workout.
export const namesOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);
export const supersetWords = (sets, rest) => `Superset, ${some(sets, "set")}${rest ? `, rest ${clock(rest)}` : ""}`;
// "to" gets each change. "least" is the fewest sets it can have.
export const supersetCard = ({ sets, move, rest }, to, least = 1) => h("section", { class: "card numbers", "aria-label": "Superset" },
  numberRow("count", "Sets", sets, (v) => to({ sets: v }), { steps: true, least }),
  numberRow("time", "Time to move", move, (v) => to({ move: v })),
  numberRow("time", "Rest", rest, (v) => to({ rest: v })));
export const supersetScreen = (top, names, numbers, done, least) => [
  top,
  h("p", { class: "muted" }, namesOf(names)),
  supersetCard(numbers, (change) => Object.assign(numbers, change), least),
  h("p", { class: "muted" }, "Time to move is between the exercises. Rest comes after the last one."),
  h("button", { type: "button", class: "button button-main", onclick: done }, "Done"),
];

// The cards of such a list. toRow(item, within a superset) gives its row, "side" what is on its right instead of the link button.
export function linkedCards(list, { toRow, side = () => [], top, addTo, end = [] }) {
  const cards = partsOf(list).map(({ superset, items }) => {
    const rows = items.map((item) => {
      const row = toRow(item, Boolean(superset));
      row.removeAttribute("data-id"); // the whole line is what you hold
      return h("div", { class: "linkable", "data-id": item.id }, row, ...side(item));
    });
    return superset ? h("section", { class: "card superset", "aria-label": "Superset" }, top(items, superset), ...rows, ...(addTo ? [addTo(superset)] : []))
      : h("section", { class: "card", "aria-label": "Exercises" }, ...rows);
  });
  if (end.length) {
    if (!cards.length || cards.at(-1).matches(".superset")) cards.push(h("section", { class: "card", "aria-label": "Exercises" }));
    cards.at(-1).append(...end);
  }
  return cards;
}

const more = (href, look, marks = {}) => h("a", { class: `list-row ${look}`, href, draggable: "false", ...marks }, h("span", {}, "Add exercise"), h("span", { class: "icon icon-plus" }));
export const addRow = (href) => more(href, "", { "data-end": "" });
export const addSmall = (href) => more(href, "add-small", { "aria-label": "Add exercise to the superset" });

// The whole part of a screen: the cards with their link buttons, and the hint below them.
//   about(items)              what the top line of a superset says
//   settings(id), addTo(id)   addresses: its numbers, and adding an exercise to it
//   add                       the address for adding one at the end
//   linkOf(item)              false for one that shows its mark instead of a link button
export function linkedList({ list, nameOf, toRow, about, settings, addTo, add, linkOf = () => true, resize, changed }) {
  const host = h("div", { class: "results" });
  const hint = h("p", { class: "muted" });
  const say = (text = list.length > 1 ? HINT : "") => { if (hint.textContent !== text) hint.textContent = text; hint.hidden = !text; };
  const { spoken, button } = linking(host, { list, nameOf, resize, canLink: linkOf, draw, changed, hint: say });
  function draw() {
    host.replaceChildren(...linkedCards(list, {
      toRow: (item, within) => { const row = toRow(item, within); for (const [k, v] of Object.entries({ draggable: "false", ...KEYS })) row.setAttribute(k, v); return row; },
      side: (item) => (linkOf(item) ? [button(item)] : []),
      top: (items, id) => h("a", { class: "list-row superset-top", href: settings(id), "data-top": id, draggable: "false", ...KEYS }, h("span", { class: "muted" }, about(items)), h("span", { class: "icon icon-chevron-right" })),
      addTo: (id) => addSmall(addTo(id)),
      end: [addRow(add)],
    }));
    say();
  }
  draw();
  return [host, hint, spoken];
}
