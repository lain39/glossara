export function createPdfSearch({
  pdfDocument,
  navigation,
  input,
  panel,
  count,
  caseButton,
  regexButton,
  previousButton,
  nextButton,
  closeButton,
  labels = {},
  onChange = () => {},
  onRevealCurrent = () => {},
  onStatus = () => {}
}) {
  const pageTextCache = new Map();
  let query = "";
  let caseSensitive = false;
  let regexEnabled = false;
  let matches = [];
  let currentMatchIndex = -1;
  let searchGeneration = 0;
  let debounceTimer = 0;

  bindEvents();
  setVisible(false);
  updateControls();
  updateModeButtons();

  function bindEvents() {
    document.addEventListener("keydown", handleGlobalKeyDown, true);
    input.addEventListener("input", handleInput);
    input.addEventListener("keydown", handleInputKeyDown);
    caseButton.addEventListener("click", () => toggleCaseSensitive());
    regexButton.addEventListener("click", () => toggleRegex());
    previousButton.addEventListener("click", () => moveToMatch(-1));
    nextButton.addEventListener("click", () => moveToMatch(1));
    closeButton.addEventListener("click", close);
  }

  function destroy() {
    document.removeEventListener("keydown", handleGlobalKeyDown, true);
    clearTimeout(debounceTimer);
    searchGeneration += 1;
  }

  function open() {
    setVisible(true);
    input.focus();
    input.select();
  }

  function close() {
    setVisible(false);
    input.value = "";
    query = "";
    matches = [];
    currentMatchIndex = -1;
    searchGeneration += 1;
    updateControls();
    onChange();
  }

  function getPageHighlights(pageNumber) {
    return matches
      .map((match, index) => ({
        ...match,
        current: index === currentMatchIndex
      }))
      .filter((match) => match.pageNumber === pageNumber);
  }

  function getSearchState() {
    if (!query.trim()) {
      return null;
    }
    return {
      query,
      caseSensitive,
      regex: regexEnabled,
      currentMatch: currentMatchIndex >= 0 ? matches[currentMatchIndex] : null
    };
  }

  function handleGlobalKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key?.toLowerCase() === "f") {
      event.preventDefault();
      event.stopPropagation();
      open();
    } else if (event.key === "Escape" && !panel.hidden) {
      event.preventDefault();
      close();
    }
  }

  function handleInput() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      runSearch(input.value).catch((error) => {
        updateCount(labels.invalidRegex || "Invalid regex");
        onStatus(errorMessage(error));
      });
    }, 160);
  }

  function handleInputKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      moveToMatch(event.shiftKey ? -1 : 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  function toggleCaseSensitive() {
    caseSensitive = !caseSensitive;
    updateModeButtons();
    runSearch(input.value).catch((error) => {
      updateCount(labels.invalidRegex || "Invalid regex");
      onStatus(errorMessage(error));
    });
  }

  function toggleRegex() {
    regexEnabled = !regexEnabled;
    updateModeButtons();
    runSearch(input.value).catch((error) => {
      updateCount(labels.invalidRegex || "Invalid regex");
      onStatus(errorMessage(error));
    });
  }

  async function runSearch(rawQuery) {
    query = rawQuery;
    const generation = ++searchGeneration;
    matches = [];
    currentMatchIndex = -1;
    onChange();
    if (!query.trim()) {
      updateControls();
      return;
    }

    const matcher = createSearchMatcher({
      query,
      caseSensitive,
      regex: regexEnabled
    });

    updateCount(labels.searching || "Searching...");
    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
      if (generation !== searchGeneration) {
        return;
      }
      const pageRecord = await getPageRecord(pageNumber);
      if (generation !== searchGeneration) {
        return;
      }
      const pageMatches = findMatchesInPage({ pageNumber, pageText: pageRecord.text, matcher }).map((match, pageMatchIndex) => ({
        ...match,
        pageMatchIndex
      }));
      matches.push(...pageMatches);
      updateCount(labels.searchingProgress?.({ page: pageNumber, total: pdfDocument.numPages }) || "Searching...");
    }

    if (generation !== searchGeneration) {
      return;
    }
    currentMatchIndex = matches.length > 0 ? 0 : -1;
    updateControls();
    onChange();
    if (currentMatchIndex >= 0) {
      navigation.jumpToPage(matches[currentMatchIndex].pageNumber);
      onRevealCurrent();
    }
  }

  async function getPageRecord(pageNumber) {
    const cached = pageTextCache.get(pageNumber);
    if (cached !== undefined) {
      return cached;
    }
    const page = await pdfDocument.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const pageRecord = buildSearchPageRecord(textContent.items);
    pageTextCache.set(pageNumber, pageRecord);
    return pageRecord;
  }

  function moveToMatch(direction) {
    if (matches.length === 0) {
      return;
    }
    if (currentMatchIndex < 0) {
      currentMatchIndex = 0;
    } else {
      currentMatchIndex = (currentMatchIndex + direction + matches.length) % matches.length;
    }
    updateControls();
    onChange();
    navigation.jumpToPage(matches[currentMatchIndex].pageNumber);
    onRevealCurrent();
  }

  function updateControls() {
    const hasMatches = matches.length > 0;
    previousButton.disabled = !hasMatches;
    nextButton.disabled = !hasMatches;
    if (!query.trim()) {
      updateCount("");
    } else if (!hasMatches) {
      updateCount(labels.noResults || "No results");
    } else {
      updateCount(`${currentMatchIndex + 1} / ${matches.length}`);
    }
  }

  function updateModeButtons() {
    updateToggleButton(caseButton, caseSensitive);
    updateToggleButton(regexButton, regexEnabled);
  }

  function updateCount(text) {
    count.textContent = text;
  }

  function setVisible(visible) {
    panel.hidden = !visible;
  }

  return {
    open,
    close,
    destroy,
    getPageHighlights,
    getSearchState
  };
}

export function createSearchMatcher({ query, caseSensitive = false, regex = false }) {
  const normalizedQuery = normalizeSearchWhitespace(query);
  if (!normalizedQuery) {
    return null;
  }
  if (regex) {
    return {
      type: "regex",
      regex: new RegExp(normalizedQuery, caseSensitive ? "g" : "gi")
    };
  }
  return {
    type: "literal",
    query: caseSensitive ? normalizedQuery : normalizedQuery.toLocaleLowerCase(),
    caseSensitive
  };
}

export function findMatchesInPage({ pageNumber, pageText, query, caseSensitive = false, regex = false, matcher = null }) {
  const activeMatcher = matcher || createSearchMatcher({ query, caseSensitive, regex });
  if (!activeMatcher) {
    return [];
  }
  const normalizedPageText = normalizeSearchWhitespace(pageText);
  if (activeMatcher.type === "regex") {
    return findRegexMatches({ pageNumber, pageText: normalizedPageText, regex: activeMatcher.regex });
  }
  const haystack = activeMatcher.caseSensitive ? normalizedPageText : normalizedPageText.toLocaleLowerCase();
  return findLiteralMatches({ pageNumber, pageText: haystack, query: activeMatcher.query });
}

export function buildSearchPageRecord(textItems) {
  const segments = [];
  let text = "";
  for (const [itemIndex, item] of textItems.entries()) {
    if (itemIndex > 0) {
      text += " ";
    }
    const start = text.length;
    text += normalizeSearchWhitespace(item.str || "");
    const end = text.length;
    segments.push({ itemIndex, start, end });
  }
  return { text, segments };
}

export function normalizeSearchWhitespace(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

export function normalizeSearchText(text) {
  return normalizeSearchWhitespace(text).toLocaleLowerCase();
}

function findLiteralMatches({ pageNumber, pageText, query }) {
  const matches = [];
  let index = pageText.indexOf(query);
  while (index !== -1) {
    matches.push({ pageNumber, index, length: query.length });
    index = pageText.indexOf(query, index + Math.max(query.length, 1));
  }
  return matches;
}

function findRegexMatches({ pageNumber, pageText, regex }) {
  const matches = [];
  regex.lastIndex = 0;
  let match = regex.exec(pageText);
  while (match) {
    if (match[0].length > 0) {
      matches.push({ pageNumber, index: match.index, length: match[0].length });
    }
    regex.lastIndex = Math.max(regex.lastIndex, match.index + Math.max(match[0].length, 1));
    match = regex.exec(pageText);
  }
  return matches;
}

function updateToggleButton(button, active) {
  button.dataset.active = String(active);
  button.setAttribute("aria-pressed", String(active));
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
