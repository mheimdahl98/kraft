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
// Only this screen. Half-finished screens under it, such as a new workout in a program, keep waiting.
export const dropDraft = (address) => drop((key) => key === address);
// This screen and everything under it.
export const dropAllDrafts = (address) => drop((key) => key === address || key.startsWith(`${address}/`));
// All of them, when the data they are about was replaced.
export function dropEveryDraft() {
  drafts = {};
  keepDrafts();
}
