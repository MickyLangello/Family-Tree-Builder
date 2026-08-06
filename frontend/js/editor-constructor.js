import {
  state,
  subscribe,
  allPeople,
  genderOf,
  addPerson,
  removePerson,
  addFamily,
  removeFamily,
} from "./model.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderPeopleList() {
  const list = document.getElementById("people-list");
  const countBadge = document.getElementById("people-count");
  list.innerHTML = "";

  const people = allPeople();
  countBadge.textContent = people.length;

  for (const name of people) {
    const gender = genderOf(name);
    const row = el("li", "person-row");
    row.appendChild(el("span", `person-row__swatch ${gender}`));
    row.appendChild(el("span", "person-row__name", name));

    const del = el("button", "icon-btn", "✕");
    del.type = "button";
    del.title = `Удалить «${name}» (и его роль во всех семьях)`;
    del.addEventListener("click", () => {
      if (
        confirm(
          `Удалить «${name}»? Это также уберёт его/её из всех семей, где он(а) указан(а).`,
        )
      ) {
        removePerson(name);
      }
    });
    row.appendChild(del);
    list.appendChild(row);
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
  parent2.appendChild(new Option("Нет", ""));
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

function renderFamiliesList() {
  const list = document.getElementById("families-list");
  const countBadge = document.getElementById("families-count");
  list.innerHTML = "";

  const { families } = state.data;
  countBadge.textContent = families.length;

  families.forEach(([parents, children], index) => {
    const row = el("li", "family-row");
    const summary = el("span", "family-row__summary");
    const parentsLabel = parents.join(" + ") || "?";
    const childrenLabel = children.length ? children.join(", ") : "нет детей";
    summary.innerHTML = `<b>${parentsLabel}</b> → ${childrenLabel}`;
    row.appendChild(summary);

    const del = el("button", "icon-btn", "✕");
    del.type = "button";
    del.title = "Удалить семью";
    del.addEventListener("click", () => removeFamily(index));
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
    if (allPeople().includes(name)) {
      alert(`«${name}» уже есть в списке людей.`);
      return;
    }
    const gender = form.querySelector('input[name="gender"]:checked').value;
    addPerson(name, gender);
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
      alert("Нужен хотя бы один родитель.");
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
}
