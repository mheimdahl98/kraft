// Lets Kraft open without internet, and moves to a new version while starting, when you come back to it with nothing going on, or
// when you ask for it in Settings. Never by itself in the middle of a workout.
const worker = navigator.serviceWorker;

// True once a newer version has taken over while this page still runs the old one, also when that took long or another opened copy of
// Kraft did it. Only loading the page again helps then. The very first version taking over changes nothing.
let outdated = false;
let had = Boolean(worker?.controller);
worker?.addEventListener("controllerchange", () => {
  outdated = had;
  had = true;
});

const within = (promise, ms, otherwise) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms, otherwise))]);
const reload = () => {
  location.reload();
  return new Promise(() => {}); // the page is on its way out: start nothing
};

// Lets a new version that is on the phone take over. Says if this page is out of date now.
async function takeOver(limit) {
  try {
    const waiting = !outdated && (await worker?.getRegistration())?.waiting;
    if (waiting) {
      const taken = new Promise((resolve) => worker.addEventListener("controllerchange", resolve, { once: true }));
      waiting.postMessage("use");
      await within(taken, limit);
    }
  } catch {
    // Kraft goes on without it.
  }
  return outdated;
}

export async function useNewVersion(limit = 2000) {
  if (await takeOver(limit)) await reload();
}

export async function keepOffline() {
  try {
    const { active } = (await worker?.register("sw.js")) ?? {};
    active?.postMessage("refill");
  } catch {
    // No internet, or not allowed here. The app works; the next start tries again.
  }
}

// Looks for a new version and waits until it is on the phone. Says "ready", "latest", "slow" while it is still coming, or "unknown"
// without internet. "coming" is called when there is one to download.
export async function findNewVersion(coming = () => {}, { answer = 15_000, download = 60_000 } = {}) {
  try {
    if (outdated) return "ready";
    const found = (await worker?.getRegistration()) ?? (await worker?.register("sw.js"));
    if (!found) return "unknown";
    if (!found.waiting && !found.installing && await within(found.update().then(() => true), answer, false) === false) return "unknown";
    const next = found.installing;
    if (next) {
      if (worker.controller) coming();
      const done = new Promise((resolve) => {
        const look = () => { if (next.state !== "installing") resolve(true); };
        next.addEventListener("statechange", look);
        look();
      });
      if (!await within(done, download, false)) return "slow";
      if (next.state === "redundant") return "unknown"; // half uploaded, or the internet went away
    }
    return found.waiting || outdated ? "ready" : "latest";
  } catch {
    return "unknown";
  }
}

// iPhones keep Kraft asleep for days and only wake it, which is not a start. So it looks each time you come back.
export function watchForNewVersion(isBusy) {
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible") return;
    // Asked twice: you may have begun something while the new version took over. Then it waits for the next time.
    if (!isBusy() && await takeOver(2000) && !isBusy()) await reload();
    findNewVersion();
  });
}
