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

/** Rename a person everywhere they're referenced (people lists + family roles). */
export function renamePerson(oldName, newName) {
  updateData((d) => {
    d.males = d.males.map((n) => (n === oldName ? newName : n));
    d.females = d.females.map((n) => (n === oldName ? newName : n));
    d.families = d.families.map(([parents, children]) => [
      parents.map((n) => (n === oldName ? newName : n)),
      children.map((n) => (n === oldName ? newName : n)),
    ]);
  }, "constructor");
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Finds the next `count` free "-N" disambiguation tags for `baseName`,
 * skipping any already used by unrelated homonyms (e.g. if "-1" is taken,
 * the next pair returned is [2, 3], not [1, 2]).
 */
function nextFreeTags(baseName, people, count) {
  const suffix = new RegExp(`^${escapeRegExp(baseName)}-(\\d+)$`);
  const used = new Set();
  for (const name of people) {
    const match = suffix.exec(name);
    if (match) used.add(Number(match[1]));
  }
  const tags = [];
  for (let n = 1; tags.length < count; n++) {
    if (!used.has(n)) tags.push(n);
  }
  return tags;
}

/**
 * Adds a person, resolving an exact-name collision by tagging both
 * homonyms instead of blocking (e.g. "Роза Бойд" -> existing one becomes
 * "Роза Бойд-1", the new one is added as "Роза Бойд-2"). Mirrors the "-N"
 * convention that get_display_name() on the backend already strips when
 * rendering. Returns what happened so the UI can inform the person.
 */
export function addPersonDedup(name, gender) {
  const people = allPeople();
  if (!people.includes(name)) {
    addPerson(name, gender);
    return { renamedFrom: null, renamedTo: null, added: name };
  }
  const [tag1, tag2] = nextFreeTags(name, people, 2);
  const renamedTo = `${name}-${tag1}`;
  const added = `${name}-${tag2}`;
  renamePerson(name, renamedTo);
  addPerson(added, gender);
  return { renamedFrom: name, renamedTo, added };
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

/** Wipe the current tree back to empty (used by the "Очистить всё" button). */
export function clearAll() {
  setData(emptyData(), "constructor");
}

const NAME_TAG_RE = /^(.*)-(\d+)$/;

/**
 * Splits "Роза Бойд-2" into { base: "Роза Бойд", tag: "2" } (tag is null
 * when untagged) so the UI can show the "-N" as a small badge instead of
 * plain text. Mirrors get_display_name() on the backend, which strips the
 * same suffix when rendering the tree.
 */
export function splitNameTag(name) {
  const match = NAME_TAG_RE.exec(name);
  return match ? { base: match[1], tag: match[2] } : { base: name, tag: null };
}
