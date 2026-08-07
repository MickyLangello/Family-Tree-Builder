import { state, subscribe, validate } from "./model.js?v=4";
import { renderSvg } from "./api.js?v=4";
import { t, onLangChange } from "./i18n.js?v=1";

const MIN_SCALE = 0.2;
const MAX_SCALE = 4;

// Debounce so a burst of edits (e.g. a rename that touches several fields,
// or the JSON editor settling after a paste) triggers one render, not one
// per intermediate change.
const AUTO_GENERATE_DEBOUNCE_MS = 350;

// Leaves a little breathing room around the tree when fitting it to the
// viewport, so nodes at the edge aren't flush against the panel border.
const FIT_PADDING = 0.92;

// Zoom level used when focusing on a clicked person/family (never zooms
// *out* to reach it — only in, if the current view is more zoomed out
// than this).
const FOCUS_SCALE = 1.6;

let scale = 1;
let translateX = 0;
let translateY = 0;
let hasRendered = false;
let autoGenerateTimer = null;

// The most recently rendered SVG markup + the seed that produced it.
// Exported for the unified export panel (app.js): SVG/PNG are derived
// client-side from this exact markup so the download always matches what's
// on screen, and PDF export reuses `lastSeed` so the backend recreates the
// identical layout instead of rolling a new random one.
let lastSvgMarkup = null;
let lastSeed = null;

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

/**
 * Scales + centers so the whole rendered tree fits inside the visible
 * viewport, instead of always snapping back to a fixed 100% zoom (which,
 * for a tree bigger than the panel, looked like it jumped to a random
 * zoomed-in crop). Falls back to resetView() if there's nothing rendered
 * yet or its size can't be read.
 */
function fitToView() {
  const svg = document.querySelector("#canvas-surface > svg");
  const viewport = document.getElementById("canvas-viewport");

  if (!svg || !viewport.clientWidth || !viewport.clientHeight) {
    resetView();
    return;
  }

  // getBoundingClientRect() reflects the SVG at the *current* `scale`;
  // divide it out to get the natural (unscaled) on-screen size in real
  // CSS px. Reading the raw `viewBox` width/height instead (as before)
  // mixed units: graphviz's <svg width height> are in points, not px, so
  // treating that number as px undercounted the actual rendered size by
  // ~33% and let the tree spill past the top/bottom edge of the viewport.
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

/**
 * Finds the graphviz node group for `nodeId` — a person's name, or the
 * union-point id (`u_<family index>`) graph_builder.py gives a two-parent
 * family's connecting dot. graphviz always emits a <title> with the node's
 * internal id, even when its visible `label` is empty, so this works for
 * union points too.
 */
function findNodeGroup(nodeId) {
  const svg = document.querySelector("#canvas-surface > svg");
  if (!svg) return null;
  for (const title of svg.querySelectorAll("g.node > title")) {
    if (title.textContent === nodeId) return title.closest("g");
  }
  return null;
}

/**
 * Pans + zooms so `el` ends up centered in the viewport. Measures real
 * on-screen positions before/after rather than computing through the
 * transform's matrix math, so it stays correct regardless of current
 * pan/zoom. Two passes: first commit the target scale (so the layout is
 * settled), then measure and translate to it — translateX/Y already map
 * 1:1 to screen pixels once scale is applied (see wirePanAndZoom() below).
 */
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

/** Focuses the canvas on a person by name (called when their chip is
 * clicked in the constructor list). No-op if the tree hasn't rendered yet
 * or that name isn't drawn (e.g. still mid-debounce after adding them). */
export function focusOnName(name) {
  focusOnElement(findNodeGroup(name));
}

/** Focuses the canvas on a family (called when its row is clicked in the
 * constructor list). Two-parent families connect through an invisible
 * union point (`u_<index>`); single-parent families have no such node, so
 * fall back to focusing the parent directly. */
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

/** `neato`'s layout is deterministic for a given input, so without a fresh
 * seed per request every render of the same tree would look identical. */
function randomSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}

function isTreeEmpty(data) {
  return data.males.length === 0 && data.females.length === 0;
}

async function generate() {
  const problems = validate(state.data);
  if (problems.length) {
    showError(problems.join("\n"));
    return;
  }

  if (isTreeEmpty(state.data)) {
    // Nothing to draw yet — skip the round-trip and just show the empty
    // state instead of rendering (and exporting) a blank canvas.
    showError(null);
    document.getElementById("canvas-surface").innerHTML = "";
    setEmptyStateVisible(true);
    hasRendered = false;
    lastSvgMarkup = null;
    lastSeed = null;
    return;
  }

  showError(null);
  setBusy(true);
  try {
    const seed = randomSeed();
    const svgMarkup = await renderSvg(state.data, seed);
    const surface = document.getElementById("canvas-surface");
    surface.innerHTML = svgMarkup;
    setEmptyStateVisible(false);
    fitToView();
    hasRendered = true;
    lastSvgMarkup = svgMarkup;
    lastSeed = seed;
  } catch (err) {
    showError(err.message);
  } finally {
    setBusy(false);
  }
}

/** Re-renders automatically after any edit to the tree (adding/removing a
 * person or family, importing JSON, loading a saved tree/sample, etc.) —
 * see `subscribe()` call in initCanvas(). Debounced so a burst of related
 * changes (e.g. a homonym rename touching two names) draws once. */
function scheduleAutoGenerate() {
  clearTimeout(autoGenerateTimer);
  autoGenerateTimer = setTimeout(generate, AUTO_GENERATE_DEBOUNCE_MS);
}

/** Whether there's a currently-rendered tree to export. */
export function hasRenderedTree() {
  return hasRendered;
}

/** The exact SVG markup currently on screen — used by the export panel so
 * SVG/PNG downloads always match what's displayed, with no extra render. */
export function getRenderedSvg() {
  return lastSvgMarkup;
}

/** The seed that produced the currently-displayed layout — reused for PDF
 * export so the backend regenerates the same layout, not a new random one. */
export function getLastSeed() {
  return lastSeed;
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
    // translateX/Y are applied *after* scale() in the transform chain
    // (`translate(-50%,-50%) translate(tx,ty) scale(s)`), so a change to
    // them already maps 1:1 to screen pixels. Dividing by `scale` here used
    // to double-compensate for that, so panning matched the pointer only at
    // scale 1 and got amplified when zoomed out (small scale → large
    // division) or dampened when zoomed in.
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
    // Manual click: skip the debounce and redraw (with a new random seed)
    // right away, e.g. to nudge a crooked layout into a different one.
    clearTimeout(autoGenerateTimer);
    generate();
  });
  wirePanAndZoom();

  // Auto-(re)generate on every tree edit: uploading a JSON file, importing
  // JSON, loading a sample/saved tree, adding/removing a person or family,
  // clearing the tree, etc. all flow through model.js's setData/updateData,
  // which notifies this subscriber.
  subscribe(() => scheduleAutoGenerate());

  // The generate button's label is (re)written by setBusy() as plain text,
  // which replaces the static data-i18n span from index.html on first use —
  // so a later language switch needs an explicit refresh here.
  onLangChange(() => setBusy(document.getElementById("generate-btn").disabled));
}
