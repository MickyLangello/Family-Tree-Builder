import { state, subscribe, setData, validate } from "./model.js";
import { formatTreeJson } from "./format.js";
import { initJsonEditor, refreshJsonEditorLayout } from "./editor-json.js";
import { initConstructor } from "./editor-constructor.js";
import { initCanvas } from "./canvas.js";
import { fetchSample } from "./api.js";
import { loadDraft, saveDraft, listSavedTrees, saveTreeAs, deleteSavedTree } from "./storage.js";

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

function refreshSavedTreesSelect() {
  const select = document.getElementById("saved-trees");
  const current = select.value;
  const trees = listSavedTrees();
  select.innerHTML = '<option value="">Выберите сохранённое</option>';
  Object.keys(trees)
    .sort((a, b) => a.localeCompare(b, "ru"))
    .forEach((name) => select.appendChild(new Option(name, name)));
  if (trees[current]) select.value = current;
}

function wireStoragePanel() {
  refreshSavedTreesSelect();

  document.getElementById("load-sample-btn").addEventListener("click", async () => {
    try {
      const sample = await fetchSample();
      setData(sample);
    } catch (err) {
      alert(`Не удалось загрузить пример: ${err.message}`);
    }
  });

  document.getElementById("save-tree-btn").addEventListener("click", () => {
    const input = document.getElementById("save-name");
    const name = input.value.trim();
    if (!name) {
      alert("Введите название для сохранения.");
      return;
    }
    saveTreeAs(name, state.data);
    input.value = "";
    refreshSavedTreesSelect();
    document.getElementById("saved-trees").value = name;
  });

  document.getElementById("load-tree-btn").addEventListener("click", () => {
    const name = document.getElementById("saved-trees").value;
    if (!name) return;
    const trees = listSavedTrees();
    if (trees[name]) setData(trees[name]);
  });

  document.getElementById("delete-tree-btn").addEventListener("click", () => {
    const name = document.getElementById("saved-trees").value;
    if (!name) return;
    if (confirm(`Удалить сохранённое дерево «${name}»?`)) {
      deleteSavedTree(name);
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

async function bootstrapInitialData() {
  const draft = loadDraft();
  if (draft && validate(draft).length === 0) {
    setData(draft);
    return;
  }
  try {
    setData(await fetchSample());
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

  subscribe((data) => saveDraft(data));

  await bootstrapInitialData();
}

main();
