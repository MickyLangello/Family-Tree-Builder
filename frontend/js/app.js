import { state, subscribe, setData, validate, clearAll } from "./model.js?v=4";
import { formatTreeJson } from "./format.js?v=4";
import { initJsonEditor, refreshJsonEditorLayout } from "./editor-json.js?v=4";
import { initConstructor } from "./editor-constructor.js?v=4";
import { initCanvas, getRenderedSvg, getLastSeed } from "./canvas.js?v=4";
import { fetchSample, renderPdfBlob } from "./api.js?v=4";
import { loadDraft, saveDraft, listSavedTrees, saveTreeAs, deleteSavedTree } from "./storage.js?v=4";
import { t, initI18n, getLang, onLangChange } from "./i18n.js?v=1";

/**
 * The two bundled sample trees. They're never written to localStorage —
 * `refreshSavedTreesSelect()` appends them as virtual options pinned to the
 * bottom of "Мои деревья" every time it rebuilds the list, and they're
 * fetched from the backend on demand when picked. `value` is prefixed so it
 * can never collide with a real saved-tree name. Labels are resolved live
 * via t() (not stored) so they follow the current language.
 */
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

/**
 * Rasterizes SVG markup to a PNG blob entirely client-side (via <canvas>),
 * so PNG export always matches exactly what's on screen — no extra render
 * round-trip, and no risk of it landing on a different random layout than
 * the SVG/PDF exports. `scaleFactor` renders at higher-than-native
 * resolution so the PNG stays crisp when the tree is large.
 */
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
      ctx.fillStyle = "#FDFEFE"; // matches the graph's own bgcolor (graph_builder.py)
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

/** Runs `action` with the button showing a busy label, restoring it after
 * (used by the PNG/PDF export buttons, which take a moment). */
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

/** Rebuilds "Мои деревья": saved trees (A–Z) first, then the two bundled
 * samples pinned at the bottom, always in the same order and never sorted
 * in among the user's own trees. */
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

/** Bundled samples can't be deleted, so grey out "Удалить" while one is selected. */
function updateDeleteButtonState() {
  const value = document.getElementById("saved-trees").value;
  document.getElementById("delete-tree-btn").disabled = !value || Boolean(sampleByValue(value));
}

/**
 * Loads whichever tree/sample is currently selected in "Мои деревья".
 * Selecting an entry loads it immediately — there's no separate "Загрузить"
 * button to click, consistent with the rest of the app auto-(re)generating
 * the canvas the moment the data changes (see canvas.js).
 */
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
    if (!value || sampleByValue(value)) return; // button is disabled for samples anyway
    if (confirm(t("storage.delete_confirm", { name: value }))) {
      deleteSavedTree(value);
      refreshSavedTreesSelect();
    }
  });

  /**
   * Single "Скачать" button reads the chosen format from the adjacent
   * <select> — same select+button pattern as "Мои деревья" — instead of
   * one button per format.
   */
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
      // Reuses the seed of the currently-displayed layout so the PDF
      // matches what's on screen instead of the backend rolling a fresh
      // random one.
      withBusyButton(button, t("export.preparing_pdf"), async () => {
        downloadBlob(await renderPdfBlob(state.data, getLastSeed()), "family-tree.pdf");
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
  initI18n(); // resolve/apply language before anything renders labels
  wireTabs();
  initJsonEditor();
  initConstructor();
  initCanvas();
  wireStoragePanel();
  wireClearAll();

  // "Мои деревья" mixes static (data-i18n) and dynamic (sample labels,
  // "Выберите дерево" placeholder rebuilt in JS) text, so it needs an
  // explicit refresh on language switch on top of the generic DOM pass.
  onLangChange(() => refreshSavedTreesSelect());

  subscribe((data) => saveDraft(data));

  await bootstrapInitialData();
}

main();