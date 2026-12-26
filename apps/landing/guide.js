const search = document.querySelector("#search");
const list = document.querySelector("#definitions");
const summary = document.querySelector("#matches");

function normalize(value) {
  return value
    .toLowerCase()
    .replace(/[-\s]+/g, " ")
    .trim();
}

function showMatches() {
  const query = normalize(search.value);
  const matches = [];
  for (const { name, alias, meaning } of guideTerms) {
    const title = normalize(name);
    const other = normalize(alias || "");
    if (title.includes(query) || other.includes(query) || normalize(meaning).includes(query)) {
      matches.push({ name, alias, meaning, exact: title === query || other === query });
    }
  }
  if (query) matches.sort((a, b) => Number(b.exact) - Number(a.exact));
  const results = document.createDocumentFragment();
  for (const { name, alias, meaning } of matches) {
    const term = document.createElement("dt");
    term.textContent = name;
    const definition = document.createElement("dd");
    if (alias) {
      const label = document.createElement("strong");
      label.textContent = alias + " · ";
      definition.append(label);
    }
    definition.append(meaning);
    results.append(term, definition);
  }
  list.replaceChildren(results);
  summary.textContent =
    matches.length === 0
      ? "No matches. Try a shorter search or clear the field."
      : matches.length === 1
        ? "1 metric"
        : matches.length + " metrics";
}

search.value = new URLSearchParams(location.search).get("q") || "";
search.addEventListener("input", showMatches);
showMatches();
document.querySelector("#metrics").hidden = false;
