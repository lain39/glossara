export function createPdfNavigation({
  pageNumberInput,
  pageTotalText,
  prevPageButton,
  nextPageButton,
  scrollContainer = globalThis,
  onPageChange = () => {}
}) {
  let pageCount = 0;
  let currentPage = 1;
  let notifiedPage = null;
  let pages = [];
  let rafId = 0;

  function start() {
    prevPageButton.addEventListener("click", () => jumpToPage(currentPage - 1));
    nextPageButton.addEventListener("click", () => jumpToPage(currentPage + 1));
    pageNumberInput.addEventListener("change", () => jumpToPage(Number(pageNumberInput.value)));
    scrollContainer.addEventListener("scroll", scheduleCurrentPageUpdate, { passive: true });
  }

  function stop() {
    cancelAnimationFrame(rafId);
    scrollContainer.removeEventListener("scroll", scheduleCurrentPageUpdate);
  }

  function setPages(nextPages, nextPageCount) {
    pages = nextPages;
    pageCount = nextPageCount;
    setMax(pageNumberInput, String(pageCount));
    setText(pageTotalText, `/ ${pageCount}`);
    setCurrentPage(Math.min(currentPage, pageCount || 1));
  }

  function jumpToPage(pageNumber) {
    jumpToPageLocation({ pageNumber });
  }

  function jumpToPageLocation({ pageNumber, offsetTop = 0, offsetLeft = null }) {
    if (pageCount <= 0) {
      return;
    }
    const targetPage = clampPage(pageNumber);
    const page = pages[targetPage - 1];
    if (!page) {
      return;
    }
    setCurrentPage(targetPage);
    scrollPageIntoContainer(page, { offsetTop, offsetLeft });
  }

  function getCurrentPage() {
    return currentPage;
  }

  function scheduleCurrentPageUpdate() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(updateCurrentPageFromScroll);
  }

  function updateCurrentPageFromScroll() {
    if (pages.length === 0) {
      return;
    }
    const containerTop = getContainerTop();
    let bestPage = currentPage;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const page of pages) {
      const pageNumber = Number(page.dataset.pageNumber);
      const distance = Math.abs(page.getBoundingClientRect().top - containerTop);
      if (distance < bestDistance) {
        bestPage = pageNumber;
        bestDistance = distance;
      }
    }
    setCurrentPage(bestPage);
  }

  function setCurrentPage(pageNumber) {
    const nextPage = clampPage(pageNumber);
    currentPage = nextPage;
    setValue(pageNumberInput, String(currentPage));
    setDisabled(prevPageButton, currentPage <= 1);
    setDisabled(nextPageButton, currentPage >= pageCount);
    if (notifiedPage !== currentPage) {
      notifiedPage = currentPage;
      onPageChange(currentPage);
    }
  }

  function clampPage(pageNumber) {
    const normalized = Number.isFinite(pageNumber) ? Math.trunc(pageNumber) : 1;
    return Math.min(Math.max(normalized, 1), Math.max(pageCount, 1));
  }

  function scrollPageIntoContainer(page, { offsetTop = 0, offsetLeft = null } = {}) {
    const top = getPageTop(page) + Math.max(0, Number(offsetTop) || 0);
    const left =
      offsetLeft === null || offsetLeft === undefined
        ? Number(scrollContainer.scrollLeft) || 0
        : getPageLeft(page) + Math.max(0, Number(offsetLeft) || 0);
    if (typeof scrollContainer.scrollTo === "function") {
      scrollContainer.scrollTo({ top, left, behavior: "auto" });
    } else {
      scrollContainer.scrollTop = top;
    }
  }

  function getPageTop(page) {
    if (scrollContainer === globalThis) {
      return page.offsetTop || 0;
    }
    const containerTop = getContainerTop();
    const currentScrollTop = Number(scrollContainer.scrollTop) || 0;
    return page.getBoundingClientRect().top - containerTop + currentScrollTop;
  }

  function getPageLeft(page) {
    if (scrollContainer === globalThis) {
      return page.offsetLeft || 0;
    }
    const containerLeft =
      typeof scrollContainer.getBoundingClientRect === "function" ? scrollContainer.getBoundingClientRect().left : 0;
    const currentScrollLeft = Number(scrollContainer.scrollLeft) || 0;
    return page.getBoundingClientRect().left - containerLeft + currentScrollLeft;
  }

  function getContainerTop() {
    return typeof scrollContainer.getBoundingClientRect === "function" ? scrollContainer.getBoundingClientRect().top : 0;
  }

  function setText(element, text) {
    const nextText = String(text ?? "");
    if (element.textContent !== nextText) {
      element.textContent = nextText;
    }
  }

  function setValue(element, value) {
    const nextValue = String(value ?? "");
    if (element.value !== nextValue) {
      element.value = nextValue;
    }
  }

  function setDisabled(element, disabled) {
    const nextDisabled = Boolean(disabled);
    if (element.disabled !== nextDisabled) {
      element.disabled = nextDisabled;
    }
  }

  function setMax(element, value) {
    const nextValue = String(value ?? "");
    if (element.max !== nextValue) {
      element.max = nextValue;
    }
  }

  return {
    start,
    stop,
    setPages,
    jumpToPage,
    jumpToPageLocation,
    getCurrentPage
  };
}
