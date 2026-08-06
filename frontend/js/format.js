/**
 * Pretty-prints a TreeData object in a compact, hand-editable style instead
 * of the default `JSON.stringify(data, null, 2)` output, which puts every
 * single array element on its own line and turns a ~60-person tree into a
 * very tall wall of text.
 *
 * Layout:
 *   - one family entry per line: [["Parent1","Parent2"],["Child1","Child2"]]
 *   - `namesPerLine` names per line inside males/females
 */
const INDENT = "  ";

function quote(value) {
  return JSON.stringify(value);
}

function formatFamiliesBody(families) {
  return families
    .map((entry) => INDENT + INDENT + JSON.stringify(entry).replace(/,/g, ", "))
    .join(",\n");
}

function formatNamesBody(names, namesPerLine) {
  const rows = [];
  for (let i = 0; i < names.length; i += namesPerLine) {
    rows.push(
      INDENT + INDENT + names.slice(i, i + namesPerLine).map(quote).join(", "),
    );
  }
  return rows.join(",\n");
}

function block(key, items, body, isLast) {
  const comma = isLast ? "" : ",";
  if (!items.length) return `${INDENT}"${key}": []${comma}`;
  return `${INDENT}"${key}": [\n${body}\n${INDENT}]${comma}`;
}

export function formatTreeJson(data, namesPerLine = 2) {
  const families = data.families || [];
  const males = data.males || [];
  const females = data.females || [];

  return [
    "{",
    block("families", families, formatFamiliesBody(families), false),
    block("males", males, formatNamesBody(males, namesPerLine), false),
    block("females", females, formatNamesBody(females, namesPerLine), true),
    "}",
  ].join("\n");
}
