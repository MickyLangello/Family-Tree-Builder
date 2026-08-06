function emptyData() {
  return { families: [], males: [], females: [] };
}

/**
 * Single source of truth for the tree being edited. Both editors
 * (constructor + JSON) read from and write to this store; whichever one
 * isn't currently focused re-renders itself from `state.data` whenever it
 * changes elsewhere.
 */
export const state = {
  data: emptyData(),
  listeners: new Set(),
};

export function subscribe(fn) {
  state.listeners.add(fn);
  return () => state.listeners.delete(fn);
}

function notify(origin) {
  for (const fn of state.listeners) fn(state.data, origin);
}

/** Replace the whole dataset (e.g. after loading JSON/sample/saved tree). */
export function setData(data, origin = null) {
  state.data = data;
  notify(origin);
}

/** Mutate in place via `fn(draft)`, then notify. */
export function updateData(fn, origin = null) {
  fn(state.data);
  notify(origin);
}

export function allPeople(data = state.data) {
  return [...data.males, ...data.females];
}

export function genderOf(name, data = state.data) {
  if (data.males.includes(name)) return "male";
  if (data.females.includes(name)) return "female";
  return null;
}

/**
 * Mirrors the Pydantic validation in backend/app/models.py so the person
 * gets instant feedback in the JSON editor instead of waiting on a 422.
 * Returns a list of human-readable problem strings (empty = valid).
 */
export function validate(data) {
  const problems = [];

  if (!data || typeof data !== "object") return ["Данные должны быть JSON-объектом"];
  const { families, males, females } = data;

  if (!Array.isArray(families)) problems.push("families должен быть массивом");
  if (!Array.isArray(males)) problems.push("males должен быть массивом строк");
  if (!Array.isArray(females)) problems.push("females должен быть массивом строк");
  if (problems.length) return problems;

  const maleSet = new Set(males);
  const femaleSet = new Set(females);
  const overlap = males.filter((m) => femaleSet.has(m));
  if (overlap.length) problems.push(`Есть и в males, и в females: ${overlap.join(", ")}`);

  const known = new Set([...males, ...females]);
  const referenced = new Set();

  families.forEach((entry, i) => {
    if (!Array.isArray(entry) || entry.length !== 2) {
      problems.push(`families[${i}]: ожидается пара [parents, children]`);
      return;
    }
    const [parents, children] = entry;
    if (!Array.isArray(parents) || parents.length < 1 || parents.length > 2) {
      problems.push(`families[${i}]: parents должен содержать 1 или 2 имени`);
    } else if (new Set(parents).size !== parents.length) {
      problems.push(`families[${i}]: повторяющееся имя родителя`);
    } else {
      parents.forEach((p) => referenced.add(p));
    }
    if (!Array.isArray(children)) {
      problems.push(`families[${i}]: children должен быть массивом`);
    } else {
      children.forEach((c) => referenced.add(c));
    }
  });

  const unknown = [...referenced].filter((n) => !known.has(n));
  if (unknown.length) {
    problems.push(`Имена встречаются в families, но не в males/females: ${unknown.join(", ")}`);
  }

  return problems;
}

/* ───────────────────────── mutation helpers used by the constructor UI ───────────────────────── */

export function addPerson(name, gender) {
  updateData((d) => {
    (gender === "male" ? d.males : d.females).push(name);
  }, "constructor");
}

export function removePerson(name) {
  updateData((d) => {
    d.males = d.males.filter((n) => n !== name);
    d.females = d.females.filter((n) => n !== name);
    d.families = d.families
      .map(([parents, children]) => [
        parents.filter((n) => n !== name),
        children.filter((n) => n !== name),
      ])
      .filter(([parents]) => parents.length > 0);
  }, "constructor");
}

export function addFamily(parents, children) {
  updateData((d) => {
    d.families.push([parents, children]);
  }, "constructor");
}

export function removeFamily(index) {
  updateData((d) => {
    d.families.splice(index, 1);
  }, "constructor");
}
