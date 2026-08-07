/**
 * Pretty-prints a TreeData object in a compact, hand-editable style instead
 * of the default `JSON.stringify(data, null, 2)` output, which puts every
 * single array element on its own line and turns a ~60-person tree into a
 * very tall wall of text.
 *
 * Layout:
 *   - families: one block per family, e.g.
 *       [
 *         ["Parent1", "Parent2"],
 *         ["Child1", "Child2"]
 *       ]
 *     parents on one line; children wrapped `itemsPerLine` per line (only
 *     wraps onto multiple lines once there are more than that many).
 *   - males / females: `itemsPerLine` quoted names per line.
 */
const INDENT = "  ";

function quote(value) {
  return JSON.stringify(value);
}

function formatArrayBody(items, itemsPerLine, stringifyItem) {
  const rows = [];
  for (let i = 0; i < items.length; i += itemsPerLine) {
    rows.push(
      INDENT + INDENT + items.slice(i, i + itemsPerLine).map(stringifyItem).join(", "),
    );
  }
  return rows.join(",\n");
}

/** Renders a name array inline (`["A", "B"]`) if it fits within
 * `itemsPerLine`, otherwise wraps it onto its own indented multi-line
 * block, `itemsPerLine` names per row. */
function formatNameArray(names, itemsPerLine, indent) {
  if (names.length <= itemsPerLine) {
    return `[${names.map(quote).join(", ")}]`;
  }
  const innerIndent = indent + INDENT;
  const rows = [];
  for (let i = 0; i < names.length; i += itemsPerLine) {
    rows.push(innerIndent + names.slice(i, i + itemsPerLine).map(quote).join(", "));
  }
  return `[\n${rows.join(",\n")}\n${indent}]`;
}

/** One family as a 3-line block: `[`, parents, children, `]` — instead of
 * cramming the whole `[[parents],[children]]` pair onto a single line,
 * which (like the old males/females formatting) got unreadable once
 * several families were squeezed side by side. */
function formatFamilyEntry([parents, children], indent) {
  const innerIndent = indent + INDENT;
  const parentsStr = formatNameArray(parents, 2, innerIndent);
  const childrenStr = formatNameArray(children, 2, innerIndent);
  return `${indent}[\n${innerIndent}${parentsStr},\n${innerIndent}${childrenStr}\n${indent}]`;
}

function formatFamiliesBody(families, indent) {
  return families.map((entry) => formatFamilyEntry(entry, indent)).join(",\n");
}

function block(key, items, body, isLast) {
  const comma = isLast ? "" : ",";
  if (!items.length) return `${INDENT}"${key}": []${comma}`;
  return `${INDENT}"${key}": [\n${body}\n${INDENT}]${comma}`;
}

export function formatTreeJson(data, itemsPerLine = 2) {
  const families = data.families || [];
  const males = data.males || [];
  const females = data.females || [];

  return [
    "{",
    block("families", families, formatFamiliesBody(families, INDENT + INDENT), false),
    block("males", males, formatArrayBody(males, itemsPerLine, quote), false),
    block("females", females, formatArrayBody(females, itemsPerLine, quote), true),
    "}",
  ].join("\n");
}
