// Everything Kraft remembers, kept on the phone (IndexedDB).

// One step per version of the data. Never change or remove a step that has been on the phone: add a new one, and a test
// that opens data saved by the version before it.
export const STEPS = [
  (db) => {
    for (const name of ["exercises", "programs", "done", "timers"]) db.createObjectStore(name, { keyPath: "id" });
    for (const name of ["weights", "ticks"]) db.createObjectStore(name, { keyPath: "date" });
    db.createObjectStore("settings", { keyPath: "name" });
  },
  // 2: every exercise has a work time (0 is none), and one that runs by itself is "run" instead of "hold".
  (db, transaction) => {
    const each = (name, change) => {
      const store = transaction.objectStore(name);
      store.getAll().onsuccess = ({ target }) => { for (const value of target.result) if (change(value)) store.put(value); };
    };
    const list = (value) => (Array.isArray(value) ? value.filter((v) => v && typeof v === "object") : []);
    each("programs", (program) => {
      const plans = list(program.workouts).flatMap((w) => list(w.exercises));
      for (const plan of plans) plan.work = 0;
      return plans.length;
    });
    each("done", (session) => {
      for (const entry of list(session.exercises)) {
        entry.work = 0;
        if (entry.asked) entry.asked.work = 0;
      }
      const { hold } = session;
      delete session.hold;
      session.run = null;
      // One tap was one set then. If its time ran out meanwhile (5 seconds to get ready, for each side), that set is done.
      const entry = hold && list(session.exercises).find((e) => e.id === hold.entry);
      const set = entry?.sets?.[hold.set];
      const end = set && hold.start + (5 + set.amount) * (entry.sides ? 2 : 1) * 1000;
      if (end <= Date.now()) set.at = end;
      return true;
    });
  },
  // 3: exercises that count reps have a work time of 40 seconds, also the ones from before. None was only what it started with. The
  // same for what Program asked last time, or it would look as if Program was changed since. A run knows whether its sets are "open".
  (db, transaction) => {
    const list = (value) => (Array.isArray(value) ? value.filter((v) => v && typeof v === "object") : []);
    const holds = new Set(("tuck-front-lever advanced-tuck-front-lever straddle-front-lever front-lever back-lever dead-hang handstand " +
      "wall-handstand tuck-planche advanced-tuck-planche straddle-planche planche planche-lean human-flag ring-support " +
      "front-split middle-split pancake pike-fold bridge couch-stretch hip-flexor-lunge pigeon frog deep-squat-hold german-hang " +
      "shoulder-opener side-bend jump-rope sprint l-sit v-sit plank side-plank hollow-hold").split(" "));
    const each = (name, change) => {
      const store = transaction.objectStore(name);
      store.getAll().onsuccess = ({ target }) => { for (const value of target.result) if (change(value)) store.put(value); };
    };
    transaction.objectStore("exercises").getAll().onsuccess = ({ target }) => {
      for (const own of target.result) if (own.count === "time") holds.add(own.id);
      each("programs", (program) => {
        const plans = list(program.workouts).flatMap((w) => list(w.exercises)).filter((plan) => !holds.has(plan.exercise));
        for (const plan of plans) plan.work ||= 40;
        return plans.length;
      });
    };
    each("done", (session) => {
      for (const entry of list(session.exercises)) {
        if (entry.count === "time") continue;
        entry.work ||= 40;
        if (entry.asked) entry.asked.work ||= 40;
      }
      if (session.run) session.run.open = false;
      return true;
    });
  },
  // 4: a workout can be a circuit, and an exercise can be in a superset, with a time to move. Everything from before is neither. The time
  // to move is also in what Program asked last time, or it would look as if Program was changed since.
  (db, transaction) => {
    const list = (value) => (Array.isArray(value) ? value.filter((v) => v && typeof v === "object") : []);
    const each = (name, change) => {
      const store = transaction.objectStore(name);
      store.getAll().onsuccess = ({ target }) => { for (const value of target.result) { change(value); store.put(value); } };
    };
    each("programs", (program) => {
      for (const workout of list(program.workouts)) {
        workout.circuit = null;
        for (const plan of list(workout.exercises)) Object.assign(plan, { superset: null, move: 10 });
      }
    });
    each("done", (session) => {
      session.circuit = null;
      for (const entry of list(session.exercises)) {
        Object.assign(entry, { superset: null, move: 10 });
        if (entry.asked) entry.asked.move = 10;
      }
    });
  },
];

// Each step begins when the one before it has written everything, or it would read the data from before that step and put it back.
// The phone does what it is asked in order, so a question asked now is answered after all that was asked before. A step may read,
// then read more, then write: a few questions, one after another, wait for all of that.
const DEEP = 6;
function inTurn([step, ...rest], db, transaction, failed) {
  if (!step) return;
  try {
    step(db, transaction);
  } catch (error) {
    failed(error);
    return;
  }
  const wait = (n) => {
    if (!n || !db.objectStoreNames.length) return inTurn(rest, db, transaction, failed);
    transaction.objectStore(db.objectStoreNames[0]).count().onsuccess = () => wait(n - 1);
  };
  if (rest.length) wait(DEEP);
}

// "limit" is how long the phone gets to open the data, in ms. Changing old data over may take as long as it needs.
export function openData({ name = "kraft", steps = STEPS, limit = 6000 } = {}) {
  let opening;
  let closed; // everything is being replaced: other changes wait, and only go on when that failed

  function connect() {
    opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(name, steps.length);
      let blocked = false;
      let late = false;
      const timer = setTimeout(() => {
        late = true;
        reject(new DOMException("The data did not open in time", blocked ? "BlockedError" : "TimeoutError"));
      }, limit);
      request.onblocked = () => { blocked = true; };
      request.onupgradeneeded = ({ oldVersion }) => {
        if (late) return request.transaction.abort(); // the app gave up on this one: change nothing
        clearTimeout(timer);
        inTurn(steps.slice(oldVersion), request.result, request.transaction, (error) => {
          reject(error);
          request.transaction.abort(); // the old data stays exactly as it was
        });
      };
      request.onerror = () => {
        clearTimeout(timer);
        reject(request.error);
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
        if (late) return db.close();
        db.onclose = () => { opening = undefined; };
        db.onversionchange = () => { db.close(); opening = undefined; };
        resolve(db);
      };
    }).catch((error) => {
      opening = undefined;
      throw error;
    });
    return opening;
  }

  // Resolves only once the phone has really saved the change.
  // "store" is the name of one, or nothing for all of them at once.
  async function run(store, mode, work, retry = true) {
    let db = await connect();
    while (closed && store && mode === "readwrite") {
      await closed;
      db = await connect();
    }
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(store ?? [...db.objectStoreNames], mode, { durability: "strict" });
        let refused;
        const request = work(store ? transaction.objectStore(store) : transaction, (error) => { refused = error; transaction.abort(); });
        transaction.oncomplete = () => resolve(request?.result);
        transaction.onabort = () => reject(refused ?? transaction.error);
      });
    } catch (error) {
      // iPhones sometimes drop the connection while the app is in the background. Open it again, once.
      if (!retry || !["InvalidStateError", "UnknownError"].includes(error?.name)) throw error;
      db.close();
      opening = undefined;
      return run(store, mode, work, false);
    }
  }

  return {
    version: steps.length,
    open: async () => { await connect(); },
    // Everything as it is at one moment: { store name: [values] }
    everything: async () => {
      const found = {};
      await run(undefined, "readonly", (all) => {
        for (const name of all.objectStoreNames) all.objectStore(name).getAll().onsuccess = ({ target }) => { found[name] = target.result; };
      });
      return found;
    },
    // Everything goes, and this comes instead. If any of it fails, nothing has changed. After it, this page saves nothing more:
    // it still shows what was here before, so load it again.
    replaceAll: async (stores) => {
      let open;
      closed = new Promise((resolve) => { open = () => { closed = undefined; resolve(); }; });
      await run(undefined, "readwrite", (all, refuse) => {
        try {
          for (const name of all.objectStoreNames) {
            const store = all.objectStore(name);
            store.clear();
            for (const value of stores[name]) store.put(value);
          }
        } catch (error) {
          refuse(error);
        }
      }).catch((error) => { open(); throw error; });
    },
    close: async () => { (await connect()).close(); opening = undefined; },
    // Only for a database that was made to change old data over.
    destroy: async () => {
      (await connect()).close();
      opening = undefined;
      await new Promise((resolve) => { const request = indexedDB.deleteDatabase(name); request.onsuccess = request.onerror = request.onblocked = resolve; });
    },
    get: (store, key) => run(store, "readonly", (s) => s.get(key)),
    all: (store) => run(store, "readonly", (s) => s.getAll()),
    put: async (store, value) => { await run(store, "readwrite", (s) => s.put(value)); },
    // Saves "value", or removes it when there is none, but only if "ours" agrees with what is on the phone at that moment.
    // Otherwise another opened copy of Kraft changed it, and nothing is written.
    replace: async (store, key, value, ours) => {
      await run(store, "readwrite", (s, refuse) => {
        const request = s.get(key);
        request.onsuccess = () => {
          if (!ours(request.result)) return refuse(new DOMException("Changed in another copy", "StaleError"));
          try {
            if (value) s.put(value);
            else s.delete(key);
          } catch (error) {
            refuse(error);
          }
        };
        return request;
      });
    },
    // Changes one value as it is on the phone at that moment, and gives the new one.
    change: async (store, key, work) => {
      let next;
      await run(store, "readwrite", (s, refuse) => {
        const request = s.get(key);
        request.onsuccess = () => {
          try {
            s.put(next = work(request.result));
          } catch (error) {
            refuse(error);
          }
        };
        return request;
      });
      return next;
    },
    remove: async (store, key) => { await run(store, "readwrite", (s) => s.delete(key)); },
  };
}
