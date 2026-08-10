/**
 * Экспорт текущего SVG-дерева в PDF прямо в браузере, без бэкенда.
 * Библиотеки jsPDF и svg2pdf.js подключены в index.html как UMD-скрипты
 * (window.jspdf.jsPDF, doc.svg(...) — плагин svg2pdf патчит прототип jsPDF).
 * Заменяет прежний POST /api/render/pdf.
 */

/** Превращает markup SVG в отсоединённый от документа <svg>-элемент с известными размерами. */
function svgMarkupToElement(svgMarkup) {
  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "-99999px";
  wrapper.style.top = "0";
  wrapper.innerHTML = svgMarkup;
  document.body.appendChild(wrapper);
  const svg = wrapper.querySelector("svg");
  return { svg, cleanup: () => wrapper.remove() };
}

function svgPixelSize(svg) {
  const viewBox = svg.viewBox?.baseVal;
  if (viewBox && viewBox.width && viewBox.height) {
    return { width: viewBox.width, height: viewBox.height };
  }
  const rect = svg.getBoundingClientRect();
  return { width: rect.width || 800, height: rect.height || 600 };
}

/** Рендерит markup SVG дерева в Blob PDF. */
export async function renderPdfBlob(svgMarkup) {
  if (!window.jspdf?.jsPDF) {
    throw new Error("Библиотека jsPDF не загрузилась (проверьте подключение к CDN)");
  }
  const { jsPDF } = window.jspdf;
  const { svg, cleanup } = svgMarkupToElement(svgMarkup);
  try {
    const { width, height } = svgPixelSize(svg);
    const doc = new jsPDF(width > height ? "l" : "p", "pt", [width, height]);
    await doc.svg(svg, { x: 0, y: 0, width, height });
    return doc.output("blob");
  } finally {
    cleanup();
  }
}
