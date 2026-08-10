import { state, subscribe, setData, validate, clearAll } from "./model.js?v=4";
import { formatTreeJson } from "./format.js?v=4";
import { initJsonEditor, refreshJsonEditorLayout } from "./editor-json.js?v=4";
import { initConstructor } from "./editor-constructor.js?v=4";
import { initCanvas, getRenderedSvg } from "./canvas.js?v=4";
import { fetchSample } from "./sample.js?v=1";
import { renderPdfBlob } from "./export-pdf.js?v=1";
import { loadDraft, saveDraft, listSavedTrees, saveTreeAs, deleteSavedTree } from "./storage.js?v=4";
import { t, initI18n, getLang, onLangChange } from "./i18n.js?v=1";

const SAMPLE_TREES = [
  { variant: "jp", value: "__sample:jp", get label() { return t("sample.jp"); } },
  { variant: "en", value: "__sample:en", get label() { return t("sample.en"); } },
];

function sampleByValue(value) {
  return SAMPLE_TREES.find((s) => s.value === value) || null;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Растеризует SVG в PNG на клиенте через <canvas>, без повторного запроса к бэкенду. */
function svgTextToPngBlob(svgText, scaleFactor = 2) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      const canvasEl = document.createElement("canvas");
      canvasEl.width = Math.max(1, Math.round(width * scaleFactor));
      canvasEl.height = Math.max(1, Math.round(height * scaleFactor));
      const ctx = canvasEl.getContext("2d");
      ctx.fillStyle = "#FDFEFE";
      ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
      ctx.drawImage(image, 0, 0, canvasEl.width, canvasEl.height);
      canvasEl.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error(t("export.png_failed")));
      }, "image/png");
    };
    image.onerror = () => reject(new Error(t("export.svg_to_png_failed")));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  });
}

/** Выполняет action, временно подменяя текст кнопки на busyLabel. */
async function withBusyButton(button, busyLabel, action) {
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = busyLabel;
  try {
    await action();
  } catch (err) {
    alert(err.message);
  } finally {
    button.disabled = false;
    button.textContent = originalLabel;
  }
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

/** Пересобирает список "Мои деревья": сохранённые (A-Я) + примеры внизу. */
function refreshSavedTreesSelect() {
  const select = document.getElementById("saved-trees");
  const current = select.value;
  const trees = listSavedTrees();
  select.innerHTML = `<option value="">${t("storage.select_default")}</option>`;
  Object.keys(trees)
    .sort((a, b) => a.localeCompare(b, getLang()))
    .forEach((name) => select.appendChild(new Option(name, name)));
  SAMPLE_TREES.forEach(({ value, label }) => select.appendChild(new Option(label, value)));
  if ([...select.options].some((o) => o.value === current)) select.value = current;
  updateDeleteButtonState();
}

/** Встроенные примеры нельзя удалить — блокирует кнопку, пока выбран один из них. */
function updateDeleteButtonState() {
  const value = document.getElementById("saved-trees").value;
  document.getElementById("delete-tree-btn").disabled = !value || Boolean(sampleByValue(value));
}

/** Загружает выбранное в "Мои деревья" дерево/пример сразу при выборе. */
async function loadSelectedTree() {
  const value = document.getElementById("saved-trees").value;
  if (!value) return;
  const sample = sampleByValue(value);
  if (sample) {
    try {
      setData(await fetchSample(sample.variant));
    } catch (err) {
      alert(t("sample.load_failed", { message: err.message }));
    }
    return;
  }
  const trees = listSavedTrees();
  if (trees[value]) setData(trees[value]);
}

function wireStoragePanel() {
  refreshSavedTreesSelect();

  document.getElementById("saved-trees").addEventListener("change", () => {
    updateDeleteButtonState();
    loadSelectedTree();
  });

  document.getElementById("save-tree-btn").addEventListener("click", () => {
    const input = document.getElementById("save-name");
    const name = input.value.trim();
    if (!name) {
      alert(t("storage.save_name.empty"));
      return;
    }
    if (SAMPLE_TREES.some((s) => s.label === name)) {
      alert(t("storage.name_reserved"));
      return;
    }
    saveTreeAs(name, state.data);
    input.value = "";
    refreshSavedTreesSelect();
    document.getElementById("saved-trees").value = name;
  });

  document.getElementById("delete-tree-btn").addEventListener("click", () => {
    const value = document.getElementById("saved-trees").value;
    if (!value || sampleByValue(value)) return;
    if (confirm(t("storage.delete_confirm", { name: value }))) {
      deleteSavedTree(value);
      refreshSavedTreesSelect();
    }
  });

  document.getElementById("export-btn").addEventListener("click", (event) => {
    const format = document.getElementById("export-format").value;
    const button = event.currentTarget;

    if (format === "json") {
      const blob = new Blob([formatTreeJson(state.data)], { type: "application/json" });
      downloadBlob(blob, "family-tree-data.json");
      return;
    }

    const svg = getRenderedSvg();
    if (!svg) {
      alert(t("export.wait_render"));
      return;
    }

    if (format === "svg") {
      downloadBlob(new Blob([svg], { type: "image/svg+xml" }), "family-tree.svg");
      return;
    }
    if (format === "png") {
      withBusyButton(button, t("export.preparing_png"), async () => {
        downloadBlob(await svgTextToPngBlob(svg), "family-tree.png");
      });
      return;
    }
    if (format === "pdf") {
      withBusyButton(button, t("export.preparing_pdf"), async () => {
        downloadBlob(await renderPdfBlob(svg), "family-tree.pdf");
      });
    }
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
        alert(t("import.file_errors", { problems: problems.join("\n") }));
        return;
      }
      setData(parsed);
    } catch (err) {
      alert(t("import.read_failed", { message: err.message }));
    }
  });
}

function wireClearAll() {
  document.getElementById("clear-all-btn").addEventListener("click", () => {
    if (confirm(t("clear_all.confirm"))) {
      clearAll();
    }
  });
}

/** При первом визите (нет черновика) загружает пример "jp", иначе — черновик. */
async function bootstrapInitialData() {
  const draft = loadDraft();
  if (draft && validate(draft).length === 0) {
    setData(draft);
    return;
  }
  try {
    setData(await fetchSample("jp"));
  } catch {
  }
}

async function main() {
  initI18n();
  wireTabs();
  initJsonEditor();
  initConstructor();
  initCanvas();
  wireStoragePanel();
  wireClearAll();

  onLangChange(() => refreshSavedTreesSelect());

  subscribe((data) => saveDraft(data));

  await bootstrapInitialData();
}

main();