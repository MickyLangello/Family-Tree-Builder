import { state, subscribe, setData, validate, clearAll } from "./model.js";
import { formatTreeJson } from "./format.js";
import { initJsonEditor, refreshJsonEditorLayout } from "./editor-json.js";
import { initConstructor } from "./editor-constructor.js";
import { initCanvas } from "./canvas.js";
import { fetchSample } from "./api.js";
import { loadDraft, saveDraft, listSavedTrees, saveTreeAs, deleteSavedTree } from "./storage.js";

/**
 * The two bundled sample trees. They're never written to localStorage —
 * `refreshSavedTreesSelect()` appends them as virtual options pinned to the
 * bottom of "Мои деревья" every time it rebuilds the list, and they're
 * fetched from the backend on demand when picked. `value` is prefixed so it
 * can never collide with a real saved-tree name.
 */
const SAMPLE_TREES = [
  { variant: "jp", value: "__sample:jp", label: "Пример: японцы" },
  { variant: "en", value: "__sample:en", label: "Пример: англичане" },
];

function sampleByValue(value) {
  return SAMPLE_TREES.find((s) => s.value === value) || null;
}

function wireTabs() {
  const tabs = document.querySelectorAll(".tab");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => {
        t.classList.toggle("is-active", t === tab);
        t.setAttribute("aria-selected", String(t === tab));
      });
      document.querySelectorAll(".mode-panel").forEach((panel) => {
        panel.classList.toggle("is-active", panel.id === `mode-${tab.dataset.mode}`);
      });
      if (tab.dataset.mode === "json") refreshJsonEditorLayout();
    });
  });
}

/** Rebuilds "Мои деревья": saved trees (A–Z) first, then the two bundled
 * samples pinned at the bottom, always in the same order and never sorted
 * in among the user's own trees. */
function refreshSavedTreesSelect() {
  const select = document.getElementById("saved-trees");
  const current = select.value;
  const trees = listSavedTrees();
  select.innerHTML = '<option value="">Выберите дерево</option>';
  Object.keys(trees)
    .sort((a, b) => a.localeCompare(b, "ru"))
    .forEach((name) => select.appendChild(new Option(name, name)));
  SAMPLE_TREES.forEach(({ value, label }) => select.appendChild(new Option(label, value)));
  if ([...select.options].some((o) => o.value === current)) select.value = current;
  updateDeleteButtonState();
}

/** Bundled samples can't be deleted, so grey out "Удалить" while one is selected. */
function updateDeleteButtonState() {
  const value = document.getElementById("saved-trees").value;
  document.getElementById("delete-tree-btn").disabled = !value || Boolean(sampleByValue(value));
}

function wireStoragePanel() {
  refreshSavedTreesSelect();

  document.getElementById("saved-trees").addEventListener("change", updateDeleteButtonState);

  document.getElementById("save-tree-btn").addEventListener("click", () => {
    const input = document.getElementById("save-name");
    const name = input.value.trim();
    if (!name) {
      alert("Введите название для сохранения.");
      return;
    }
    if (SAMPLE_TREES.some((s) => s.label === name)) {
      alert("Это название зарезервировано под встроенный пример, выберите другое.");
      return;
    }
    saveTreeAs(name, state.data);
    input.value = "";
    refreshSavedTreesSelect();
    document.getElementById("saved-trees").value = name;
  });

  document.getElementById("load-tree-btn").addEventListener("click", async () => {
    const value = document.getElementById("saved-trees").value;
    if (!value) return;
    const sample = sampleByValue(value);
    if (sample) {
      try {
        setData(await fetchSample(sample.variant));
      } catch (err) {
        alert(`Не удалось загрузить пример: ${err.message}`);
      }
      return;
    }
    const trees = listSavedTrees();
    if (trees[value]) setData(trees[value]);
  });

  document.getElementById("delete-tree-btn").addEventListener("click", () => {
    const value = document.getElementById("saved-trees").value;
    if (!value || sampleByValue(value)) return; // button is disabled for samples anyway
    if (confirm(`Удалить сохранённое дерево «${value}»?`)) {
      deleteSavedTree(value);
      refreshSavedTreesSelect();
    }
  });

  document.getElementById("export-json-btn").addEventListener("click", () => {
    const blob = new Blob([formatTreeJson(state.data)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "family-tree-data.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });

  document.getElementById("import-json-input").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const problems = validate(parsed);
      if (problems.length) {
        alert(`Файл содержит ошибки:\n${problems.join("\n")}`);
        return;
      }
      setData(parsed);
    } catch (err) {
      alert(`Не удалось прочитать файл: ${err.message}`);
    }
  });
}

function wireClearAll() {
  document.getElementById("clear-all-btn").addEventListener("click", () => {
    if (
      confirm(
        "Очистить всё текущее дерево (людей и семьи)? Сохранённые деревья в «Мои деревья» это не затронет.",
      )
    ) {
      clearAll();
    }
  });
}

/**
 * On a brand-new visit (no draft yet) loads the "jp" sample so people never
 * land on an empty canvas. Once there's a draft (this visit or a later one),
 * that draft always wins — the samples stay reachable from "Мои деревья"
 * but no longer overwrite the person's own in-progress tree.
 */
async function bootstrapInitialData() {
  const draft = loadDraft();
  if (draft && validate(draft).length === 0) {
    setData(draft);
    return;
  }
  try {
    setData(await fetchSample("jp"));
  } catch {
    // Backend not reachable yet: start from an empty tree rather than blocking the UI.
  }
}

async function main() {
  wireTabs();
  initJsonEditor();
  initConstructor();
  initCanvas();
  wireStoragePanel();
  wireClearAll();

  subscribe((data) => saveDraft(data));

  await bootstrapInitialData();
}

main();