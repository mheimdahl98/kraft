// Keeps a copy of the whole app on the phone, so it opens without internet.
// Between the lines: made by "npm run offline". Don't edit by hand.
// ---
const CACHE = "kraft-86ee4b4cb564";
const FILES = {
  "app.mjs": "sha256-MANURjpygZyLyYYbp/D9Ux7oBDCnFwfiVpEkks622hI=",
  "backup.mjs": "sha256-4TtO9LpPXYlA95usUuoaeX3j3470TH/tQP7iVFncxq0=",
  "data.mjs": "sha256-PsyYZLsH9sGwbIyyEpLIM1+fLye+4rhH0WDvCCuFm9I=",
  "drafts.mjs": "sha256-5AvHihObfG+UIth2O+ljySG0yNkK9+k/xlabqfu2kio=",
  "exercises.mjs": "sha256-z/V2IxaX7j9eSaWnRO00FlYoavQMDGC+dth3BGQusrI=",
  "fonts/google-sans-flex.woff2": "sha256-hZX7HCf39YGUxmQ5irWoZWRpQZgAD3zWe6dAiZHUpec=",
  "forms.mjs": "sha256-hE73qgz8SxgMl5k2U6O+SaFobGqn0uJ0dO/vJhmZ5pw=",
  "habits.mjs": "sha256-UdUsNjuo5gEAYBrKRx8xf7jTMP3jCQw+eZTxGdEKkpE=",
  "icons/body.svg": "sha256-FeilqIJWHS0HDBE/Eqn5krBFMSAX98xBuhRg9RUnu8o=",
  "icons/check.svg": "sha256-2DAEEddOeWPrlUm1dE8I85M4ZMf1+kIycJR89LYt+/s=",
  "icons/chevron-right.svg": "sha256-g3M7tuA+HSD9JnTQakk2Qsjqbu92xE67Ijm57xfe3/c=",
  "icons/cross.svg": "sha256-qG00/BgGLYwMRD7eo6QqDv+bSVeFLEZLii3n1OkbPE4=",
  "icons/kraft-180.png": "sha256-3EDjXuqoT5P4E+/rOwz4g9JRpos9Xd8qdTIh+A3VeP0=",
  "icons/kraft-192.png": "sha256-XziDScF07oR+H03Zc/lHbsf+qHnsJAa4yfr2aXdMoR0=",
  "icons/kraft-512.png": "sha256-nH8iwWuJRvgKK7gh1ertxcC1lWiJnQMhBtA6+Gy9QXc=",
  "icons/minus.svg": "sha256-ZCiFB12QW3olZyIpxe6ve0z+XR2hePGs0RldbpMuTu0=",
  "icons/plus.svg": "sha256-nMSX1Mwes4z52q4Y9B/9waXiqEMdcCR7CFSXjzA/KNY=",
  "icons/tabs.svg": "sha256-EX2isxs1UlwqZaGVjima8VpV3FaBd0V1yddHpyvUYKM=",
  "./": "sha256-ubzQXAI3texcl2AAhlPYxOPGof14hDcuf1wZEtGZ+TQ=",
  "kraft.webmanifest": "sha256-F1NIpi2P8E2JwV5QwdiQuv9dhROKG7sVRfVurHkius8=",
  "moving.mjs": "sha256-k0HHt4rJagrlsgZARWEzPjbKSm9OYrKfk2fi206Q1io=",
  "offline.mjs": "sha256-kXvaBuZy/95NexpJb5GvhxTzI4Qon/wPFp2pG+iUT1A=",
  "picker.mjs": "sha256-JxXxMzNIiZ3+RtXnANcfmQ1O1k0JR2DIdcWE7iSS/IY=",
  "programs.mjs": "sha256-s3hm009VkpgjadiFn0su81zYATieDir2CkvrIffV1TA=",
  "screens/exercises.mjs": "sha256-sKV5CLmCRKR7rYy/zByf0KhLnKSP2uGIV6LKOzPInXA=",
  "screens/habit.mjs": "sha256-6lZ5mYSj1TajzkFVmnYLiQyiI+fzIlHxvoMpwMxDUgc=",
  "screens/program.mjs": "sha256-YbvMsPRkz4Nn8SDE4dj/F6yQm3FhvX5bEpC9g9+SPXk=",
  "screens/settings.mjs": "sha256-+JeMqJJtjvCGE3Pde8s9kxTUoiUJtyrONuAfSN/qoYs=",
  "screens/timer.mjs": "sha256-CVqXD0bhnyu4UQVkIZH0hIYraiNjf2Cfsmg6HFbyY3w=",
  "screens/workout.mjs": "sha256-aUfUo1jBHQmQgtKN66K9BgTLcvzuyfBJLOdFGpyui88=",
  "sessions.mjs": "sha256-IXdkXTfTjJ48I5i+54/JJk7L9o4+frBJdkF4Hb2rWtI=",
  "settings.mjs": "sha256-p8LijdA4oxc1IvXMpUSQtsMPTbjiAr9t0AbsN7crwWk=",
  "signals.mjs": "sha256-XIr+J6/mWXKX5d4kOoL8biDTQ2FgjoaKbWBmLGVhGas=",
  "styles/components.css": "sha256-f5n5m/9ErHEe9kXgmIiKWCQ5SsQGK5iAumdVEqEGk8M=",
  "styles/tokens.css": "sha256-Hby59zDhNofYxBQFTwYDsQGW+2LNbqR+Y4a/lQQLbH8=",
  "timers.mjs": "sha256-x07fM3zUT3MG1gN2boLHsUS9lWLm4OH0RGhPAGW/MX4=",
  "ui.mjs": "sha256-28G5b+pP/Sgjc9T5K6rlTuduIhkLVsuAzDBDaUFCrcc=",
  "version.mjs": "sha256-99enD6EQWT9nN56y081t4Wf6972/ThoAGLd+zb7zv3c="
};
// ---

self.addEventListener("install", (event) => {
  event.waitUntil(fill());
});

// Every file must match its fingerprint. If one doesn't, such as during a half-finished upload, nothing is stored and the
// version already on the phone stays.
async function fill() {
  const cache = await caches.open(CACHE);
  const missing = [];
  for (const file of Object.keys(FILES)) if (!await cache.match(file)) missing.push(file);
  await cache.addAll(missing.map((file) => new Request(file, { cache: "reload", integrity: FILES[file] })));
}

self.addEventListener("message", (event) => {
  if (event.data === "use") self.skipWaiting();
  if (event.data === "refill") event.waitUntil(fill().catch(() => {})); // no internet: the next start tries again
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("kraft-") && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(request.mode === "navigate" ? "./" : request, { ignoreSearch: true });
    if (!kept) return fetch(request);
    // Safari may otherwise reuse a file from its memory right after an update, and run old and new files together.
    const headers = new Headers(kept.headers);
    headers.set("cache-control", "no-store");
    return new Response(await kept.arrayBuffer(), { status: kept.status, headers });
  })());
});
