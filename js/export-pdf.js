// Экспорт SVG-дерева в PDF в браузере: jsPDF + svg2pdf.js (UMD-скрипты,
// подключены в index.html; svg2pdf патчит doc.svg(...) в прототип jsPDF).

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
