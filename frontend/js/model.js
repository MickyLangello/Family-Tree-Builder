import { t } from "./i18n.js?v=1";

function emptyData() {
  return { families: [], males: [], females: [] };
}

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

/** Полностью заменяет данные (загрузка JSON/примера/сохранённого дерева). */
export function setData(data, origin = null) {
  state.data = data;
  notify(origin);
}

/** Мутирует данные через fn(draft) и уведомляет подписчиков. */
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

/** Дублирует Pydantic-валидацию бэкенда для мгновенной обратной связи в редакторе. */
export function validate(data) {
  const problems = [];

  if (!data || typeof data !== "object") return [t("validate.not_object")];
  const { families, males, females } = data;

  if (!Array.isArray(families)) problems.push(t("validate.families_array"));
  if (!Array.isArray(males)) problems.push(t("validate.males_array"));
  if (!Array.isArray(females)) problems.push(t("validate.females_array"));
  if (problems.length) return problems;

  const maleSet = new Set(males);
  const femaleSet = new Set(females);
  const overlap = males.filter((m) => femaleSet.has(m));
  if (overlap.length) problems.push(t("validate.overlap", { names: overlap.join(", ") }));

  const known = new Set([...males, ...females]);
  const referenced = new Set();

  families.forEach((entry, i) => {
    if (!Array.isArray(entry) || entry.length !== 2) {
      problems.push(t("validate.pair", { i }));
      return;
    }
    const [parents, children] = entry;
    if (!Array.isArray(parents) || parents.length < 1 || parents.length > 2) {
      problems.push(t("validate.parents_count", { i }));
    } else if (new Set(parents).size !== parents.length) {
      problems.push(t("validate.parents_dup", { i }));
    } else {
      parents.forEach((p) => referenced.add(p));
    }
    if (!Array.isArray(children)) {
      problems.push(t("validate.children_array", { i }));
    } else {
      children.forEach((c) => referenced.add(c));
    }
  });

  const unknown = [...referenced].filter((n) => !known.has(n));
  if (unknown.length) {
    problems.push(t("validate.unknown_names", { names: unknown.join(", ") }));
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

/** Переименовывает человека везде, где он упомянут. */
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

/** Находит count свободных "-N" тегов для baseName, пропуская занятые. */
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

/** Добавляет человека; при совпадении имени тегирует оба омонима "-N"
 * вместо блокировки. Возвращает результат для уведомления в UI. */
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

/** Полностью очищает текущее дерево. */
export function clearAll() {
  setData(emptyData(), "constructor");
}

const NAME_TAG_RE = /^(.*)-(\d+)$/;

/** Разбивает "Роза Бойд-2" на { base, tag } для отрисовки "-N" отдельным значком. */
export function splitNameTag(name) {
  const match = NAME_TAG_RE.exec(name);
  return match ? { base: match[1], tag: match[2] } : { base: name, tag: null };
}
