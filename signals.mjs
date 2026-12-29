// Beeps, and keeping the screen on.
let audio;
let stale = false; // after leaving Kraft, the phone may keep the old sound "running" without playing it
// The phone only allows sound after a tap, so every tap makes sure it is ready.
export function allowSound() {
  if (!window.AudioContext) return;
  // "ambient" plays over music from another app. The other kinds pause it. The price: an iPhone on silent mutes the beeps.
  try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch { /* an older iPhone */ }
  if (stale) audio?.close?.().catch(() => {});
  if (stale || !audio) audio = new AudioContext();
  stale = false;
  wake();
}
const wake = () => { if (audio && audio.state !== "running") audio.resume?.().catch(() => {}); };
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  stale = Boolean(audio);
  wake();
});
// How high (Hz) and how long (s). Work starts high, rest starts low.
const BEEPS = { count: [880, 0.12], go: [1175, 0.6], rest: [587, 0.6], end: [1175, 1.4] };
export function beep(what, again = false) {
  if (audio && audio.state !== "running" && !again) { // just made by a tap: it needs a moment
    const asked = Date.now();
    return audio.resume?.().then(() => { if (Date.now() - asked < 300) beep(what, true); }).catch(() => {});
  }
  if (audio?.state !== "running") return;
  const [tone, volume, now, length] = [audio.createOscillator(), audio.createGain(), audio.currentTime, BEEPS[what][1]];
  tone.frequency.value = BEEPS[what][0];
  volume.gain.setValueAtTime(0.9, now);
  volume.gain.exponentialRampToValueAtTime(0.001, now + length);
  tone.connect(volume).connect(audio.destination);
  tone.start(now);
  tone.stop(now + length);
}

let lock;
let wanted = false;
const counting = new Set(); // who wants the screen on: a workout, a timer
async function hold() {
  if (!wanted || lock || document.visibilityState !== "visible" || !navigator.wakeLock) return;
  lock = "asked";
  try {
    lock = await navigator.wakeLock.request("screen");
    lock.addEventListener("release", () => { lock = undefined; });
    if (!wanted) lock.release();
  } catch {
    lock = undefined; // for example in Low Power Mode: the time stays right anyway
  }
}
export function keepAwake(who, needed) {
  if (needed) counting.add(who);
  else counting.delete(who);
  const on = counting.size > 0;
  if (on === wanted) return;
  wanted = on;
  if (on) hold();
  else lock?.release?.();
}
document.addEventListener("visibilitychange", hold); // the phone lets go whenever you leave Kraft

// Calls "show" now and about five times a second, for as long as "el" is on the screen.
export function whileShown(el, show) {
  show();
  let seen = false;
  const timer = setInterval(() => {
    seen ||= el.isConnected;
    if (seen && !el.isConnected) clearInterval(timer);
    else show();
  }, 200);
}
