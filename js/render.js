/**
 * Рендер дерева в SVG прямо в браузере — WASM-сборка настоящего Graphviz
 * (движок neato, тот же, что использовался на бывшем Python-бэкенде).
 * Заменяет прежний POST /api/render/svg.
 */
import { buildGraph } from "./graph-builder.js?v=1";

const GRAPHVIZ_CDN_URL = "https://cdn.jsdelivr.net/npm/@hpcc-js/wasm@2/dist/index.js";

let graphvizInstancePromise = null;

function loadGraphviz() {
  if (!graphvizInstancePromise) {
    graphvizInstancePromise = import(/* @vite-ignore */ GRAPHVIZ_CDN_URL).then(({ Graphviz }) => Graphviz.load());
  }
  return graphvizInstancePromise;
}

/** Строит DOT из данных дерева и рендерит его в SVG-разметку (строка).
 * engine — любой layout-движок Graphviz: dot (по умолчанию), neato, fdp,
 * sfdp, circo, twopi. */
export async function renderSvg(data, seed, engine = "dot") {
  const graphviz = await loadGraphviz();
  const { dot } = buildGraph(data, seed);
  return graphviz.layout(dot, "svg", engine);
}