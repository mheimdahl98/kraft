// Numbers set by thumb: wheels in a sheet, and minus and plus.
import { clock } from "./programs.mjs";
import { BANDS } from "./sessions.mjs";
import { choice, h } from "./ui.mjs";

const range = (from, to, step = 1) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
export const KINDS = {
  sets: { wheels: [{ values: range(0, 100), text: String }], step: 1, text: String },
  length: { wheels: [{ values: range(1, 600), text: (v) => `${v} min` }], step: 5, text: (v) => `${v} min` },
  bodyweight: {
    wheels: [{ name: "whole kg", values: range(30, 250), text: String }, { name: "tenths", values: range(0, 9).map((v) => v / 10), say: (v) => `${v} kg`, text: (v) => v.toFixed(1).slice(2) }],
    mark: ".", step: 0.1, text: (v) => `${v.toFixed(1)} kg`,
  },
  protein: { wheels: [{ values: range(10, 30).map((v) => v / 10), text: (v) => v.toFixed(1) }], step: 0.1, text: (v) => `${v.toFixed(1)} g per kg` },
  count: { wheels: [{ values: range(1, 100), text: String }], step: 1, text: String },
  few: { wheels: [{ values: range(1, 20), text: String }], step: 1, text: String },
  hold: { wheels: [{ values: range(1, 600), text: (v) => `${v} s` }], step: 1, text: (v) => `${v} s` },
  kg: {
    wheels: [{ name: "whole kg", values: range(0, 400), text: String }, { name: "quarter kg", values: [0, 0.25, 0.5, 0.75], say: (v) => `${v} kg`, text: (v) => v.toFixed(2).slice(2).replace(/0$/, "") }],
    mark: ".", step: 2.5, text: String,
  },
  band: { wheels: [{ values: BANDS, text: (v) => `${v} mm` }], names: ["Thinner", "Thicker"], text: (v) => `${v} mm` },
  time: {
    wheels: [{ name: "minutes", values: range(0, 3600, 60), text: (v) => String(v / 60) }, { name: "seconds", values: range(0, 55, 5), text: (v) => clock(v).slice(2) }],
    mark: ":", step: 15, unit: " s", text: (v) => (v ? clock(v) : "None"),
  },
};
const tidy = (value) => Math.round(value * 100) / 100; // 81 + 0.3 is not quite 81.3 to a computer
export function limit(kind, value) {
  const { wheels } = KINDS[kind];
  const sum = (at) => wheels.reduce((all, w) => all + w.values.at(at), 0);
  return tidy(Math.min(sum(-1), Math.max(sum(0), value)));
}

function dial({ kind, label, value: start, named }) {
  const { wheels, mark, step, unit = "", names } = KINDS[kind];
  let value = limit(kind, start);
  const parts = wheels.map(({ name, values, text, say = text }) => {
    const wheel = h("div", { class: "wheel", tabindex: "0", role: "spinbutton", "aria-label": name ? `${label}, ${name}` : label,
      "aria-valuemin": values[0], "aria-valuemax": values.at(-1) }, ...values.map((v) => h("div", {}, text(v))));
    return { wheel, values, say, at: 0 };
  });
  const height = () => parts[0].wheel.firstChild.offsetHeight;
  const spoken = h("p", { class: "spoken", "aria-live": "polite" });
  const roll = (part, i) => { part.wheel.scrollTop = i * height(); };

  function tell(part, at) {
    part.wheel.children[part.at].classList.remove("at");
    part.at = at;
    part.wheel.children[at].classList.add("at");
    part.wheel.setAttribute("aria-valuenow", part.values[at]);
    part.wheel.setAttribute("aria-valuetext", part.say(part.values[at]));
  }
  function show() {
    let left = value;
    for (const part of parts) {
      const at = Math.max(0, part.values.findLastIndex((v) => v <= left + 0.001));
      left -= part.values[at];
      tell(part, at);
      roll(part, at);
    }
  }
  function move(by) {
    const { values, at } = parts[0];
    value = names ? values[Math.min(values.length - 1, Math.max(0, at + Math.sign(by)))] : limit(kind, value + by);
    show();
    spoken.textContent = KINDS[kind].text(value);
  }
  for (const part of parts) {
    const { wheel, values } = part;
    wheel.addEventListener("scroll", () => {
      if (!height()) return; // the sheet is closing
      const at = Math.min(values.length - 1, Math.max(0, Math.round(wheel.scrollTop / height())));
      if (at === part.at) return;
      tell(part, at);
      value = tidy(parts.reduce((sum, p) => sum + p.values[p.at], 0));
    });
    wheel.addEventListener("click", ({ target }) => { if (target !== wheel) roll(part, [...wheel.children].indexOf(target)); });
    wheel.addEventListener("keydown", (e) => {
      const next = values[part.at + ({ ArrowUp: 1, ArrowDown: -1 }[e.key] ?? NaN)];
      if (e.key.startsWith("Arrow")) e.preventDefault();
      if (next !== undefined) move(next - values[part.at]);
    });
  }
  const [first, ...others] = parts.map((p) => p.wheel);
  const by = `${step}${unit}`;
  const button = (text, name, change) => h("button", { type: "button", class: "button", "aria-label": name, onclick: () => move(change) }, text);
  const el = h("div", { class: "dial" },
    ...(named ? [h("span", { class: "muted" }, label)] : []),
    h("div", { class: "wheels" }, first, ...(mark ? [h("span", { class: "wheel-mark", "aria-hidden": "true" }, mark)] : []), ...others),
    h("div", { class: "dial-steps" }, ...(names ? [button(names[0], names[0], -1), button(names[1], names[1], 1)]
      : [button(`−${by}`, `${label}, ${by} less`, -step), button(`+${by}`, `${label}, ${by} more`, step)])), spoken);
  return { el, show, value: () => value };
}

// Added kg, or help from a band picked by its width. The value is { kg, band }.
function loadDial({ value: { kg, band } }) {
  const dials = { Weight: dial({ kind: "kg", label: "BW + kg", value: kg ?? 0, named: true }), Band: dial({ kind: "band", label: "Band width", value: band ?? 22, named: true }) };
  let on = band ? "Band" : "Weight";
  function show() {
    for (const [name, d] of Object.entries(dials)) d.el.hidden = name !== on;
    dials[on].show();
  }
  const el = h("div", { class: "dial-choice" }, choice("Weight or band", { Weight: "Weight", Band: "Band" }, on, (name) => { on = name; show(); }), ...Object.values(dials).map((d) => d.el));
  return { el, show, value: () => (on === "Band" ? { kg: 0, band: dials.Band.value() } : { kg: dials.Weight.value(), band: null }) };
}

// "numbers" is a list of { kind, label, value }, side by side in one sheet. "done" gets their new values in the same order.
export function openWheels(field, title, numbers, done, yes = "Done") {
  const dials = numbers.map((n) => (n.kind === "load" ? loadDial(n) : dial({ named: numbers.length > 1, ...n })));
  const close = () => sheet.close();
  const sheet = h("dialog", { class: "sheet", "aria-label": title, tabindex: "-1", onclose: () => { sheet.remove(); field.focus({ preventScroll: true }); },
    onclick: (e) => { if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top) close(); } },
    h("div", { class: "row" }, h("h2", {}, title), h("button", { type: "button", class: "button button-quiet", onclick: close }, "Cancel")),
    h("div", { class: "dials" }, ...dials.map((d) => d.el)),
    h("button", { type: "button", class: "button button-main", onclick: () => { const values = dials.map((d) => d.value()); close(); done(...values); } }, yes));
  document.body.append(sheet);
  sheet.showModal();
  sheet.focus();
  for (const d of dials) d.show();
}

// A row with the name on the left and the number on the right. "steps" adds minus and plus around it.
export function numberRow(kind, label, start, change, { steps = false, least = -Infinity } = {}) {
  let value = start;
  const field = h("button", { type: "button", class: "field", onclick: () => openWheels(field, label, [{ kind, label, value }], set) });
  function set(next) {
    value = Math.max(least, limit(kind, next));
    show();
    change(value);
  }
  function show() {
    field.textContent = KINDS[kind].text(value);
    field.setAttribute("aria-label", `${label}, ${field.textContent}`);
  }
  show();
  const step = (by, sign, word) => h("button", { type: "button", "aria-label": `${label}, one ${word}`, onclick: () => set(value + by) }, sign);
  return h("div", { class: "number-row" }, h("span", {}, label),
    steps ? h("div", { class: "stepper" }, step(-1, "−", "less"), field, step(1, "+", "more")) : field);
}
