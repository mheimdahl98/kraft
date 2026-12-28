// Hold a row to move it. On a keyboard: Alt with the arrow up or down.
import { h } from "./ui.mjs";

const HOLD = 350; // ms

// "moved" gets the ids (data-id) in their new order, and the id of the row that moved. Rows without an id stay where they are.
export function movable(card, moved) {
  const rows = () => [...card.querySelectorAll(":scope > [data-id]")];
  const tell = (el) => moved(rows().map((r) => r.dataset.id), el.dataset.id);
  let row, timer, from, lifted, before, y;
  let moving = -Infinity; // when the last row was let go

  // The held row stays in the page; its neighbors step over it.
  function step() {
    for (let next = row.nextElementSibling; next?.dataset.id && y > middle(next); next = row.nextElementSibling) row.before(next);
    for (let last = row.previousElementSibling; last?.dataset.id && y < middle(last); last = row.previousElementSibling) row.after(last);
  }
  // Keeps going while the row is held, so the page also scrolls when the finger rests near the edge.
  function follow() {
    if (!lifted || !card.isConnected) return; // let go, or the screen changed
    step();
    if (y < 90) scrollBy(0, -6);
    else if (y > innerHeight - 130) scrollBy(0, 6);
    requestAnimationFrame(follow);
  }
  const middle = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
  const order = () => rows().map((r) => r.dataset.id).join();

  function drop() {
    clearTimeout(timer);
    if (lifted) {
      step();
      row.classList.remove("list-lifted");
      if (order() !== before) tell(row);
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
      before = order();
      row.classList.add("list-lifted");
      card.setPointerCapture(e.pointerId);
      follow();
    }, HOLD);
  });
  card.addEventListener("pointermove", (e) => {
    if (!row || e.pointerId !== from.pointerId) return;
    if (lifted) y = e.clientY;
    else if (Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 8) drop(); // scrolling, not holding
  });
  for (const end of ["pointerup", "pointercancel"]) card.addEventListener(end, (e) => { if (row && e.pointerId === from.pointerId) drop(); });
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
