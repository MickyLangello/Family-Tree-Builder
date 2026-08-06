import { state, validate } from "./model.js";
import { renderSvg, renderPdfBlob } from "./api.js";

const MIN_SCALE = 0.2;
const MAX_SCALE = 4;

let scale = 1;
let translateX = 0;
let translateY = 0;
let hasRendered = false;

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

function zoomBy(factor) {
  scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));
  applyTransform();
}

const GENERATE_ICON =
  '<svg class="btn__icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">' +
  '<path d="M11 2 4 11h5l-1 7 7-9h-5l1-7Z" fill="currentColor"/></svg>';

function setBusy(isBusy) {
  const btn = document.getElementById("generate-btn");
  btn.disabled = isBusy;
  btn.innerHTML = isBusy ? "Строим..." : `${GENERATE_ICON} Сгенерировать`;
}

function setEmptyStateVisible(visible) {
  const empty = document.getElementById("canvas-empty");
  if (empty) empty.style.display = visible ? "" : "none";
}

async function generate() {
  const problems = validate(state.data);
  if (problems.length) {
    showError(problems.join("\n"));
    return;
  }

  showError(null);
  setBusy(true);
  try {
    const svgMarkup = await renderSvg(state.data);
    const surface = document.getElementById("canvas-surface");
    surface.innerHTML = svgMarkup;
    setEmptyStateVisible(false);
    resetView();
    hasRendered = true;
    document.getElementById("download-pdf-btn").disabled = false;
  } catch (err) {
    showError(err.message);
  } finally {
    setBusy(false);
  }
}

async function downloadPdf() {
  if (!hasRendered) return;
  const btn = document.getElementById("download-pdf-btn");
  btn.disabled = true;
  const originalLabel = btn.textContent;
  btn.textContent = "Готовим PDF…";
  try {
    const blob = await renderPdfBlob(state.data);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "family-tree.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    showError(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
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
  document.getElementById("zoom-reset-btn").addEventListener("click", resetView);
}

export function initCanvas() {
  document.getElementById("generate-btn").addEventListener("click", generate);
  document.getElementById("download-pdf-btn").addEventListener("click", downloadPdf);
  wirePanAndZoom();
}
