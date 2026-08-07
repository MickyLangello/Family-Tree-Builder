/**
 * Компактное форматирование TreeData вместо JSON.stringify(data, null, 2),
 * который растягивает дерево в длинную стену текста.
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

/** Рендерит массив имён в одну строку, если помещается в itemsPerLine,
 * иначе переносит по itemsPerLine на строку. */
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

/** Одна семья тремя строками: `[`, родители, дети, `]`. */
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
