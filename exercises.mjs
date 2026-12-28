// The exercises: the ones that come with Kraft, and your own.

export const CATEGORIES = { back: "Back", chest: "Chest", shoulders: "Shoulders", arms: "Arms", core: "Core", legs: "Legs", flexibility: "Flexibility", running: "Running" };

// Id, name, done with, and: "time" counts seconds instead of reps, "added" can take extra weight or a band, "sides" is done
// on each side, "biceps" or "triceps" paints only that part of the arm. The id is saved with every set you log: a name can
// change, an id never.
const STARTERS = {
  back: [
    ["pull-up", "Pull-up", "bodyweight", "added"],
    ["chin-up", "Chin-up", "bodyweight", "added"],
    ["wide-pull-up", "Wide pull-up", "bodyweight", "added"],
    ["archer-pull-up", "Archer pull-up", "bodyweight"],
    ["one-arm-pull-up-negative", "One-arm pull-up negative", "bodyweight"],
    ["scapula-pull-up", "Scapula pull-up", "bodyweight"],
    ["muscle-up-bar", "Muscle-up, bar", "bodyweight", "added"],
    ["muscle-up-rings", "Muscle-up, rings", "bodyweight"],
    ["bodyweight-row", "Bodyweight row", "bodyweight", "added"],
    ["ring-row", "Ring row", "bodyweight", "added"],
    ["barbell-row", "Barbell row", "weights"],
    ["dumbbell-row", "Dumbbell row", "weights"],
    ["tuck-front-lever", "Tuck front lever", "bodyweight", "time"],
    ["advanced-tuck-front-lever", "Advanced tuck front lever", "bodyweight", "time"],
    ["straddle-front-lever", "Straddle front lever", "bodyweight", "time"],
    ["front-lever", "Front lever", "bodyweight", "time"],
    ["front-lever-raise", "Front lever raise", "bodyweight"],
    ["back-lever", "Back lever", "bodyweight", "time"],
    ["dead-hang", "Dead hang", "bodyweight", "time"],
    ["lat-pulldown", "Lat pulldown", "machines"],
    ["close-grip-pulldown", "Close-grip pulldown", "machines"],
    ["seated-cable-row", "Seated cable row", "machines"],
    ["machine-row", "Machine row", "machines"],
    ["straight-arm-pulldown", "Straight-arm pulldown", "machines"],
    ["t-bar-row", "T-bar row", "weights"],
    ["chest-supported-row", "Chest-supported row", "weights"],
    ["shrug", "Shrug", "weights"],
    ["back-extension", "Back extension", "bodyweight", "added"],
  ],
  chest: [
    ["push-up", "Push-up", "bodyweight", "added"],
    ["diamond-push-up", "Diamond push-up", "bodyweight", "added"],
    ["archer-push-up", "Archer push-up", "bodyweight"],
    ["pseudo-planche-push-up", "Pseudo planche push-up", "bodyweight"],
    ["ring-push-up", "Ring push-up", "bodyweight", "added"],
    ["dip", "Dip", "bodyweight", "added"],
    ["ring-dip", "Ring dip", "bodyweight", "added"],
    ["straight-bar-dip", "Straight bar dip", "bodyweight", "added"],
    ["bench-press", "Bench press", "weights"],
    ["incline-dumbbell-press", "Incline dumbbell press", "weights"],
    ["dumbbell-bench-press", "Dumbbell bench press", "weights"],
    ["incline-bench-press", "Incline bench press", "weights"],
    ["dumbbell-fly", "Dumbbell fly", "weights"],
    ["machine-chest-press", "Machine chest press", "machines"],
    ["pec-deck", "Pec deck", "machines"],
    ["cable-fly", "Cable fly", "machines"],
  ],
  shoulders: [
    ["face-pull", "Face pull", "machines"],
    ["pike-push-up", "Pike push-up", "bodyweight"],
    ["handstand-push-up", "Handstand push-up", "bodyweight"],
    ["overhead-press", "Overhead press", "weights"],
    ["lateral-raise", "Lateral raise", "weights"],
    ["handstand", "Handstand", "bodyweight", "time"],
    ["wall-handstand", "Wall handstand", "bodyweight", "time"],
    ["tuck-planche", "Tuck planche", "bodyweight", "time"],
    ["advanced-tuck-planche", "Advanced tuck planche", "bodyweight", "time"],
    ["straddle-planche", "Straddle planche", "bodyweight", "time"],
    ["planche", "Planche", "bodyweight", "time"],
    ["planche-lean", "Planche lean", "bodyweight", "time"],
    ["human-flag", "Human flag", "bodyweight", "time"],
    ["ring-support", "Ring support", "bodyweight", "time"],
    ["dumbbell-shoulder-press", "Dumbbell shoulder press", "weights"],
    ["arnold-press", "Arnold press", "weights"],
    ["front-raise", "Front raise", "weights"],
    ["upright-row", "Upright row", "weights"],
    ["rear-delt-fly", "Rear delt fly", "weights"],
    ["machine-shoulder-press", "Machine shoulder press", "machines"],
    ["cable-lateral-raise", "Cable lateral raise", "machines"],
    ["reverse-pec-deck", "Reverse pec deck", "machines"],
  ],
  arms: [
    ["biceps-curl", "Biceps curl", "weights", "biceps"],
    ["triceps-extension", "Triceps extension", "weights", "triceps"],
    ["barbell-curl", "Barbell curl", "weights", "biceps"],
    ["hammer-curl", "Hammer curl", "weights", "biceps"],
    ["incline-dumbbell-curl", "Incline dumbbell curl", "weights", "biceps"],
    ["preacher-curl", "Preacher curl", "weights", "biceps"],
    ["wrist-curl", "Wrist curl", "weights"],
    ["skull-crusher", "Skull crusher", "weights", "triceps"],
    ["close-grip-bench-press", "Close-grip bench press", "weights", "triceps"],
    ["cable-curl", "Cable curl", "machines", "biceps"],
    ["triceps-pushdown", "Triceps pushdown", "machines", "triceps"],
    ["overhead-cable-extension", "Overhead cable extension", "machines", "triceps"],
  ],
  legs: [
    ["squat", "Squat", "weights"],
    ["front-squat", "Front squat", "weights"],
    ["pistol-squat", "Pistol squat", "bodyweight", "added", "sides"],
    ["shrimp-squat", "Shrimp squat", "bodyweight", "added", "sides"],
    ["bulgarian-split-squat", "Bulgarian split squat", "weights", "sides"],
    ["lunge", "Lunge", "weights", "sides"],
    ["deadlift", "Deadlift", "weights"],
    ["romanian-deadlift", "Romanian deadlift", "weights"],
    ["nordic-curl", "Nordic curl", "bodyweight", "added"],
    ["calf-raise", "Calf raise", "bodyweight", "added"],
    ["goblet-squat", "Goblet squat", "weights"],
    ["hip-thrust", "Hip thrust", "weights"],
    ["step-up", "Step-up", "weights", "sides"],
    ["leg-press", "Leg press", "machines"],
    ["hack-squat", "Hack squat", "machines"],
    ["leg-extension", "Leg extension", "machines"],
    ["lying-leg-curl", "Lying leg curl", "machines"],
    ["seated-leg-curl", "Seated leg curl", "machines"],
    ["seated-calf-raise", "Seated calf raise", "machines"],
    ["hip-abduction", "Hip abduction", "machines"],
    ["hip-adduction", "Hip adduction", "machines"],
  ],
  flexibility: [
    ["front-split", "Front split", "bodyweight", "time", "sides"],
    ["middle-split", "Middle split", "bodyweight", "time"],
    ["pancake", "Pancake", "bodyweight", "time", "added"],
    ["pike-fold", "Pike fold", "bodyweight", "time", "added"],
    ["jefferson-curl", "Jefferson curl", "weights"],
    ["bridge", "Bridge", "bodyweight", "time"],
    ["couch-stretch", "Couch stretch", "bodyweight", "time", "sides"],
    ["hip-flexor-lunge", "Hip flexor lunge", "bodyweight", "time", "sides"],
    ["pigeon", "Pigeon", "bodyweight", "time", "sides"],
    ["frog", "Frog", "bodyweight", "time"],
    ["deep-squat-hold", "Deep squat hold", "bodyweight", "time"],
    ["cossack-squat", "Cossack squat", "bodyweight", "added", "sides"],
    ["german-hang", "German hang", "bodyweight", "time"],
    ["shoulder-opener", "Shoulder opener", "bodyweight", "time"],
    ["side-bend", "Side bend", "bodyweight", "time", "sides"],
  ],
  running: [
    ["jump-rope", "Jump rope", "bodyweight", "time"],
    ["sprint", "Sprint", "bodyweight", "time"],
  ],
  core: [
    ["l-sit", "L-sit", "bodyweight", "time"],
    ["v-sit", "V-sit", "bodyweight", "time"],
    ["plank", "Plank", "bodyweight", "time"],
    ["side-plank", "Side plank", "bodyweight", "time", "sides"],
    ["hollow-hold", "Hollow hold", "bodyweight", "time"],
    ["hanging-leg-raise", "Hanging leg raise", "bodyweight", "added"],
    ["toes-to-bar", "Toes to bar", "bodyweight"],
    ["ab-wheel", "Ab wheel", "bodyweight"],
    ["dragon-flag", "Dragon flag", "bodyweight"],
    ["crunch", "Crunch", "bodyweight", "added"],
    ["cable-crunch", "Cable crunch", "machines"],
  ],
};

const starters = Object.entries(STARTERS).flatMap(([category, rows]) => rows.map(([id, name, how, ...more]) => ({
  id, name, category, with: how,
  count: more.includes("time") ? "time" : "reps",
  added: more.includes("added"),
  sides: more.includes("sides"),
  figure: more.find((m) => m === "biceps" || m === "triceps") ?? category,
})));

// The words under an exercise's name.
export function kindOf({ category, with: how, count, added, sides }) {
  const kind = how === "machines" ? "Machine" : how === "weights" ? "Weight"
    : count === "time" ? (category === "flexibility" ? "Flexibility" : "Hold")
      : added ? "BW + weight" : "Bodyweight";
  return sides ? `${kind}, each side` : kind;
}

// Says what you will fill in for each set.
export function logsOf({ with: how, count, added }) {
  const unit = count === "time" ? "seconds" : "reps";
  if (how !== "bodyweight") return `You log kg and ${unit}.`;
  return added ? `You log added kg or a band, and ${unit}.` : `You log ${unit}.`;
}

// For searching: no capitals, accents or signs.
const LETTERS = { ø: "o", æ: "ae", ł: "l", ß: "ss" };
const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[øæłß]/g, (l) => LETTERS[l]).replace(/[^\p{L}\p{M}\p{N} ]/gu, "");
const joined = (text) => plain(text).replaceAll(" ", "");
// For "is it already there": only capitals, spaces and dashes don't matter.
const same = (text) => text.normalize("NFC").toLowerCase().replace(/[\s-]/g, "");

// "pull up", "PULLUP" and "Pull-up" all find Pull-up, and the words can come in any order. The exact name comes first, then
// names that start with it. If nothing is found, "dips" is tried as "dip".
export function search(list, text) {
  const all = joined(text);
  if (!all) return text.trim() ? list.filter(({ name }) => name.includes(text.trim())) : []; // only signs or emoji
  const words = plain(text).split(" ").filter(Boolean);
  const hits = (one, each) => list.filter(({ name }) => joined(name).includes(one) || each.every((word) => joined(name).includes(word)));
  const single = (word) => (word.length > 2 ? word.replace(/s$/, "") : word);
  let start = all;
  let found = hits(all, words);
  if (!found.length) {
    start = single(all);
    found = hits(start, words.map(single));
  }
  const rank = ({ name }) => (joined(name) === start ? 0 : joined(name).startsWith(start) ? 1 : 2);
  return found.sort((a, b) => rank(a) - rank(b));
}

export const LONGEST_NAME = 40;

// One damaged entry must not keep the whole app from opening.
export const isExercise = (e) => typeof e.name === "string" && Object.hasOwn(CATEGORIES, e.category);

export async function loadExercises(data) {
  const shown = (e) => ({ ...e, figure: e.category }); // worked out, not saved
  const own = (await data.all("exercises")).filter(isExercise).map(shown);
  const sort = () => own.sort((a, b) => a.name.localeCompare(b.name));
  sort();
  const all = () => [...own, ...starters];
  const get = (id) => all().find((e) => e.id === id);
  return {
    all,
    has: (id) => Boolean(get(id)),
    // A workout can name an exercise that is gone, for example after restoring an older backup. It must still open.
    get: (id) => get(id) ?? { id, name: "Unknown exercise", category: "core", figure: "core", with: "bodyweight", count: "reps" },
    in: (category) => all().filter((e) => e.category === category),
    named: (name) => all().find((e) => same(e.name) === same(name)),
    async add({ name, category, with: how, count, added, sides }) {
      const exercise = { id: `own-${crypto.randomUUID()}`, name, category, with: how, count, added: added && how === "bodyweight", sides };
      await data.put("exercises", exercise);
      own.push(shown(exercise));
      sort();
      return exercise;
    },
  };
}
