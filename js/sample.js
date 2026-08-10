/**
 * Загрузка встроенных примеров дерева напрямую как статических JSON-файлов.
 * Заменяет прежний GET /api/sample?variant=...
 */
const SAMPLE_FILES = {
  jp: "sample-data-jp.json",
  en: "sample-data-en.json",
};

export async function fetchSample(variant = "jp") {
  const filename = SAMPLE_FILES[variant];
  if (!filename) throw new Error(`unknown sample variant: ${variant}`);
  const res = await fetch(filename);
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}
