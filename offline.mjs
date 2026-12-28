// Lets Kraft open without internet, and moves to a new version only while starting, never in the middle of a workout.
const worker = navigator.serviceWorker;

export async function useNewVersion() {
  let waiting;
  try {
    waiting = (await worker?.getRegistration())?.waiting;
  } catch {
    // The app starts without it.
  }
  if (!waiting) return;
  const ready = new Promise((resolve) => worker.addEventListener("controllerchange", () => resolve(true), { once: true }));
  waiting.postMessage("use");
  const switched = await Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 2000, false))]);
  if (!switched) return;
  location.reload();
  await new Promise(() => {}); // the page is on its way out: start nothing
}

export async function keepOffline() {
  try {
    const { active } = (await worker?.register("sw.js")) ?? {};
    active?.postMessage("refill");
  } catch {
    // No internet, or not allowed here. The app works; the next start tries again.
  }
}
