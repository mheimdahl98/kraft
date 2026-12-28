// The choices in Settings, read once at the start.
export const DEFAULTS = { work: true, sounds: true, remind: true, protein: 1.6 /* backup: when the last one was saved, ms */ };

export async function loadSettings(data) {
  const values = { ...DEFAULTS };
  for (const { name, value } of await data.all("settings")) values[name] = value;
  return {
    get: (name) => values[name],
    async set(name, value) {
      await data.put("settings", { name, value });
      values[name] = value;
    },
  };
}
