import { state, subscribe, setData, validate } from "./model.js?v=4";
import { formatTreeJson } from "./format.js?v=4";
import { t } from "./i18n.js?v=1";

let cm = null;
let applyingExternalChange = false;

function showError(message) {
  const banner = document.getElementById("json-error");
  if (!message) {
    banner.hidden = true;
    banner.textContent = "";
  } else {
    banner.hidden = false;
    banner.textContent = message;
  }
}

function tryApplyEditorText() {
  const text = cm.getValue();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    showError(t("json.invalid", { message: err.message }));
    return;
  }
  const problems = validate(parsed);
  if (problems.length) {
    showError(problems.join("\n"));
    return;
  }
  showError(null);
  applyingExternalChange = true;
  setData(parsed, "json");
  applyingExternalChange = false;
}

export function initJsonEditor() {
  const textarea = document.getElementById("json-editor");
  cm = window.CodeMirror.fromTextArea(textarea, {
    mode: { name: "javascript", json: true },
    theme: "dracula",
    lineNumbers: true,
    tabSize: 2,
    indentUnit: 2,
    lineWrapping: false,
  });

  cm.setValue(formatTreeJson(state.data));

  let debounceTimer = null;
  cm.on("change", () => {
    if (applyingExternalChange) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(tryApplyEditorText, 200);
  });

  subscribe((data, origin) => {
    if (origin === "json") return;
    applyingExternalChange = true;
    cm.setValue(formatTreeJson(data));
    applyingExternalChange = false;
    showError(null);
  });

  document.getElementById("format-json-btn").addEventListener("click", () => {
    let parsed;
    try {
      parsed = JSON.parse(cm.getValue());
    } catch (err) {
      showError(t("json.invalid", { message: err.message }));
      return;
    }
    const problems = validate(parsed);
    if (problems.length) {
      showError(problems.join("\n"));
      return;
    }
    applyingExternalChange = true;
    cm.setValue(formatTreeJson(parsed));
    applyingExternalChange = false;
    showError(null);
  });

  return cm;
}

export function refreshJsonEditorLayout() {
  if (cm) cm.refresh();
}
