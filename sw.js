// Keeps a copy of the whole app on the phone, so it opens without internet.
// Between the lines: made by "npm run offline". Don't edit by hand.
// ---
const CACHE = "kraft-258c5ae164e3";
const FILES = {
  "app.mjs": "sha256-ZFodNLn1raJMBdFAMqAHR7xgVnxTitWoqKHLOk6bnFA=",
  "backup.mjs": "sha256-4TtO9LpPXYlA95usUuoaeX3j3470TH/tQP7iVFncxq0=",
  "data.mjs": "sha256-Opu0b52rTZm+1WfXsM+s5pXRnOCurNk0phFwlpEWYZU=",
  "drafts.mjs": "sha256-XAT4FteO9LAZu49lRCpYgLIBRYv7jwqvQ6XpZuoajCs=",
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
  "icons/link.svg": "sha256-ZVyVwRTVlpLsPxmAI+2FyTahkXhpqwWzYPb8bCzhmBc=",
  "icons/minus.svg": "sha256-ZCiFB12QW3olZyIpxe6ve0z+XR2hePGs0RldbpMuTu0=",
  "icons/plus.svg": "sha256-nMSX1Mwes4z52q4Y9B/9waXiqEMdcCR7CFSXjzA/KNY=",
  "icons/tabs.svg": "sha256-EX2isxs1UlwqZaGVjima8VpV3FaBd0V1yddHpyvUYKM=",
  "./": "sha256-ubzQXAI3texcl2AAhlPYxOPGof14hDcuf1wZEtGZ+TQ=",
  "kraft.webmanifest": "sha256-F1NIpi2P8E2JwV5QwdiQuv9dhROKG7sVRfVurHkius8=",
  "linking.mjs": "sha256-iTam/xsBfvc5Rdj6BkfrzbOm+Ji4fhmy9zk85BiEcTs=",
  "moving.mjs": "sha256-2keSKlH5yjKEF4SCHRC0FlVXDEYjRfwDFtW3Rd5bSzA=",
  "offline.mjs": "sha256-kXvaBuZy/95NexpJb5GvhxTzI4Qon/wPFp2pG+iUT1A=",
  "picker.mjs": "sha256-JxXxMzNIiZ3+RtXnANcfmQ1O1k0JR2DIdcWE7iSS/IY=",
  "programs.mjs": "sha256-hP3R84qZv8Ihtib4H9ew9u6V/LDyjg2HZNOeFnohXtw=",
  "screens/exercises.mjs": "sha256-hFNqXLHNQHaK4OdkvylMhLDTC73nc1M5w/2BOLzSbx4=",
  "screens/habit.mjs": "sha256-X0NCtklEZ15/RwDmnWyokEaX/VyKh/d45Kboz1CLHwA=",
  "screens/program.mjs": "sha256-vRsJGZv2PBmIXxGOkCoqY2MnDkE96CDxdXIV9G0BLak=",
  "screens/settings.mjs": "sha256-CPGejyrzwQ3wXxfQV5yBsavfTKcLDPa4YmJveVMyMF0=",
  "screens/timer.mjs": "sha256-TKELwE/r8upE3iu6b/zqvyRsZe9aDweCfLw7w2H0owE=",
  "screens/workout.mjs": "sha256-DtCZC3C7toDxqZsXczIy9U9rWXLqpSv8dgDyD369Ut4=",
  "sessions.mjs": "sha256-K1VGvlFCv3QP0ZOJ/prYYb7+sBauwRuH8p6N2ouR9Sg=",
  "settings.mjs": "sha256-p8LijdA4oxc1IvXMpUSQtsMPTbjiAr9t0AbsN7crwWk=",
  "signals.mjs": "sha256-eyLqQrOKjTZtd7kFnos4VwzCuIFXDEja38c+AErAfcI=",
  "styles/components.css": "sha256-SNUeA28MF+JAdJowll9ME0BhplYONmgipPQKHmY7ojY=",
  "styles/tokens.css": "sha256-7f3kcs7MYxFBSgjfSyk49gX+Fa8qshUL4rfGzdwD1uA=",
  "supersets.mjs": "sha256-woXqftRetH7Esyl4Hgy3R4Jv6wRFK+LHRzo/ktljSOg=",
  "timers.mjs": "sha256-pPCT0AWA5/1nsYqpgglOi5yzzCHolPfULfhyH2DresQ=",
  "ui.mjs": "sha256-sVc+4ke+yh++CU0Eh+WYsDnQtfhB166pTR6Oq02DPX4=",
  "upright.mjs": "sha256-3xPR5C1yvACAMf3Bxs7IVzj2YYwkmFIOw8248TzM1B8=",
  "version.mjs": "sha256-HODviZYtdVngN9bYf4t/f12u7Uim5Y3Z9v7vUYGnsUg="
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
