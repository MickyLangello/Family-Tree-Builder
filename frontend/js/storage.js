const DRAFT_KEY = "family-tree:draft";
const SAVED_KEY = "family-tree:saved-trees"; // { [name]: TreeData }

// Note: the two bundled sample trees ("Пример: японцы" / "Пример: англичане")
// are *not* stored here — they're fetched from the backend on demand and
// shown as virtual, undeletable entries at the bottom of the "Мои деревья"
// dropdown (see SAMPLE_TREES in app.js). Nothing to seed/persist for them.

export function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveDraft(data) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
  } catch {
    /* storage full or unavailable: draft just won't persist across reloads */
  }
}

export function listSavedTrees() {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveTreeAs(name, data) {
  const all = listSavedTrees();
  all[name] = data;
  localStorage.setItem(SAVED_KEY, JSON.stringify(all));
}

export function deleteSavedTree(name) {
  const all = listSavedTrees();
  delete all[name];
  localStorage.setItem(SAVED_KEY, JSON.stringify(all));
}