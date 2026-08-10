import { state, subscribe, validate } from "./model.js?v=4";
import { renderSvg } from "./render.js?v=1";
import { t, onLangChange } from "./i18n.js?v=1";

const MIN_SCALE = 0.2;
const MAX_SCALE = 4;

const AUTO_GENERATE_DEBOUNCE_MS = 350;

const FIT_PADDING = 0.92;

const FOCUS_SCALE = 1.6;

let scale = 1;
let translateX = 0;
let translateY = 0;
let hasRendered = false;
let autoGenerateTimer = null;

let lastSvgMarkup = null;

function showError(message) {
  const banner = document.getElementById("render-error");
  if (!message) {
    banner.hidden = true;
    banner.textContent = "";
  } else {
    banner.hidden = false;
    banner.textContent = message;
  }
}

function applyTransform() {
  const surface = document.getElementById("canvas-surface");
  surface.style.transform = `translate(-50%, -50%) translate(${translateX}px, ${translateY}px) scale(${scale})`;
}

function resetView() {
  scale = 1;
  translateX = 0;
  translateY = 0;
  applyTransform();
}

/** Масштабирует и центрирует дерево так, чтобы оно целиком влезло в видимую область. */
function fitToView() {
  const svg = document.querySelector("#canvas-surface > svg");
  const viewport = document.getElementById("canvas-viewport");

  if (!svg || !viewport.clientWidth || !viewport.clientHeight) {
    resetView();
    return;
  }

  const rect = svg.getBoundingClientRect();
  const naturalWidth = rect.width / scale;
  const naturalHeight = rect.height / scale;

  if (!naturalWidth || !naturalHeight) {
    resetView();
    return;
  }

  const fitScale = Math.min(
    viewport.clientWidth / naturalWidth,
    viewport.clientHeight / naturalHeight,
  ) * FIT_PADDING;

  scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, fitScale));
  translateX = 0;
  translateY = 0;
  applyTransform();
}

function zoomBy(factor) {
  scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));
  applyTransform();
}

/** Ищет группу узла по nodeId (имя человека или union-точка "u_<index>")
 * через <title> — graphviz всегда его проставляет, даже при пустом label. */
function findNodeGroup(nodeId) {
  const svg = document.querySelector("#canvas-surface > svg");
  if (!svg) return null;
  for (const title of svg.querySelectorAll("g.node > title")) {
    if (title.textContent === nodeId) return title.closest("g");
  }
  return null;
}

/** Центрирует и приближает el: сначала применяет целевой scale, затем
 * измеряет реальную позицию на экране и сдвигает к центру. */
function focusOnElement(el) {
  if (!el) return;
  const viewport = document.getElementById("canvas-viewport");

  scale = Math.min(MAX_SCALE, Math.max(scale, FOCUS_SCALE));
  applyTransform();

  const targetRect = el.getBoundingClientRect();
  const viewportRect = viewport.getBoundingClientRect();
  translateX += (viewportRect.left + viewportRect.width / 2) - (targetRect.left + targetRect.width / 2);
  translateY += (viewportRect.top + viewportRect.height / 2) - (targetRect.top + targetRect.height / 2);
  applyTransform();
}

/** Фокус на персоне по имени (клик по чипу в конструкторе). */
export function focusOnName(name) {
  focusOnElement(findNodeGroup(name));
}

/** Фокус на семье: для двух родителей — через union-точку, для одного —
 * напрямую на родителе. */
export function focusOnFamily(parents, index) {
  const nodeId = parents.length === 2 ? `u_${index}` : parents[0];
  focusOnElement(findNodeGroup(nodeId));
}

const GENERATE_ICON =
  '<svg class="btn__icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">' +
  '<path d="M11 2 4 11h5l-1 7 7-9h-5l1-7Z" fill="currentColor"/></svg>';

function setBusy(isBusy) {
  const btn = document.getElementById("generate-btn");
  btn.disabled = isBusy;
  btn.innerHTML = isBusy ? t("app.generating") : `${GENERATE_ICON} ${t("app.generate")}`;
}

function setEmptyStateVisible(visible) {
  const empty = document.getElementById("canvas-empty");
  if (empty) empty.style.display = visible ? "" : "none";
}

/** Раскладка детерминирована для одинаковых входных данных — нужен свежий
 * seed на каждый рендер, чтобы "Перегенерировать" давало другой результат
 * (в т.ч. у dot, который не умеет в graph-атрибут "start" и переупорядочивает
 * узлы/рёбра по seed внутри buildGraph). */
function randomSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}

function isTreeEmpty(data) {
  return data.males.length === 0 && data.females.length === 0;
}

function getSelectedEngine() {
  return document.getElementById("layout-engine-select")?.value || "dot";
}

async function generate() {
  const problems = validate(state.data);
  if (problems.length) {
    showError(problems.join("\n"));
    return;
  }

  if (isTreeEmpty(state.data)) {
    showError(null);
    document.getElementById("canvas-surface").innerHTML = "";
    setEmptyStateVisible(true);
    hasRendered = false;
    lastSvgMarkup = null;
    return;
  }

  showError(null);
  setBusy(true);
  try {
    const seed = randomSeed();
    const svgMarkup = await renderSvg(state.data, seed, getSelectedEngine());
    const surface = document.getElementById("canvas-surface");
    surface.innerHTML = svgMarkup;
    setEmptyStateVisible(false);
    fitToView();
    hasRendered = true;
    lastSvgMarkup = svgMarkup;
  } catch (err) {
    showError(err.message);
  } finally {
    setBusy(false);
  }
}

/** Планирует автоперерисовку после правки дерева, с дебаунсом. */
function scheduleAutoGenerate() {
  clearTimeout(autoGenerateTimer);
  autoGenerateTimer = setTimeout(generate, AUTO_GENERATE_DEBOUNCE_MS);
}

/** Есть ли сейчас отрисованное дерево для экспорта. */
export function hasRenderedTree() {
  return hasRendered;
}

/** Точная разметка SVG, отображаемая сейчас — для экспорта SVG/PNG без лишнего рендера. */
export function getRenderedSvg() {
  return lastSvgMarkup;
}

function wirePanAndZoom() {
  const viewport = document.getElementById("canvas-viewport");
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;

  viewport.addEventListener("pointerdown", (event) => {
    isDragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    viewport.classList.add("is-panning");
    viewport.setPointerCapture(event.pointerId);
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!isDragging) return;
    translateX += event.clientX - lastX;
    translateY += event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    applyTransform();
  });

  const stopDragging = (event) => {
    isDragging = false;
    viewport.classList.remove("is-panning");
    if (event && viewport.hasPointerCapture?.(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }
  };
  viewport.addEventListener("pointerup", stopDragging);
  viewport.addEventListener("pointerleave", stopDragging);

  viewport.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1);
    },
    { passive: false },
  );

  document.getElementById("zoom-in-btn").addEventListener("click", () => zoomBy(1.2));
  document.getElementById("zoom-out-btn").addEventListener("click", () => zoomBy(1 / 1.2));
  document.getElementById("zoom-reset-btn").addEventListener("click", fitToView);
}

export function initCanvas() {
  document.getElementById("generate-btn").addEventListener("click", () => {
    clearTimeout(autoGenerateTimer);
    generate();
  });
  document.getElementById("layout-engine-select").addEventListener("change", () => {
    clearTimeout(autoGenerateTimer);
    generate();
  });
  wirePanAndZoom();

  subscribe(() => scheduleAutoGenerate());

  onLangChange(() => setBusy(document.getElementById("generate-btn").disabled));
}