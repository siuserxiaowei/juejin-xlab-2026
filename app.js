(() => {
  'use strict';

  // Reading progress & back-to-top visibility
  const progressBar = document.getElementById('readingProgress');
  const backToTop = document.getElementById('backToTop');
  const sections = Array.from(document.querySelectorAll('main section[id]'));
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));

  function onScroll() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
    if (progressBar) {
      progressBar.style.width = ratio + '%';
    }
    if (backToTop) {
      backToTop.classList.toggle('is-visible', scrollTop > 480);
    }

    // Active section scrollspy
    let currentId = sections[0] ? sections[0].id : '';
    const offset = 130;
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= offset) {
        currentId = sec.id;
      }
    }
    navLinks.forEach((link) => {
      const target = link.getAttribute('href');
      link.classList.toggle('is-active', target === '#' + currentId);
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (backToTop) {
    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // Generic pill filter helper
  function bindFilterGroup(tabSelector, itemSelector, attrName) {
    const tabs = Array.from(document.querySelectorAll(tabSelector));
    const items = Array.from(document.querySelectorAll(itemSelector));
    if (!tabs.length || !items.length) return;

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const value = tab.dataset.filter;
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        items.forEach((item) => {
          const key = item.getAttribute(attrName) || '';
          const visible = value === 'all' || key.split(',').includes(value);
          item.classList.toggle('is-hidden', !visible);
        });
      });
    });
  }

  bindFilterGroup('[data-morning-tab]', '[data-morning-item]', 'data-morning-item');
  bindFilterGroup('[data-afternoon-tab]', '[data-afternoon-item]', 'data-afternoon-item');
  bindFilterGroup('[data-role-tab]', '[data-role-item]', 'data-role-item');

  // Initialize role checklist to first role so it stays compact and readable
  const firstRoleTab = document.querySelector('[data-role-tab="founder"]');
  if (firstRoleTab) {
    firstRoleTab.click();
  }

  // Mobile search drawer toggle
  const mobileSearchToggle = document.getElementById('mobileSearchToggle');
  const mobileSearchDrawer = document.getElementById('mobileSearchDrawer');
  const mobileSearchInput = document.getElementById('mobileSearchInput');
  const desktopSearchInput = document.getElementById('desktopSearchInput');
  const desktopSearchClear = document.getElementById('desktopSearchClear');
  const mobileSearchClear = document.getElementById('mobileSearchClear');
  const searchStatusBar = document.getElementById('searchStatusBar');
  const searchStatusText = document.getElementById('searchStatusText');
  const searchNextBtn = document.getElementById('searchNextBtn');
  const searchResetBtn = document.getElementById('searchResetBtn');

  const searchableNodes = Array.from(document.querySelectorAll('[data-searchable]'));
  let matchedNodes = [];
  let matchCursor = 0;

  if (mobileSearchToggle && mobileSearchDrawer) {
    mobileSearchToggle.addEventListener('click', () => {
      const open = mobileSearchDrawer.classList.toggle('is-open');
      mobileSearchToggle.setAttribute('aria-expanded', String(open));
      if (open && mobileSearchInput) {
        mobileSearchInput.focus();
      }
    });
  }

  function resetFiltersForSearch() {
    const allMorning = document.querySelector('[data-morning-tab][data-filter="all"]');
    const allAfternoon = document.querySelector('[data-afternoon-tab][data-filter="all"]');
    if (allMorning && !allMorning.classList.contains('is-active')) allMorning.click();
    if (allAfternoon && !allAfternoon.classList.contains('is-active')) allAfternoon.click();
  }

  function runSearch(rawQuery) {
    const query = rawQuery.trim().toLowerCase();
    searchableNodes.forEach((node) => node.classList.remove('search-match'));
    matchedNodes = [];
    matchCursor = 0;

    if (desktopSearchClear) desktopSearchClear.classList.toggle('is-visible', query.length > 0);
    if (mobileSearchClear) mobileSearchClear.classList.toggle('is-visible', query.length > 0);

    if (!query) {
      if (searchStatusBar) searchStatusBar.classList.remove('is-visible');
      return;
    }

    resetFiltersForSearch();

    searchableNodes.forEach((node) => {
      const text = (node.textContent || '').toLowerCase();
      if (text.includes(query)) {
        node.classList.add('search-match');
        matchedNodes.push(node);
      }
    });

    if (searchStatusBar && searchStatusText) {
      searchStatusBar.classList.add('is-visible');
      if (matchedNodes.length > 0) {
        searchStatusText.textContent = `站内检索「${rawQuery.trim()}」命中 ${matchedNodes.length} 个内容模块`;
        if (searchNextBtn) searchNextBtn.style.display = 'inline-block';
        matchedNodes[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        searchStatusText.textContent = `未找到包含「${rawQuery.trim()}」的模块，请尝试嘉宾姓名、议题或工具关键词`;
        if (searchNextBtn) searchNextBtn.style.display = 'none';
      }
    }
  }

  function syncInputs(value, source) {
    if (desktopSearchInput && source !== desktopSearchInput) desktopSearchInput.value = value;
    if (mobileSearchInput && source !== mobileSearchInput) mobileSearchInput.value = value;
    runSearch(value);
  }

  let debounceTimer = null;
  [desktopSearchInput, mobileSearchInput].forEach((input) => {
    if (!input) return;
    input.addEventListener('input', (e) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => syncInputs(e.target.value, input), 160);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        syncInputs('', null);
        input.blur();
      } else if (e.key === 'Enter' && matchedNodes.length > 1) {
        e.preventDefault();
        matchCursor = (matchCursor + 1) % matchedNodes.length;
        matchedNodes[matchCursor].scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  });

  [desktopSearchClear, mobileSearchClear, searchResetBtn].forEach((btn) => {
    if (!btn) return;
    btn.addEventListener('click', () => syncInputs('', null));
  });

  if (searchNextBtn) {
    searchNextBtn.addEventListener('click', () => {
      if (!matchedNodes.length) return;
      matchCursor = (matchCursor + 1) % matchedNodes.length;
      matchedNodes[matchCursor].scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
})();
