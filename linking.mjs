// A list of exercises where you make supersets: tap the link button, or hold an exercise and move it. Between two others it moves there,
// on top of another one the two are linked. On a keyboard: Alt with the arrow up or down. The rules are in supersets.mjs.
import { join, link, matesOf, nudge, partsOf, put, putAll, putLast, toggle } from "./supersets.mjs";
import { HOLD, STILL, calm, scrollNear, slide } from "./moving.mjs";
import { numberRow } from "./picker.mjs";
import { clock, some } from "./programs.mjs";
import { h } from "./ui.mjs";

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
      document.body.style.minHeight = `${document.documentElement.scrollHeight + innerHeight}px`;
      scrollBy(0, held.getBoundingClientRect().top - y + grab);
      const lower = y - grab - held.getBoundingClientRect().top; // it can't scroll any further: the list starts lower instead
      if (lower > 0) short.style.marginTop = `${lower}px`;
    }
    held.classList.add("held");
    const height = held.offsetHeight;
    host.style.setProperty("--held", `${height}px`); // the room it needs
    const shown = (query) => [...host.querySelectorAll(query)].filter((el) => !held.contains(el) && el.offsetHeight);
    const mates = id && itemOf(id).superset && matesOf(list, itemOf(id));
    const isAfter = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    // A whole superset, or one that is done, doesn't go into another superset: only before or after all of it.
    const own = id && itemOf(id).superset;
    const outside = (superset) => superset && superset !== own && (top || !canLink(itemOf(id)));
    const places = [
      ...shown("[data-id]").filter((el) => !outside(itemOf(el.dataset.id).superset)).map((el) => ({ el, kind: "exercise" })),
      ...shown("[data-top]").filter((el) => !(mates?.length === 1 && el.dataset.top === mates[0].superset)).map((el) => ({ el: outside(el.dataset.top) ? el.closest(".superset, .card") : el, kind: "top", line: !outside(el.dataset.top), superset: el.dataset.top })),
      ...shown("[data-end]").map((el) => ({ el, kind: "end" })),
    ].sort((a, b) => (isAfter(a.el, b.el) ? -1 : 1)).map((place) => {
      const box = place.el.getBoundingClientRect();
      const y0 = box.top - (isAfter(held, place.el) ? height : 0); // without the held one
      return { ...place, card: place.el.closest(".card"), top: y0, height: box.height, bottom: y0 + box.height, links: Boolean(place.kind === "exercise" && id && canLink(itemOf(id)) && canLink(itemOf(place.el.dataset.id))) };
    });
    // The room for it: before places[slot], next to "near". It starts where it was, and stays there until you reach another one.
    const slot = places.filter(({ el }) => !isAfter(held, el)).length;
    drag = { held, id, top, grab, height, places, slot, home: { slot, top: held.getBoundingClientRect().top }, scroll: scrollY, off: 0, time: performance.now() };
    host.setPointerCapture(from.pointerId);
    requestAnimationFrame(() => { if (drag) host.classList.add("gliding"); }); // from here on the list slides
    follow();
  }

  // Which place it is over, compared with the list as you see it: what comes after the room is moved down by it. For one exercise the
  // finger counts, for a whole superset the edge that goes first ("low" down, "high" up).
  // Something you can link to has three parts: the near edge, on top of it, and past it. The rest has two.
  function find(high, low) {
    const { top, places, height, home } = drag;
    const room = (slot, near, where) => Object.assign(drag, { slot, near, where });
    drag.onto = undefined;
    for (let tries = 0; tries <= places.length; tries++) {
      const [last, next] = [places[drag.slot - 1], places[drag.slot]];
      if (next && low > next.top + height) {
        const part = (low - next.top - height) / next.height;
        if (next.kind !== "end" && part > (next.links ? 0.7 : next.line ? 0.6 : 0.5)) {
          const after = places[drag.slot + 1];
          if (!next.line) room(drag.slot + 1, next, "below");
          else if (after) room(drag.slot + 1, after, "above");
          else return;
          continue;
        }
        if (next.links && part > 0.2) drag.onto = next;
        else if (!top) room(drag.slot, next, "above");
      } else if (last && high < last.bottom) {
        const part = (high - last.top) / last.height;
        if (part < (last.links ? 0.3 : last.line ? 0.6 : 0.5)) {
          room(drag.slot - 1, last, "above");
          continue;
        }
        if (last.links && part < 0.8) drag.onto = last;
        else if (!last.line && !top) room(drag.slot, last, "below");
      } else if (drag.slot === home.slot && (top || (high >= home.top && low <= home.top + height))) drag.near = undefined; // back where it was
      else if (last && next && last.card !== next.card && !top) { // between two cards: the end of one, or the start of the other
        const middle = (last.bottom + next.top) / 2;
        if (drag.near !== next && low > middle + height) room(drag.slot, next, "above");
        else if (drag.near === next && !last.line && high < middle) room(drag.slot, last, "below");
      }
      break;
    }
    if (top && drag.slot === home.slot) drag.near = undefined;
  }
  const clear = () => { for (const { el } of drag.places) el.classList.remove("onto", "gap-above", "gap-below"); };
  function over() {
    const { held, id, top, scroll, grab, height } = drag;
    const at = y + scrollY - scroll;
    if (top) find(at - grab, at - grab + height);
    else find(at, at);
    const { near, where, onto } = drag;
    const mark = onto ? "onto" : near ? `gap-${where}` : "";
    const target = onto ?? near;
    if (drag.mark !== mark || drag.marked !== target) {
      Object.assign(drag, { mark, marked: target });
      clear();
      if (mark) target.el.classList.add(mark);
      held.style.marginBottom = mark ? `${-height}px` : ""; // the list closes behind it
    }
    // Under your finger, wherever its own place in the list has gone. To link, it glides to just below the name it goes with.
    held.style.translate = "none";
    const free = y - grab;
    const want = onto ? onto.el.getBoundingClientRect().top + onto.height - free : 0;
    const now = performance.now();
    drag.off = calm() ? want : want + (drag.off - want) * Math.exp((drag.time - now) / 45);
    drag.time = now;
    held.style.translate = `0 ${free + drag.off - held.getBoundingClientRect().top}px`;
    const name = id ? nameOf(itemOf(id)) : "the superset";
    hint(onto ? `Let go to link ${name} with ${nameOf(itemOf(onto.el.dataset.id))}.` : `Let go to move ${name} here.`);
  }
  // Keeps going while it is held, so the page also scrolls when the finger rests near the edge.
  function follow() {
    if (!drag) return;
    if (!host.isConnected) return void stop(); // the screen changed
    if (Math.abs(y - from.clientY) > STILL) drag.moved = true; // one near the edge doesn't run off when you lift it
    if (drag.moved) scrollNear(y);
    over();
    requestAnimationFrame(follow);
  }

  // Changes the list, and lets everything slide from where you saw it to its new place. A superset you moved ("landed") goes as a whole.
  function slowly(change, landed) {
    const cards = () => [...host.querySelectorAll(".card")];
    const keyOf = (card) => card.querySelector("[data-top]")?.dataset.top ?? card.querySelector("[data-id]")?.dataset.id ?? "end";
    const rows = (card) => [...card.querySelectorAll("[data-id], [data-top], [data-end], .add-small")].map((el) => [el.dataset.id ?? el.dataset.top ?? (el.matches(".add-small") ? `add ${keyOf(card)}` : "end"), el]);
    const below = () => { const all = []; for (let el = host.nextElementSibling; el; el = el.nextElementSibling) all.push(el); return all; };
    const topOf = (el) => el.getBoundingClientRect().top;
    const [seenCards, seen, under] = fold || calm() ? [] : [new Map(cards().map((c) => [keyOf(c), topOf(c)])), new Map(cards().flatMap(rows).map(([key, el]) => [key, topOf(el)])), below().map((el) => [el, topOf(el)])];
    change();
    if (!seen) return; // or the long screen is back: nothing is where it was
    const now = cards().map((card) => ({ card, key: keyOf(card), at: topOf(card), rows: rows(card).map(([key, el]) => ({ key, el, at: topOf(el) })) }));
    const places = under.map(([el, was]) => [el, was - topOf(el)]);
    for (const { card, key, at, rows: inside } of now) {
      const by = seenCards.has(key) ? seenCards.get(key) - at : 0;
      slide(card, by, landed === key);
      if (!seenCards.has(key)) card.classList.add("arriving");
      for (const row of inside) {
        if (seen.has(row.key)) slide(row.el, seen.get(row.key) - row.at - by, landed === row.key && !row.el.dataset.top);
        else row.el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], 300); // the words of a new superset, once there is room
      }
    }
    for (const [el, by] of places) slide(el, by);
  }

  function stop() {
    clearTimeout(timer);
    from = undefined;
    if (!drag) return undefined;
    const was = drag;
    clear();
    drag = undefined;
    was.held.classList.remove("held");
    host.classList.remove("gliding");
    was.held.style.translate = was.held.style.marginBottom = document.body.style.minHeight = "";
    host.style.removeProperty("--held");
    ended = performance.now();
    hint();
    return was;
  }
  function drop() {
    if (drag) over();
    if (!drag) return void stop();
    const was = drag;
    slowly(() => {
      stop();
      if (was.onto || was.near) move(was);
      draw();
    }, was.id ?? was.top);
    const moved = was.id && host.querySelector(`[data-id="${was.id}"]`);
    if (fold) (moved || host.querySelector(`[data-top="${was.top}"]`))?.scrollIntoView({ block: "center" });
  }
  function move({ id, top, onto, near = onto, where }) {
    if (onto) [near, where] = [onto, "onto"];
    const before = JSON.stringify(list.map((i) => [i.id, i.superset]));
    const target = near.kind === "exercise" ? itemOf(near.el.dataset.id) : near.kind === "top" ? list.find((i) => i.superset === near.superset && i.id !== id) : list.at(-1);
    if (top) putAll(list, top, target, near.kind === "end" ? "below" : where);
    else if (near.kind === "end") putLast(list, itemOf(id));
    else if (where === "onto") link(list, itemOf(id), target, resize);
    else put(list, itemOf(id), target, near.line ? "outside" : where, resize, !canLink(itemOf(id)));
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
    else if (Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > STILL) stop(); // scrolling, not holding
  });
  host.addEventListener("pointerup", (e) => { if (e.pointerId === from?.pointerId) { if (drag) y = e.clientY; drop(); } });
  host.addEventListener("pointercancel", (e) => { if (e.pointerId === from?.pointerId && drag) slowly(() => { stop(); draw(); }); else if (e.pointerId === from?.pointerId) stop(); }); // nothing was let go: as it was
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
      slowly(() => { toggle(list, item); draw(); });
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
  const say = (text) => {
    hint.style.minHeight = text ? hint.style.minHeight || `${hint.offsetHeight}px` : ""; // one line or two: what is below stays there
    tell(text ?? (list.length > 1 ? HINT : ""));
  };
  const tell = (text) => { if (hint.textContent !== text) hint.textContent = text; hint.hidden = !text; };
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
