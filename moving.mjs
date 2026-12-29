// Hold a row to move it. On a keyboard: Alt with the arrow up or down.
import { h } from "./ui.mjs";

export const HOLD = 300; // ms
export const STILL = 10; // px: moving more than this before it is lifted is scrolling, not holding
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// Lets something slide to its place from "by" px away.
export function slide(el, by, landed = false) { // "landed" is what you let go of: it stays on top until it is there
  if (calm() || (Math.abs(by) < 1 && !landed)) return;
  if (landed) el.classList.add("landing");
  el.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 180, easing: "ease-out" }).finished.then(() => el.classList.remove("landing"), () => {});
}
// Scrolls while something is held near the top or bottom edge, faster the nearer it is.
export function scrollNear(y) {
  const [above, below] = [90 - y, y - (innerHeight - 130)];
  if (above > 0) scrollBy(0, -Math.min(12, 2 + above / 7));
  else if (below > 0) scrollBy(0, Math.min(12, 2 + below / 7));
}

// "moved" gets the ids (data-id) in their new order, and the id of the row that moved. Rows without an id stay where they are.
export function movable(card, moved) {
  const rows = () => [...card.querySelectorAll(":scope > [data-id]")];
  const tell = (el) => moved(rows().map((r) => r.dataset.id), el.dataset.id);
  let row, timer, from, lifted, before, y, grab; // before: the rows, and what comes after them
  let moving = -Infinity; // when the last row was let go

  // The held row stays in the page, under your finger; its neighbors slide over it.
  function step() {
    for (let next = row.nextElementSibling; next?.dataset.id && y > middle(next); next = row.nextElementSibling) { row.before(next); slide(next, row.offsetHeight); }
    for (let last = row.previousElementSibling; last?.dataset.id && y < middle(last); last = row.previousElementSibling) { row.after(last); slide(last, -row.offsetHeight); }
    row.style.transform = `translateY(${y - grab - top(row)}px)`;
  }
  // Keeps going while the row is held, so the page also scrolls when the finger rests near the edge.
  function follow() {
    if (!lifted || !card.isConnected) return; // let go, or the screen changed
    step();
    if (Math.abs(y - from.clientY) > STILL) from.moved = true; // one near the edge doesn't run off when you lift it
    if (from.moved) scrollNear(y);
    requestAnimationFrame(follow);
  }
  // Where it belongs, also while it slides.
  const top = (el) => card.getBoundingClientRect().top + el.offsetTop - (el.offsetParent === card ? 0 : card.offsetTop);
  const middle = (el) => top(el) + el.offsetHeight / 2;
  const order = () => rows().map((r) => r.dataset.id).join();

  function drop(cancelled) {
    clearTimeout(timer);
    if (lifted) {
      if (cancelled) for (const el of before.rows) card.insertBefore(el, before.after); // as it was
      else step();
      const by = y - grab - top(row);
      row.style.transform = "";
      row.classList.remove("list-lifted");
      slide(row, by, true);
      if (order() !== before.order) tell(row);
      lifted = false;
      moving = performance.now();
    }
    row = undefined;
  }

  card.addEventListener("pointerdown", (e) => {
    if (row || e.button) return;
    moving = -Infinity;
    row = e.target.closest("[data-id]");
    if (!row) return;
    from = e;
    y = e.clientY;
    timer = setTimeout(() => {
      lifted = true;
      before = { order: order(), rows: rows(), after: rows().at(-1).nextSibling };
      grab = from.clientY - top(row);
      row.classList.add("list-lifted");
      card.setPointerCapture(e.pointerId);
      follow();
    }, HOLD);
  });
  card.addEventListener("pointermove", (e) => {
    if (!row || e.pointerId !== from.pointerId) return;
    if (lifted) y = e.clientY;
    else if (Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > STILL) drop(); // scrolling, not holding
  });
  for (const end of ["pointerup", "pointercancel"]) card.addEventListener(end, (e) => { if (row && e.pointerId === from.pointerId) drop(end === "pointercancel"); });
  card.addEventListener("touchmove", (e) => { if (lifted) e.preventDefault(); }, { passive: false }); // the page stays still
  card.addEventListener("contextmenu", (e) => { if (row) e.preventDefault(); });
  // Letting go must not open the row. Safari can send that click a little later.
  card.addEventListener("click", (e) => { if (performance.now() - moving < 400) e.preventDefault(); }, true);
  card.addEventListener("keydown", (e) => {
    const held = e.target.closest("[data-id]");
    if (!held || !e.altKey || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const [last, next] = [held.previousElementSibling, held.nextElementSibling];
    if (e.key === "ArrowUp" && last?.dataset.id) held.after(last);
    else if (e.key === "ArrowDown" && next?.dataset.id) held.before(next);
    else return;
    tell(held);
  });
}

// The rows of a list you can put in order.
export function ordered(label, items, nameOf, toRow, add, changed = () => {}) {
  const spoken = h("p", { class: "spoken", "aria-live": "polite" });
  const card = h("section", { class: "card movable", "aria-label": label }, ...items.map(toRow), add);
  movable(card, (ids, id) => {
    items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    spoken.textContent = `${nameOf(items[ids.indexOf(id)])}, ${ids.indexOf(id) + 1} of ${ids.length}`;
    changed();
  });
  return [card, spoken];
}
