/**
 * Построение графа семейного древа в формате DOT (Graphviz).
 * Прямой JS-порт бывшего backend/app/graph_builder.py — логика не менялась,
 * только Python graphviz.Digraph заменён на ручную сборку текста DOT,
 * который затем рендерится в браузере через @hpcc-js/wasm (движок neato).
 */

const GEN_COLORS = {
  1: "#C1E1C1",
  2: "#FFF9C4",
  3: "#FFE0B2",
  4: "#F8BBD0",
  5: "#BBDEFB",
  6: "#E1BEE7",
};
const DEFAULT_GEN_COLOR = "#FFFFFF";
const MALE_BORDER = "#1F77B4";
const FEMALE_BORDER = "#D62728";
const UNKNOWN_BORDER = "#7F8C8D";

const INDEX_SUFFIX_RE = /-\d+$/;

/** Небольшой детерминированный PRNG (mulberry32) — чтобы из числового seed
 * получить воспроизводимую, но при каждом вызове разную последовательность. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Перемешивает копию массива по Фишеру-Йейтсу с помощью seed-based RNG. */
function seededShuffle(array, seed) {
  const result = array.slice();
  const rand = mulberry32(seed);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Убирает суффикс "-N" у омонимов (например "Alex-1" -> "Alex"). */
export function getDisplayName(name) {
  return name.replace(INDEX_SUFFIX_RE, "");
}

/**
 * BFS по графу относительных смещений: все связанные ветви выравниваются
 * по одной оси поколений, затем сдвигаются так, чтобы старший предок был
 * поколением 1.
 */
function computeGenerations(allPeople, families) {
  const adjacency = new Map();
  for (const person of allPeople) adjacency.set(person, new Map());

  for (const [parents, children] of families) {
    if (parents.length === 2) {
      const [p1, p2] = parents;
      adjacency.get(p1).set(p2, 0);
      adjacency.get(p2).set(p1, 0);
    }
    for (const parent of parents) {
      for (const child of children) {
        adjacency.get(parent).set(child, 1);
        adjacency.get(child).set(parent, -1);
      }
    }
  }

  const generation = new Map();
  for (const start of allPeople) {
    if (generation.has(start)) continue;
    generation.set(start, 0);
    const queue = [start];
    while (queue.length) {
      const current = queue.shift();
      for (const [neighbor, diff] of adjacency.get(current)) {
        if (!generation.has(neighbor)) {
          generation.set(neighbor, generation.get(current) + diff);
          queue.push(neighbor);
        }
      }
    }
  }

  if (generation.size) {
    const offset = 1 - Math.min(...generation.values());
    for (const person of generation.keys()) {
      generation.set(person, generation.get(person) + offset);
    }
  }

  return generation;
}

/** Экранирует и оборачивает значение в кавычки для DOT (id/строковый атрибут). */
function quoteDot(value) {
  return `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** Форматирует список атрибутов в "[key=value, ...]". HTML-подобные значения
 * (начинаются с "<") передаются как есть, без кавычек — так того требует DOT. */
function attrList(attrs) {
  const parts = Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}=${typeof v === "string" && v.startsWith("<") ? v : quoteDot(v)}`);
  return parts.length ? `[${parts.join(", ")}]` : "";
}

/**
 * Строит граф и возвращает { dot, genMap }.
 * @param {{families: [string[], string[]][], males: string[], females: string[]}} data
 * @param {number|null} seed - случайное зерно для раскладки neato (иначе рендер детерминирован)
 */
export function buildGraph(data, seed = null) {
  const families = data.families;
  const males = new Set(data.males);
  const females = new Set(data.females);
  const allPeople = new Set([...males, ...females]);
  for (const [parents, children] of families) {
    for (const p of parents) allPeople.add(p);
    for (const c of children) allPeople.add(c);
  }

  const genMap = computeGenerations(allPeople, families);

  // Порядок узлов/рёбер в исходнике DOT влияет на итоговую раскладку —
  // в т.ч. у движка dot, который не поддерживает graph-атрибут "start".
  // Перемешиваем его по seed, чтобы "Перегенерировать" давало новый
  // результат даже на детерминированных движках, а не только при смене
  // самого движка.
  const peopleOrder = seed !== null ? seededShuffle([...allPeople], seed) : [...allPeople];
  const familiesOrder =
    seed !== null
      ? seededShuffle(
          families.map((entry, i) => [entry, i]),
          seed + 1,
        )
      : families.map((entry, i) => [entry, i]);

  const lines = [];
  lines.push("digraph FamilyTree {");
  lines.push(
    `  graph ${attrList({
      bgcolor: "#FDFEFE",
      overlap: "false",
      splines: "true",
      sep: "+45",
      pad: "1.0",
      fontname: "Arial",
      ...(seed !== null ? { start: `random${seed}` } : {}),
    })};`,
  );

  for (const name of peopleOrder) {
    const gen = genMap.has(name) ? genMap.get(name) : 1;
    const fillColor = GEN_COLORS[gen] ?? DEFAULT_GEN_COLOR;
    let borderColor;
    if (males.has(name)) borderColor = MALE_BORDER;
    else if (females.has(name)) borderColor = FEMALE_BORDER;
    else borderColor = UNKNOWN_BORDER;

    lines.push(
      `  ${quoteDot(name)} ${attrList({
        label: getDisplayName(name),
        shape: "box",
        style: "filled,rounded,bold",
        fillcolor: fillColor,
        color: borderColor,
        fontname: "Arial",
        fontsize: "11",
        margin: "0.2,0.1",
      })};`,
    );
  }

  familiesOrder.forEach(([[parents, children], i]) => {
    if (parents.length === 2) {
      const unionId = `u_${i}`;
      lines.push(`  ${quoteDot(unionId)} ${attrList({ label: "", shape: "point", width: "0.04", color: "#27AE60" })};`);
      for (const parent of parents) {
        lines.push(
          `  ${quoteDot(parent)} -> ${quoteDot(unionId)} ${attrList({ dir: "none", color: "#27AE60", penwidth: "2", len: "0.8" })};`,
        );
      }
      for (const child of children) {
        lines.push(
          `  ${quoteDot(unionId)} -> ${quoteDot(child)} ${attrList({ color: "#7F8C8D", penwidth: "1.2", arrowsize: "0.7", len: "1.2" })};`,
        );
      }
    } else {
      const [parent] = parents;
      for (const child of children) {
        lines.push(
          `  ${quoteDot(parent)} -> ${quoteDot(child)} ${attrList({ color: "#7F8C8D", penwidth: "1.2", arrowsize: "0.7", len: "1.3" })};`,
        );
      }
    }
  });

  if (genMap.size) {
    const maxGen = Math.max(...genMap.values());
    let rows = "";
    for (let n = 1; n <= maxGen; n++) {
      const color = GEN_COLORS[n] ?? DEFAULT_GEN_COLOR;
      rows += `<TR><TD BGCOLOR="${color}" WIDTH="20"></TD><TD BORDER="0">Поколение ${n}</TD></TR>`;
    }
    const legendHtml =
      `<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="4">` +
      `<TR><TD COLSPAN="2" BORDER="0"><B>Поколения</B></TD></TR>${rows}</TABLE>>`;
    lines.push(`  legend ${attrList({ label: legendHtml, shape: "none", pos: "-3,-3!" })};`);
  }

  lines.push("}");
  return { dot: lines.join("\n"), genMap };
}
