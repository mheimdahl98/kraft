// Changes that are not saved yet. They wait while you look at something else, also when the phone closes Kraft meanwhile.
// Each belongs to the address of its screen.
const KEY = "kraft-drafts";
let drafts = {};
try {
  const kept = JSON.parse(localStorage.getItem(KEY));
  if (kept && typeof kept === "object") drafts = kept;
} catch { /* nothing kept, or it can't be read: start without */ }

export function keepDrafts() {
  try {
    localStorage.setItem(KEY, JSON.stringify(drafts));
  } catch { /* the phone is full: they still last while Kraft is open */ }
}
addEventListener("pagehide", keepDrafts);
document.addEventListener("visibilitychange", keepDrafts);

export const draftAt = (address) => (Object.hasOwn(drafts, address) ? drafts[address] : undefined);
export const draft = (address, make) => draftAt(address) ?? (drafts[address] = make());
export const findDraft = (test) => Object.keys(drafts).find((address) => test(drafts[address], address));
function drop(gone) {
  for (const address of Object.keys(drafts)) if (gone(address)) delete drafts[address];
  keepDrafts();
}
// Drafts are not in the data, so its steps don't reach them. Those from before exercises had 40 seconds of work get it here, once.
export function updateDrafts(isHold) {
  const MADE = `${KEY}-version`;
  const change = (value) => {
    if (!value || typeof value !== "object") return;
    if (typeof value.exercise === "string" && Array.isArray(value.sets) && !isHold(value.exercise)) value.work ||= 40;
    Object.values(value).forEach(change);
  };
  try {
    if (Number(localStorage.getItem(MADE)) >= 3) return;
    change(drafts);
    localStorage.setItem(KEY, JSON.stringify(drafts));
    localStorage.setItem(MADE, "3");
  } catch { /* the phone is full: next time */ }
}

// Only this screen. Half-finished screens under it, such as a new workout in a program, keep waiting.
export const dropDraft = (address) => drop((key) => key === address);
// This screen and everything under it.
export const dropAllDrafts = (address) => drop((key) => key === address || key.startsWith(`${address}/`));
// All of them, when the data they are about was replaced.
export function dropEveryDraft() {
  drafts = {};
  keepDrafts();
}
