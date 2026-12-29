// Small helpers to build screens from the shared parts.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value);
  }
  el.append(...children);
  return el;
}

// The same for a drawing.
export function svg(tag, props = {}, ...children) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(props)) el.setAttribute(key, value);
  el.append(...children);
  return el;
}

// The screen's name, with a link on the right to where you came from.
export const heading = (name, back, href, ...before) => h("div", { class: "row" },
  h("h1", {}, ...before.flatMap((el) => [el, " "]), name), h("a", { class: "link", href }, back));

// A body shape with the trained part painted in its category's color.
export function figure(shape, category, size = "") {
  return svg("svg", { class: `figure ${size} paint-${category}`, "aria-hidden": "true" }, svg("use", { href: `icons/body.svg#${shape}` }));
}
// The one of an exercise that was done, also when the exercise itself is gone.
export const pictureOf = ({ exercises: list }, { exercise: id, category: painted }, size) => figure(list.has(id) ? list.get(id).figure : painted, painted, size);

// The ring of a timer. show({ left: 0 to 1, time, below, above }) moves it. It goes from red to green as the time runs out;
// "done" (0 to 1) says how green, for a ring that shows something else than time left.
export function ring(look = "") {
  const [above, time, below] = [h("span", { class: "muted" }), h("span", { class: "ring-time" }), h("span", { class: "muted" })];
  const el = h("div", { class: `ring ${look}`, role: "timer" }, h("span", { class: "cap" }), above, time, below);
  const write = (part, text) => { if (part.textContent !== text) part.textContent = text; };
  return { el, show(now) {
    el.style.setProperty("--progress", now.left);
    const done = (now.done ?? 1 - now.left) * 200;
    el.style.setProperty("--early", `${Math.round(Math.min(100, done))}%`);
    el.style.setProperty("--late", `${Math.round(Math.max(0, done - 100))}%`);
    write(above, now.above);
    write(time, now.time);
    el.classList.toggle("ring-hours", now.time.length > 5); // 1:06:40 would touch the ring
    el.classList.toggle("ring-long", now.time.length === 5); // 58:54
    write(below, now.below);
  } };
}

// These buttons just appeared under the thumb: a double tap meant for what was there before does nothing.
export function settle(...parts) {
  const held = parts.some((el) => el.contains(document.activeElement)) && document.activeElement;
  for (const el of parts) el.inert = true;
  setTimeout(() => {
    for (const el of parts) el.inert = false;
    if (held && document.activeElement === document.body) held.focus({ preventScroll: true }); // the keyboard goes on where it was
  }, 700);
}

// A row of buttons where one is chosen.
export function choice(label, options, chosen, change) {
  const group = h("div", { class: "segment segment-full", role: "group", "aria-label": label }, ...Object.entries(options).map(([value, text]) =>
    h("button", { type: "button", "aria-pressed": value === chosen, onclick: ({ currentTarget }) => {
      for (const button of group.children) button.setAttribute("aria-pressed", button === currentTarget);
      change(value);
    } }, text)));
  return group;
}

// "28 December", with the year when it is another one.
export const dayText = (ms) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(new Date(ms).getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
export const chevron = () => h("span", { class: "icon icon-chevron-right" });
export const linked = (name, below, href) => h("a", { class: "list-row", href }, h("span", {}, name, h("span", { class: "muted" }, below)), chevron());
export const linkRow = (name, href) => h("a", { class: "list-row", href }, h("span", {}, name), h("span", { class: "icon icon-chevron-right" }));

// Tells a screen reader that the problem line is about this field.
export function markField(field, wrong) {
  for (const [name, value] of [["aria-invalid", "true"], ["aria-describedby", "problem"]]) {
    if (wrong) field.setAttribute(name, value);
    else field.removeAttribute(name);
  }
}

// Shown when something could not be saved. "what" starts the title: "Set 1" gives "Set 1 is not saved".
export function notSaved(what, error, again, done = "saved", safe = "Everything saved before this is safe.") {
  const behind = error?.name === "StaleError";
  const updated = behind || error?.name === "VersionError"; // trying again can't help: this page is older than the data
  const why = behind ? "Kraft is open in two places, and the other one is further. Open it again to go on from there."
    : updated ? "Kraft was updated. Open it again, then make the change once more."
    : error?.name === "QuotaExceededError" ? "The phone is full. Free up some space, then try again."
      : "Try again. If it keeps happening, close Kraft and open it again.";
  const title = `${what} is not ${done}`;
  if ([...document.querySelectorAll("#not-saved")].some((el) => el.textContent === title)) return; // it already says so
  const close = () => sheet.close();
  const sheet = sheetOf({ class: "sheet ask", "aria-labelledby": "not-saved", onclose: () => sheet.remove() },
    h("h2", { id: "not-saved" }, title),
    h("p", { class: "muted" }, `${why} ${safe}`),
    updated ? h("button", { type: "button", class: "button button-main", onclick: () => location.reload() }, "Open again")
      : h("button", { type: "button", class: "button button-main", onclick: () => { close(); again(); } }, "Try again"),
    h("button", { type: "button", class: "button", onclick: close }, "Not now"));
  document.body.append(sheet);
  sheet.showModal();
  sheet.focus();
}

// Asks before something that can't be undone: what goes and what stays. "no" is the safe way out, nearest the thumb.
// A panel that slides up from the bottom. Tap "Cancel" or the like to close it.
export function sheetOf(attributes, ...parts) {
  return h("dialog", { class: "sheet", tabindex: "-1", ...attributes }, h("div", { class: "sheet-panel" }, ...parts));
}

export function ask(title, text, yes, go, { look = "button-danger", no = "Keep it", noLook = "" } = {}) {
  const close = () => sheet.close();
  const sheet = sheetOf({ class: "sheet ask", "aria-label": title, onclose: () => sheet.remove() },
    h("h2", {}, title), h("p", { class: "muted" }, text),
    h("button", { type: "button", class: `button ${look}`, onclick: () => { close(); go(); } }, yes),
    h("button", { type: "button", class: `button ${noLook}`, onclick: close }, no));
  document.body.append(sheet);
  sheet.showModal();
  sheet.focus();
}

export function switchButton(label, on, change) {
  const el = h("button", { type: "button", class: "switch", role: "switch", "aria-checked": on, onclick: () => {
    const next = el.getAttribute("aria-checked") !== "true";
    el.setAttribute("aria-checked", next);
    change(next);
  } }, label);
  return el;
}

// A switch that is saved with every tap. If saving fails, it goes back and says so.
export function settingSwitch(name, label, settings, then) {
  async function save(on) {
    el.setAttribute("aria-checked", on);
    try {
      await settings.set(name, on);
      then?.();
    } catch (error) {
      el.setAttribute("aria-checked", settings.get(name));
      notSaved("Your choice", error, () => save(on));
    }
  }
  const el = switchButton(label, settings.get(name), save);
  return el;
}

// A large ring with less and more time in its lower corners, where the circle leaves room. "show" takes the seconds of one tap, or 0 to hide them.
export function dialWith(ringEl, change) {
  const buttons = [-1, 1].map((sign) => h("button", { type: "button", class: "button button-round unseen", "aria-label": sign < 0 ? "Less time" : "More time", onclick: () => change(sign) }));
  return {
    el: h("div", { class: "dial-with" }, ringEl, ...buttons),
    buttons,
    show(by, what = "Time") {
      buttons.forEach((el, i) => {
        el.classList.toggle("unseen", !by);
        if (!by) return;
        const text = `${i ? "+" : "−"}${by} s`;
        if (el.textContent !== text) el.textContent = text;
        el.setAttribute("aria-label", `${what}, ${by} s ${i ? "more" : "less"}`);
      });
    },
  };
}
