/**
 * Minimal i18n layer: no build step, no external library.
 *
 * Language resolution order (highest priority first):
 *   1. Explicit user choice, persisted in localStorage (same storage the
 *      app already uses for trees, see storage.js) — so once picked, it's
 *      never re-detected from the browser again.
 *   2. Browser language (`navigator.language`), matched against
 *      SUPPORTED_LANGS.
 *   3. DEFAULT_LANG as a last-resort fallback.
 *
 * Usage:
 *   import { t, initI18n } from "./i18n.js?v=1";
 *   initI18n();               // detects/loads lang, translates the DOM, wires the switcher
 *   t("toast.renamed", { from, to, added })
 */

const STORAGE_KEY = "family-tree:lang";
export const SUPPORTED_LANGS = ["ru", "en"];
const DEFAULT_LANG = "ru";

const DICTS = {
  ru: {
    "app.title": "Родословная",
    "app.tagline": "Редактор семейного древа",
    "app.generate": "Перегенерировать",
    "app.generating": "Строим...",
    "zoom.out": "Уменьшить",
    "zoom.reset": "Уместить на экран",
    "zoom.reset.title": "Уместить дерево на экране",
    "zoom.in": "Увеличить",
    "tabs.aria": "Режим редактирования",
    "tabs.constructor": "Конструктор",
    "tabs.json": "JSON",
    "people.title": "Люди",
    "people.name.placeholder": "Имя человека",
    "people.gender.aria": "Пол",
    "people.gender.male": "М",
    "people.gender.female": "Ж",
    "people.add": "Добавить",
    "people.group.male": "Мужчины",
    "people.group.female": "Женщины",
    "families.title": "Семьи",
    "families.parent1": "Родитель 1",
    "families.parent2": "Родитель 2",
    "families.optional": "необязательно",
    "families.parent2.none": "Нет",
    "families.children": "Дети",
    "families.add": "Добавить семью",
    "families.no_children": "нет детей",
    "families.row.title": "Показать эту семью на дереве",
    "families.delete.title": "Удалить семью",
    "families.need_parent": "Нужен хотя бы один родитель.",
    "json.title": "JSON",
    "json.hint": "families / males / females",
    "json.format": "Форматировать",
    "json.invalid": "Некорректный JSON: {message}",
    "storage.title": "Мои деревья",
    "storage.clear_all": "Очистить всё",
    "storage.select_default": "Выберите дерево",
    "storage.delete": "Удалить",
    "storage.save_name.placeholder": "Название для сохранения",
    "storage.save_as": "Сохранить как…",
    "storage.export": "Экспорт",
    "storage.download": "Скачать",
    "storage.import": "Импорт JSON",
    "canvas.empty": "Добавьте людей и семьи — древо построится автоматически",
    "person.show.title": "Показать «{name}» на дереве",
    "person.delete.title": "Удалить «{name}» (и его роль во всех семьях)",
    "person.delete.confirm": "Удалить «{name}»? Это также уберёт его/её из всех семей, где он(а) указан(а).",
    "toast.renamed": "«{from}» уже есть → стал «{to}», новый добавлен как «{added}».",
    "storage.save_name.empty": "Введите название для сохранения.",
    "storage.name_reserved": "Это название зарезервировано под встроенный пример, выберите другое.",
    "storage.delete_confirm": "Удалить сохранённое дерево «{name}»?",
    "export.wait_render": "Сначала дождитесь построения дерева.",
    "export.preparing_png": "Готовим PNG…",
    "export.preparing_pdf": "Готовим PDF…",
    "export.png_failed": "Не удалось создать PNG",
    "export.svg_to_png_failed": "Не удалось преобразовать дерево в PNG",
    "import.file_errors": "Файл содержит ошибки:\n{problems}",
    "import.read_failed": "Не удалось прочитать файл: {message}",
    "sample.load_failed": "Не удалось загрузить пример: {message}",
    "sample.jp": "Пример: японцы",
    "sample.en": "Пример: англичане",
    "clear_all.confirm": "Очистить всё текущее дерево (людей и семьи)? Сохранённые деревья в «Мои деревья» это не затронет.",
    "validate.not_object": "Данные должны быть JSON-объектом",
    "validate.families_array": "families должен быть массивом",
    "validate.males_array": "males должен быть массивом строк",
    "validate.females_array": "females должен быть массивом строк",
    "validate.overlap": "Есть и в males, и в females: {names}",
    "validate.pair": "families[{i}]: ожидается пара [parents, children]",
    "validate.parents_count": "families[{i}]: parents должен содержать 1 или 2 имени",
    "validate.parents_dup": "families[{i}]: повторяющееся имя родителя",
    "validate.children_array": "families[{i}]: children должен быть массивом",
    "validate.unknown_names": "Имена встречаются в families, но не в males/females: {names}",
    "lang.switch.title": "Switch to English",
    "lang.switch.label": "EN",
  },
  en: {
    "app.title": "Family Tree",
    "app.tagline": "Family tree editor",
    "app.generate": "Regenerate",
    "app.generating": "Building...",
    "zoom.out": "Zoom out",
    "zoom.reset": "Fit to screen",
    "zoom.reset.title": "Fit the tree to the screen",
    "zoom.in": "Zoom in",
    "tabs.aria": "Editing mode",
    "tabs.constructor": "Constructor",
    "tabs.json": "JSON",
    "people.title": "People",
    "people.name.placeholder": "Person's name",
    "people.gender.aria": "Gender",
    "people.gender.male": "M",
    "people.gender.female": "F",
    "people.add": "Add",
    "people.group.male": "Men",
    "people.group.female": "Women",
    "families.title": "Families",
    "families.parent1": "Parent 1",
    "families.parent2": "Parent 2",
    "families.optional": "optional",
    "families.parent2.none": "None",
    "families.children": "Children",
    "families.add": "Add family",
    "families.no_children": "no children",
    "families.row.title": "Show this family on the tree",
    "families.delete.title": "Delete family",
    "families.need_parent": "At least one parent is required.",
    "json.title": "JSON",
    "json.hint": "families / males / females",
    "json.format": "Format",
    "json.invalid": "Invalid JSON: {message}",
    "storage.title": "My trees",
    "storage.clear_all": "Clear all",
    "storage.select_default": "Select a tree",
    "storage.delete": "Delete",
    "storage.save_name.placeholder": "Name to save as",
    "storage.save_as": "Save as…",
    "storage.export": "Export",
    "storage.download": "Download",
    "storage.import": "Import JSON",
    "canvas.empty": "Add people and families — the tree builds automatically",
    "person.show.title": "Show \u201c{name}\u201d on the tree",
    "person.delete.title": "Delete \u201c{name}\u201d (and their role in every family)",
    "person.delete.confirm": "Delete \u201c{name}\u201d? This will also remove them from every family they're listed in.",
    "toast.renamed": "\u201c{from}\u201d already exists \u2192 became \u201c{to}\u201d, the new one was added as \u201c{added}\u201d.",
    "storage.save_name.empty": "Enter a name to save as.",
    "storage.name_reserved": "This name is reserved for a built-in sample, please choose another.",
    "storage.delete_confirm": "Delete the saved tree \u201c{name}\u201d?",
    "export.wait_render": "Wait for the tree to render first.",
    "export.preparing_png": "Preparing PNG…",
    "export.preparing_pdf": "Preparing PDF…",
    "export.png_failed": "Failed to create PNG",
    "export.svg_to_png_failed": "Failed to convert the tree to PNG",
    "import.file_errors": "The file has errors:\n{problems}",
    "import.read_failed": "Failed to read the file: {message}",
    "sample.load_failed": "Failed to load the sample: {message}",
    "sample.jp": "Sample: Japanese",
    "sample.en": "Sample: English",
    "clear_all.confirm": "Clear the whole current tree (people and families)? Trees saved in \u201cMy trees\u201d will not be affected.",
    "validate.not_object": "Data must be a JSON object",
    "validate.families_array": "families must be an array",
    "validate.males_array": "males must be an array of strings",
    "validate.females_array": "females must be an array of strings",
    "validate.overlap": "Present in both males and females: {names}",
    "validate.pair": "families[{i}]: expected a pair [parents, children]",
    "validate.parents_count": "families[{i}]: parents must contain 1 or 2 names",
    "validate.parents_dup": "families[{i}]: duplicate parent name",
    "validate.children_array": "families[{i}]: children must be an array",
    "validate.unknown_names": "Names appear in families but not in males/females: {names}",
    "lang.switch.title": "Переключить на русский",
    "lang.switch.label": "RU",
  },
};

let currentLang = DEFAULT_LANG;
const listeners = new Set();

function detectBrowserLang() {
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
  for (const raw of langs) {
    if (!raw) continue;
    const short = raw.slice(0, 2).toLowerCase();
    if (SUPPORTED_LANGS.includes(short)) return short;
  }
  return DEFAULT_LANG;
}

function loadStoredLang() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return SUPPORTED_LANGS.includes(stored) ? stored : null;
  } catch {
    return null;
  }
}

function persistLang(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // localStorage unavailable (private mode / quota) — language just
    // won't survive a reload, no need to block anything else on it.
  }
}

/** Translate `key`, interpolating `{placeholders}` from `params`. */
export function t(key, params = {}) {
  const dict = DICTS[currentLang] || DICTS[DEFAULT_LANG];
  let str = dict[key] ?? DICTS[DEFAULT_LANG][key] ?? key;
  for (const [k, v] of Object.entries(params)) {
    str = str.replaceAll(`{${k}}`, v);
  }
  return str;
}

export function getLang() {
  return currentLang;
}

/** Applies translations to every element carrying data-i18n-* attributes. */
function translateDom() {
  document.documentElement.lang = currentLang;

  document.querySelectorAll("[data-i18n]").forEach((elm) => {
    elm.textContent = t(elm.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((elm) => {
    elm.placeholder = t(elm.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("[data-i18n-title]").forEach((elm) => {
    elm.title = t(elm.dataset.i18nTitle);
  });
  document.querySelectorAll("[data-i18n-aria-label]").forEach((elm) => {
    elm.setAttribute("aria-label", t(elm.dataset.i18nAriaLabel));
  });

  const switchBtn = document.getElementById("lang-switch-btn");
  if (switchBtn) {
    const nextLang = currentLang === "ru" ? "en" : "ru";
    switchBtn.textContent = t("lang.switch.label");
    switchBtn.title = t("lang.switch.title");
    switchBtn.setAttribute("aria-label", t("lang.switch.title"));
    switchBtn.dataset.nextLang = nextLang;
  }

  for (const fn of listeners) fn(currentLang);
}

/** Re-run whenever the app needs to redraw dynamic (non data-i18n) UI after
 * a language change — e.g. lists rebuilt in JS with hardcoded-at-render-time
 * strings (families list, saved-trees select, etc). */
export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang) || lang === currentLang) return;
  currentLang = lang;
  persistLang(lang);
  translateDom();
}

function wireLangSwitch() {
  const btn = document.getElementById("lang-switch-btn");
  if (!btn) return;
  btn.addEventListener("click", () => setLang(btn.dataset.nextLang));
}

/** Resolves the initial language (stored choice > browser > default),
 * translates the static DOM, and wires the switcher button. Call once on
 * startup, before other modules render dynamic lists that call t(). */
export function initI18n() {
  currentLang = loadStoredLang() || detectBrowserLang();
  wireLangSwitch();
  translateDom();
}
