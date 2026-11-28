const DROPDOWN_LIMIT = 8;
const DROPDOWN_LIMIT_PER_PAGE = 3;

const WORD_CHARACTER = "[\\p{L}\\p{N}_]";
const getWords = (text) => Array.from(text.toLowerCase().matchAll(new RegExp(`${WORD_CHARACTER}+`, "gu")), (m) => m[0]);

// So that "extensions" also finds "extension"
const stem = (word) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word);

const hasPrefix = (words, prefix) => words.some((word) => word.startsWith(prefix));

let indexPromise = null;
const loadIndex = () => {
  if (!indexPromise) {
    indexPromise = fetch("/search-index.json")
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((pages) =>
        pages.flatMap((page) =>
          page.sections.map((section, i) => ({
            page,
            section,
            isIntro: i === 0,
            url: section.id ? `${page.route}#${section.id}` : page.route,
            titleWords: getWords(page.title),
            headingWords: getWords(section.heading),
            textWords: Array.from(new Set(getWords(section.text))),
          }))
        )
      );
    indexPromise.catch(() => {
      indexPromise = null;
    });
  }
  return indexPromise;
};

/**
 * Every word in the query has to be the start of a word in the page title, section heading, or section text.
 * The page title counts fully only for the page itself; otherwise every section of a page would match a
 * search for the page's name.
 */
const getScore = (entry, queryWords, query) => {
  let score = 0;
  let matchedSection = entry.isIntro;
  for (const word of queryWords) {
    const prefix = stem(word);
    let wordScore = 0;
    if (hasPrefix(entry.headingWords, prefix)) {
      wordScore = 6;
      matchedSection = true;
    } else if (hasPrefix(entry.textWords, prefix)) {
      wordScore = 1;
      matchedSection = true;
    }
    if (hasPrefix(entry.titleWords, prefix)) {
      wordScore = Math.max(wordScore, entry.isIntro ? 10 : 2);
    }
    if (!wordScore) {
      return 0;
    }
    if (entry.headingWords.includes(word) || (entry.isIntro && entry.titleWords.includes(word))) {
      wordScore += 1;
    }
    score += wordScore;
  }
  if (!matchedSection) {
    return 0;
  }
  const name = (entry.isIntro ? entry.page.title : entry.section.heading).toLowerCase();
  if (queryWords.length > 1 && name.includes(query)) {
    score += 5;
  }
  return score;
};

const search = (index, query) => {
  query = query.trim().toLowerCase();
  const queryWords = getWords(query);
  if (!queryWords.length) {
    return { results: [], highlight: null };
  }
  const results = index
    .map((entry, order) => ({ entry, order, score: getScore(entry, queryWords, query) }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((result) => result.entry);
  const alternatives = queryWords.map((word) => stem(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const highlight = new RegExp(`(?<!${WORD_CHARACTER})(?:${alternatives})${WORD_CHARACTER}*`, "giu");
  return { results, highlight };
};

const appendHighlighted = (parent, text, highlight) => {
  let last = 0;
  for (const match of text.matchAll(highlight)) {
    parent.append(text.slice(last, match.index));
    const mark = document.createElement("mark");
    mark.textContent = match[0];
    parent.append(mark);
    last = match.index + match[0].length;
  }
  parent.append(text.slice(last));
};

const getSnippet = (text, highlight) => {
  const SIZE = 160;
  const matchIndex = text.search(highlight);
  let start = 0;
  if (matchIndex > SIZE / 3) {
    start = text.indexOf(" ", matchIndex - SIZE / 3) + 1;
  }
  let end = start + SIZE;
  if (end < text.length) {
    end = text.lastIndexOf(" ", end);
  }
  return (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
};

const renderResult = (entry, highlight) => {
  const link = document.createElement("a");
  link.className = "search-result";
  link.href = entry.url;

  const title = document.createElement("span");
  title.className = "search-result-title";
  appendHighlighted(title, entry.page.title, highlight);
  if (!entry.isIntro) {
    title.append(" › ");
    appendHighlighted(title, entry.section.heading, highlight);
  }
  link.append(title);

  if (entry.section.text) {
    const text = document.createElement("span");
    text.className = "search-result-text";
    appendHighlighted(text, getSnippet(entry.section.text, highlight), highlight);
    link.append(text);
  }

  return link;
};

document.querySelectorAll(".search-form").forEach((form, formIndex) => {
  const input = form.querySelector("input");

  const dropdown = document.createElement("div");
  dropdown.className = "search-dropdown";
  dropdown.id = `search-dropdown-${formIndex}`;
  dropdown.setAttribute("role", "listbox");
  dropdown.setAttribute("aria-label", "Search results");
  dropdown.hidden = true;
  form.append(dropdown);

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", dropdown.id);
  input.setAttribute("aria-expanded", "false");

  let options = [];
  let activeOption = -1;

  const setActiveOption = (i) => {
    options[activeOption]?.classList.remove("active");
    activeOption = i;
    const option = options[i];
    if (option) {
      option.classList.add("active");
      // Not scrollIntoView() because that also scrolls the page
      if (option.offsetTop < dropdown.scrollTop) {
        dropdown.scrollTop = option.offsetTop;
      } else if (option.offsetTop + option.offsetHeight > dropdown.scrollTop + dropdown.clientHeight) {
        dropdown.scrollTop = option.offsetTop + option.offsetHeight - dropdown.clientHeight;
      }
      input.setAttribute("aria-activedescendant", option.id);
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  };

  const closeDropdown = () => {
    dropdown.hidden = true;
    input.setAttribute("aria-expanded", "false");
    setActiveOption(-1);
  };

  const updateDropdown = async () => {
    const query = input.value;
    let index;
    try {
      index = await loadIndex();
    } catch (e) {
      options = [];
      dropdown.textContent = `Could not load search: ${e.message}`;
      dropdown.hidden = false;
      return;
    }
    if (query !== input.value) {
      return;
    }
    if (!query.trim()) {
      closeDropdown();
      return;
    }

    const { results, highlight } = search(index, query);
    const perPage = new Map();
    const shown = results
      .filter((entry) => {
        const count = (perPage.get(entry.page) || 0) + 1;
        perPage.set(entry.page, count);
        return count <= DROPDOWN_LIMIT_PER_PAGE;
      })
      .slice(0, DROPDOWN_LIMIT);
    options = shown.map((entry) => renderResult(entry, highlight));
    if (results.length > shown.length) {
      const all = document.createElement("a");
      all.className = "search-result search-result-all";
      all.href = `/search?q=${encodeURIComponent(query)}`;
      all.textContent = `See all ${results.length} results`;
      options.push(all);
    }
    options.forEach((option, i) => {
      option.id = `search-option-${formIndex}-${i}`;
      option.setAttribute("role", "option");
      option.tabIndex = -1;
    });
    dropdown.replaceChildren(...options);
    dropdown.scrollTop = 0;
    if (!options.length) {
      dropdown.textContent = "No results";
    }
    activeOption = -1;
    setActiveOption(options.length ? 0 : -1);
    dropdown.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };

  input.addEventListener("focus", () => {
    loadIndex().catch(() => {});
    if (input.value.trim()) updateDropdown();
  });
  input.addEventListener("pointerenter", () => loadIndex().catch(() => {}));
  // An autofocused input is focused before this script runs, so the focus listener never fires.
  if (document.activeElement === input) loadIndex().catch(() => {});
  input.addEventListener("input", updateDropdown);
  input.addEventListener("keydown", (e) => {
    if (dropdown.hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (options.length) {
        const direction = e.key === "ArrowDown" ? 1 : -1;
        setActiveOption((activeOption + direction + options.length) % options.length);
      }
    } else if (e.key === "Enter" && options[activeOption]) {
      e.preventDefault();
      location.href = options[activeOption].href;
    } else if (e.key === "Escape") {
      closeDropdown();
    }
  });
  // Keep focus in the input so that clicking a result doesn't close the dropdown before the click happens
  dropdown.addEventListener("pointerdown", (e) => e.preventDefault());
  form.addEventListener("focusout", (e) => {
    if (!form.contains(e.relatedTarget)) closeDropdown();
  });
});

const searchPage = document.getElementById("search-page-results");
if (searchPage) {
  const input = document.querySelector(".navbar-search input");
  const query = new URLSearchParams(location.search).get("q") || "";
  input.value = query;
  if (query.trim()) {
    loadIndex().then(
      (index) => {
        const { results, highlight } = search(index, query);
        if (results.length) {
          const list = document.createElement("div");
          list.className = "search-page-list";
          list.append(...results.map((entry) => renderResult(entry, highlight)));
          searchPage.replaceChildren(list);
        } else {
          searchPage.textContent = `No results for "${query}".`;
        }
      },
      (e) => {
        searchPage.textContent = `Could not load search: ${e.message}`;
      }
    );
  } else {
    searchPage.textContent = "Type in the search box above to search the documentation.";
    input.focus();
  }
}
