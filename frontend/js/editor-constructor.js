import {
  state,
  subscribe,
  allPeople,
  genderOf,
  addPersonDedup,
  removePerson,
  addFamily,
  removeFamily,
  splitNameTag,
} from "./model.js?v=4";
import { showToast } from "./toast.js?v=4";
import { focusOnName, focusOnFamily } from "./canvas.js?v=4";
import { t, onLangChange } from "./i18n.js?v=1";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The "-N" badge for a homonym tag, colored to match the person's gender. */
function nameTagBadge(tag, gender) {
  return el("span", `name-tag name-tag--${gender || "neutral"}`, tag);
}

/**
 * Renders `name` as its base text plus a .name-tag badge for the "-N" suffix
 * (if any), wrapped so the two sit together as one inline unit. Used both in
 * the people chips and in the families list, so a homonym reads the same
 * way everywhere it appears.
 */
function nameNode(name, gender) {
  const { base, tag } = splitNameTag(name);
  if (!tag) return document.createTextNode(base);
  const group = el("span", "name-tag-group");
  group.appendChild(document.createTextNode(base));
  group.appendChild(nameTagBadge(tag, gender));
  return group;
}

/** Same as nameNode(), but keeps the base name in its own truncating span
 * (for the people chips, which cap long names with an ellipsis). */
function personChip(name, gender) {
  const chip = el("span", `person-chip ${gender}`);
  const { base, tag } = splitNameTag(name);
  chip.appendChild(el("span", "person-chip__name", base));
  if (tag) chip.appendChild(nameTagBadge(tag, gender));

  chip.title = t("person.show.title", { name });
  chip.addEventListener("click", () => focusOnName(name));

  const del = el("button", "icon-btn", "✕");
  del.type = "button";
  del.title = t("person.delete.title", { name });
  del.addEventListener("click", (event) => {
    event.stopPropagation(); // don't also trigger the chip's focus-on-click
    if (confirm(t("person.delete.confirm", { name }))) {
      removePerson(name);
    }
  });
  chip.appendChild(del);
  return chip;
}

function renderPeopleList() {
  const maleWrap = document.getElementById("people-list-male");
  const femaleWrap = document.getElementById("people-list-female");
  const countBadge = document.getElementById("people-count");
  maleWrap.innerHTML = "";
  femaleWrap.innerHTML = "";

  const people = allPeople();
  countBadge.textContent = people.length;

  for (const name of people) {
    const gender = genderOf(name);
    const wrap = gender === "female" ? femaleWrap : maleWrap;
    wrap.appendChild(personChip(name, gender));
  }
}

function renderFamilySelectors() {
  const people = allPeople();
  const parent1 = document.getElementById("parent1");
  const parent2 = document.getElementById("parent2");
  const childrenBox = document.getElementById("children-checkboxes");

  const currentP1 = parent1.value;
  const currentP2 = parent2.value;

  parent1.innerHTML = "";
  for (const name of people) parent1.appendChild(new Option(name, name));
  if (people.includes(currentP1)) parent1.value = currentP1;

  parent2.innerHTML = "";
  parent2.appendChild(new Option(t("families.parent2.none"), ""));
  for (const name of people) parent2.appendChild(new Option(name, name));
  if (people.includes(currentP2)) parent2.value = currentP2;

  childrenBox.innerHTML = "";
  for (const name of people) {
    const label = el("label", "checkbox-chip");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = name;
    label.appendChild(checkbox);
    label.appendChild(document.createTextNode(name));
    childrenBox.appendChild(label);
  }
}

/** Appends `names` to `parent`, each rendered via nameNode() (so "-N"
 * homonym tags show as badges), separated by plain-text `separator`. */
function appendNameList(parent, names, separator) {
  names.forEach((name, i) => {
    if (i > 0) parent.appendChild(document.createTextNode(separator));
    parent.appendChild(nameNode(name, genderOf(name)));
  });
}

function renderFamiliesList() {
  const list = document.getElementById("families-list");
  const countBadge = document.getElementById("families-count");
  list.innerHTML = "";

  const { families } = state.data;
  countBadge.textContent = families.length;

  families.forEach(([parents, children], index) => {
    const row = el("li", "family-row");
    row.title = t("families.row.title");
    row.addEventListener("click", () => focusOnFamily(parents, index));

    const body = el("div", "family-row__body");

    const parentsLine = el("p", "family-row__parents");
    const parentsBold = el("b");
    if (parents.length) appendNameList(parentsBold, parents, " + ");
    else parentsBold.textContent = "?";
    parentsLine.appendChild(parentsBold);
    body.appendChild(parentsLine);

    const childrenLine = el("p", "family-row__children");
    if (children.length) appendNameList(childrenLine, children, ", ");
    else childrenLine.textContent = t("families.no_children");
    body.appendChild(childrenLine);
    row.appendChild(body);

    const del = el("button", "icon-btn", "✕");
    del.type = "button";
    del.title = t("families.delete.title");
    del.addEventListener("click", (event) => {
      event.stopPropagation(); // don't also trigger the row's focus-on-click
      removeFamily(index);
    });
    row.appendChild(del);
    list.appendChild(row);
  });
}

function renderAll() {
  renderPeopleList();
  renderFamilySelectors();
  renderFamiliesList();
}

function wirePersonForm() {
  const form = document.getElementById("person-form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const nameInput = document.getElementById("person-name");
    const name = nameInput.value.trim();
    if (!name) return;
    const gender = form.querySelector('input[name="gender"]:checked').value;
    const { renamedFrom, renamedTo, added } = addPersonDedup(name, gender);
    if (renamedFrom) {
      showToast(t("toast.renamed", { from: renamedFrom, to: renamedTo, added }));
    }
    nameInput.value = "";
    nameInput.focus();
  });
}

function wireFamilyForm() {
  const form = document.getElementById("family-form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const p1 = document.getElementById("parent1").value;
    const p2 = document.getElementById("parent2").value;
    const children = [...document.querySelectorAll("#children-checkboxes input:checked")].map(
      (cb) => cb.value,
    );

    if (!p1) {
      alert(t("families.need_parent"));
      return;
    }
    const parents = p2 ? [p1, p2] : [p1];
    addFamily(parents, children);
    form.reset();
    renderFamilySelectors();
  });
}

export function initConstructor() {
  wirePersonForm();
  wireFamilyForm();
  renderAll();
  subscribe(() => renderAll());
  onLangChange(() => renderAll()); // re-render dynamic text (e.g. "no children", "None") in the new language
}