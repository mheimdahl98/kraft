// Kraft stays upright. An iPhone doesn't let a Home Screen app lock its rotation, so when the phone turns the page sideways, Kraft turns it
// back by the same amount. Tapping and scrolling go on as usual; holding and swiping wait until the phone is upright again.
const root = document.documentElement;
export const sideways = () => Boolean(root.dataset.turned);

// While it is turned back, the body scrolls instead of the page.
export function scrollToTop(top = 0) {
  if (sideways()) document.body.scrollTop = top;
  else scrollTo(0, top);
}

// Where something starts and ends from left to right, as you see it on the phone.
export function across(thing) {
  const { left, right, top, bottom } = thing.getBoundingClientRect();
  if (root.dataset.turned === "left") return { left: innerHeight - bottom, right: innerHeight - top };
  if (root.dataset.turned === "right") return { left: top, right: bottom };
  return { left, right };
}

let finger; // the last touch, while it lasts
function turn() {
  const angle = window.orientation ?? 0; // only phones and tablets have it: 90 is turned to the left, -90 to the right
  const way = { 90: "left", "-90": "right" }[angle];
  if (way === root.dataset.turned) return;
  // Turned while something is held or swiped: up and down are swapped from here on, so it goes back to how it was.
  finger?.target.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: finger.pointerId, isPrimary: finger.isPrimary, clientX: finger.clientX, clientY: finger.clientY }));
  finger = undefined;
  const at = sideways() ? document.body.scrollTop : scrollY;
  if (way) root.dataset.turned = way;
  else delete root.dataset.turned;
  document.body.scrollTop = 0;
  scrollToTop(at);
}
export function stayUpright() {
  for (const what of ["orientationchange", "resize"]) addEventListener(what, turn);
  document.addEventListener("pointerdown", (e) => {
    if (sideways()) return void e.stopPropagation(); // up and down are swapped for a finger that moves
    finger = { target: e.target, pointerId: e.pointerId, isPrimary: e.isPrimary, clientX: e.clientX, clientY: e.clientY };
  }, true);
  document.addEventListener("pointermove", (e) => { if (finger?.pointerId === e.pointerId) Object.assign(finger, { clientX: e.clientX, clientY: e.clientY }); }, true);
  for (const end of ["pointerup", "pointercancel"]) document.addEventListener(end, (e) => { if (finger?.pointerId === e.pointerId) finger = undefined; }, true);
  turn();
}
