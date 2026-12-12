/* One country dataset and shared page state. D3 geography lives in globe.js. */
(function () {
  'use strict';
  const Model = window.CountryModel;
  const $ = selector => document.querySelector(selector);
  const header = $('.site-header');
  function updateHeaderClearance() {
    document.documentElement.style.setProperty('--header-clearance', `${Math.ceil(header.getBoundingClientRect().height)}px`);
  }
  if (header && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(updateHeaderClearance).observe(header);
    updateHeaderClearance();
  }
  let dataset;
  let pending;
  let pageInitialized = false;
  const pageType = document.body.className;
  const originalBubbles = new Map([...document.querySelectorAll('.chart-stage > .chart-bubble')]
    .map(node => [node.className.match(/chart-bubble--(\d{4}|most)/)?.[1], node.cloneNode(true)]));

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function flag(country) {
    const wrapper = element('span', `flag flag--${country.flagStyle}`);
    wrapper.setAttribute('aria-hidden', 'true');
    const image = element('img');
    image.src = country.flag;
    image.alt = '';
    image.width = 64;
    image.height = 48;
    wrapper.append(image);
    return wrapper;
  }

  function countryLink(country) {
    return `map.html?country=${encodeURIComponent(country.id)}#country-details`;
  }

  function countryRow(country) {
    const link = element('a', 'country-row');
    link.href = countryLink(country);
    link.setAttribute('aria-label', `${country.name}, recorded ban year ${country.banYear}, ${country.region}. Read country details.`);
    const text = element('span', 'country-row__text');
    text.append(element('span', 'country-row__name', country.name), element('span', 'country-row__meta', `${country.banYear} - ${country.region}`));
    const arrow = element('img', 'country-row__arrow');
    arrow.src = 'assets/icons/chevron-right.svg';
    arrow.alt = '';
    arrow.width = arrow.height = 24;
    link.append(flag(country), text, arrow);
    const item = element('li');
    item.append(link);
    return item;
  }

  function setText(selector, value) {
    document.querySelectorAll(selector).forEach(node => { node.textContent = value; });
  }

  function updateSharedContent() {
    const stats = Model.summarize(dataset.countries);
    const values = { total: stats.total, firstYear: stats.firstYear, latestYear: stats.latestYear, mostDecade: stats.mostDecades.map(d => d.label).join(' / '), leastDecade: stats.leastDecades.map(d => d.label).join(' / '), firstCountry: stats.firstCountries.map(c => c.name).join(' / ') };
    Object.entries(values).forEach(([key, value]) => setText(`[data-stat="${key}"]`, value));
    setText('[data-checked-date]', new Intl.DateTimeFormat('en', { day:'numeric', month:'long', year:'numeric', timeZone:'UTC' }).format(new Date(`${dataset.metadata.checkedOn}T12:00:00Z`)));
    const visual = $('.landing__visual');
    if (visual) visual.setAttribute('aria-label', `${stats.total} countries in the source timeline, ${stats.firstYear} to ${stats.latestYear}. First: ${values.firstCountry}. Most recorded bans: ${values.mostDecade}. Fewest: ${values.leastDecade}.`);
    const europe = Model.summarize(dataset.countries.filter(c => c.region === 'Europe'));
    setText('[data-europe-count]', europe.total);
    setText('[data-europe-range]', europe.total ? `${europe.firstYear} - ${europe.latestYear}` : 'No records');
  }

  function initList() {
    const input = $('#list-search');
    const sortButtons = [...document.querySelectorAll('[data-sort]')];
    let order;

    function readURL() {
      const params = new URL(location.href).searchParams;
      input.value = (params.get('q') || '').slice(0, 100);
      order = ['year', 'name', 'region'].includes(params.get('sort')) ? params.get('sort') : 'year';
      render(false);
    }

    function render(writeURL = true) {
      const found = Model.sortCountries(Model.searchCountries(dataset.countries, input.value), order);
      const fragment = document.createDocumentFragment();
      found.forEach(country => fragment.append(countryRow(country)));
      $('#country-list').replaceChildren(fragment);
      sortButtons.forEach(button => {
        const active = button.dataset.sort === order;
        button.setAttribute('aria-pressed', String(active));
        button.classList.toggle('sort-bar__selected', active);
      });
      const label = { year: 'year', name: 'name', region: 'region, then name' }[order];
      $('#list-results-count').textContent = `${found.length} ${found.length === 1 ? 'country' : 'countries'}${input.value.trim() ? ` matching “${input.value.trim()}”` : ' in the dataset'} · ordered by ${label}.`;
      $('#list-empty').hidden = found.length !== 0;
      if (writeURL) {
        const url = new URL(location.href);
        input.value.trim() ? url.searchParams.set('q', input.value.trim()) : url.searchParams.delete('q');
        order === 'year' ? url.searchParams.delete('sort') : url.searchParams.set('sort', order);
        history.replaceState(null, '', url);
      }
    }

    input.addEventListener('input', () => render());
    sortButtons.forEach(button => button.addEventListener('click', () => { order = button.dataset.sort; render(); }));
    $('#clear-list-search').addEventListener('click', () => { input.value = ''; render(); input.focus(); });
    window.addEventListener('popstate', readURL);
    window.addEventListener('pageshow', event => { if (event.persisted) readURL(); });
    readURL();
  }

  function initMap() {
    const input = $('#map-search');
    const results = $('#country-search-results');
    const message = $('#map-search-status');
    const sheet = $('#country-details');
    const closeButton = $('#close-country-details');
    const mobileView = window.matchMedia('(max-width: 47.999rem)');
    let currentCountry = null;
    let detailsClosed = false;
    let handlePointer = null;
    let handleMoved = false;
    const globe = window.CountryGlobe?.mount(dataset.countries, country => selectCountry(country, true, true));

    function clearResults() { results.hidden = true; results.replaceChildren(); }

    function renderDetails(country) {
      currentCountry = country;
      detailsClosed = false;
      sheet.hidden = false;
      $('#country-not-found').hidden = true;
      $('#country-title').textContent = country.name;
      $('#country-flag').replaceChildren(flag(country));
      $('#country-description').textContent = country.description;
      const rank = Model.rankByYear(dataset.countries, country);
      const decade = Model.groupByDecade(dataset.countries).find(d => country.banYear >= d.start && country.banYear < d.start + 10);
      $('#country-story-text').textContent = country.story || `${country.name} is one of ${decade.count} countries recorded in the ${decade.label}. The year identifies its place in the source timeline; commencement dates can differ.`;
      $('#country-year').textContent = country.banYear;
      $('#country-order').textContent = Model.ordinal(rank.position);
      $('.fact-bubble--year').setAttribute('aria-label', `Recorded ban year: ${country.banYear}`);
      $('.fact-bubble--first').setAttribute('aria-label', `${Model.ordinal(rank.position)} by recorded year${rank.tied > 1 ? `, tied with ${rank.tied - 1} other countries` : ''}`);
      $('.fact-bubble--first textPath').textContent = 'Year-based order';
      $('.fact-bubble--year textPath').textContent = 'Recorded year';
      $('#country-rank-note').textContent = `Position is based on recorded years${rank.tied > 1 ? `; ${rank.tied} countries share ${country.banYear}` : ''}. It does not imply an order within the same year.`;
      $('#country-region').textContent = `${country.region} · ${country.subregion}`;
      $('#country-code').textContent = country.iso3 || `${country.id} (project code)`;
      $('#country-effective').textContent = country.effectiveDate
        ? new Intl.DateTimeFormat('en', { day:'numeric', month:'long', year:'numeric', timeZone:'UTC' }).format(new Date(`${country.effectiveDate}T12:00:00Z`))
        : country.effectiveYear ? `${country.effectiveYear} (year reported; exact date not recorded)` : 'Not recorded in this dataset';
      $('#country-effective-row').hidden = !country.effectiveDate && !country.effectiveYear;
      const notes = document.createDocumentFragment();
      country.notes.forEach(note => notes.append(element('li', '', note)));
      $('#country-notes').replaceChildren(notes);
      $('#country-notes-section').hidden = !country.notes.length;
      const photo = $('#country-photo');
      photo.hidden = !country.photo;
      if (country.photo) {
        const image = photo.querySelector('img');
        image.src = country.photo.src;
        image.alt = country.photo.alt;
        image.width = country.photo.width;
        image.height = country.photo.height;
      }
      $('#country-source').href = country.sourceUrl;
      $('#country-source').textContent = `Read the ${country.name} country report`;
    }

    function selectCountry(country, push = false, focus = false) {
      renderDetails(country);
      globe?.setSelectedCountry(country);
      input.value = '';
      clearResults();
      message.textContent = `Showing ${country.name}. Search ${dataset.countries.length} countries by name or code.`;
      const url = new URL(location.href);
      url.searchParams.set('country', country.id);
      if (push) url.hash = 'country-details';
      if (url.href !== location.href) history[push ? 'pushState' : 'replaceState'](null, '', url);
      if (focus) {
        $('#country-title').focus({ preventScroll: true });
        sheet.scrollIntoView({ block:'start' });
      }
    }

    function returnToGlobe() {
      ($('#interactive-globe') || $('#globe-host')).focus({ preventScroll:true });
      $('#globe-host').scrollIntoView({ block:'start' });
    }

    function closeDetails() {
      if (!mobileView.matches || sheet.hidden) return;
      detailsClosed = true;
      sheet.hidden = true;
      const url = new URL(location.href);
      url.hash = 'globe-host';
      history.replaceState(null, '', url);
      message.textContent = `${currentCountry.name} details closed. Choose a country to open its details.`;
      returnToGlobe();
    }

    function readURL() {
      const focusWasInSheet = sheet.contains(document.activeElement);
      const params = new URL(location.href).searchParams;
      const requested = params.has('country') ? params.get('country') : 'SWE';
      const country = Model.findCountry(dataset.countries, requested);
      if (country) {
        selectCountry(country, false, location.hash === '#country-details' || location.hash === '#sweden');
        detailsClosed = location.hash === '#globe-host';
        sheet.hidden = mobileView.matches && detailsClosed;
        if (sheet.hidden && focusWasInSheet) returnToGlobe();
      }
      else {
        currentCountry = null;
        detailsClosed = false;
        globe?.setSelectedCountry(null);
        sheet.hidden = true;
        $('#country-not-found').hidden = false;
        $('#country-not-found-text').textContent = `“${requested}” is not in this dataset. Search for a country above, or browse the complete list.`;
        message.textContent = 'Country not found. Search by name or country code.';
        if (focusWasInSheet) {
          $('#not-found-title').focus();
        }
      }
    }

    function search() {
      clearResults();
      if (!input.value.trim()) { message.textContent = `Search ${dataset.countries.length} countries by name or code.`; return; }
      const matches = Model.sortCountries(Model.searchCountries(dataset.countries, input.value), 'name');
      matches.forEach(country => {
        const item = element('li');
        const button = element('button', 'search-result');
        button.type = 'button';
        button.append(flag(country), element('span', '', `${country.name} · ${country.banYear}`));
        button.addEventListener('click', () => selectCountry(country, true, true));
        item.append(button);
        results.append(item);
      });
      results.hidden = matches.length === 0;
      message.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'country' : 'countries'} found. Choose a result.` : `No country matches “${input.value.trim()}”. Try another name or code.`;
    }

    input.addEventListener('input', search);
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape') { input.value = ''; clearResults(); message.textContent = `Search ${dataset.countries.length} countries by name or code.`; }
    });
    results.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      input.value = '';
      clearResults();
      message.textContent = `Search ${dataset.countries.length} countries by name or code.`;
      input.focus();
    });
    closeButton.addEventListener('click', event => {
      if (handleMoved && event.detail > 0) { event.preventDefault(); handleMoved = false; return; }
      handleMoved = false;
      closeDetails();
    });
    closeButton.addEventListener('pointerdown', event => {
      if (!mobileView.matches || event.button !== 0 || handlePointer) return;
      handleMoved = false;
      handlePointer = { id:event.pointerId, x:event.clientX, y:event.clientY };
      closeButton.setPointerCapture(event.pointerId);
    });
    closeButton.addEventListener('pointerup', event => {
      if (!handlePointer || handlePointer.id !== event.pointerId) return;
      const dx = event.clientX - handlePointer.x;
      const dy = event.clientY - handlePointer.y;
      handlePointer = null;
      handleMoved = Math.abs(dx) > 8 || Math.abs(dy) > 8;
      if (dy >= 48 && dy > Math.abs(dx)) { event.preventDefault(); closeDetails(); }
    });
    closeButton.addEventListener('pointercancel', () => { handlePointer = null; });
    sheet.addEventListener('keydown', event => {
      if (event.key === 'Escape' && mobileView.matches) { event.preventDefault(); closeDetails(); }
    });
    mobileView.addEventListener('change', () => {
      if (!currentCountry) return;
      sheet.hidden = mobileView.matches && detailsClosed;
      if (!mobileView.matches && document.activeElement === closeButton) $('#country-title').focus({ preventScroll:true });
    });
    $('#country-search-form').addEventListener('submit', event => {
      event.preventDefault();
      const exact = Model.findCountry(dataset.countries, input.value);
      const matches = Model.searchCountries(dataset.countries, input.value);
      if (exact || (input.value.trim() && matches.length === 1)) selectCountry(exact || matches[0], true, true);
      else search();
    });
    window.addEventListener('popstate', readURL);
    readURL();
  }

  function initChart() {
    const stats = Model.summarize(dataset.countries);
    const stage = $('.chart-stage');
    const fragment = document.createDocumentFragment();
    const max = Math.max(...stats.decades.map(d => d.count));
    const referenceSizes = { 1970:98, 1980:123, 1990:146, 2000:157, 2010:168.613, 2020:160.5 };
    stats.decades.forEach(group => {
      const reference = originalBubbles.get(String(group.start)) || originalBubbles.get('1970');
      const bubble = reference.cloneNode(true);
      bubble.className = `chart-bubble chart-bubble--${group.start}`;
      const path = bubble.querySelector('path');
      path.id = `decade-path-${group.start}`;
      bubble.querySelector('textPath').setAttribute('href', `#${path.id}`);
      bubble.querySelector('textPath').textContent = group.label;
      bubble.querySelector(':scope > span').textContent = group.count;
      // Figma composition, with a readable minimum size rather than false area precision.
      const diameter = 78 + 90 * Math.sqrt(group.count / max);
      let scale = diameter / (referenceSizes[group.start] || 98);
      if (!referenceSizes[group.start] || stats.decades.length > 6) {
        stage.classList.add('chart-stage--grid');
        scale = 1;
        if (!referenceSizes[group.start]) bubble.style.backgroundColor = 'var(--color-data-10)';
      }
      bubble.style.setProperty('--bubble-scale', scale);
      const label = bubble.querySelector('text');
      label.style.fontSize = `${Number(label.getAttribute('font-size')) / scale}px`;
      fragment.append(bubble);
    });
    const most = originalBubbles.get('most').cloneNode(true);
    most.querySelector(':scope > span').textContent = stats.mostDecades[0].label;
    most.querySelector('textPath').textContent = stats.mostDecades.length > 1 ? 'Joint most bans' : 'Most bans';
    fragment.append(most);
    stage.replaceChildren(fragment);
    const values = document.createDocumentFragment();
    stats.decades.forEach(group => {
      const item = element('div');
      const number = element('dd', '', group.count);
      number.append(element('span', 'visually-hidden', group.count === 1 ? ' country' : ' countries'));
      item.append(element('dt', '', group.label), number);
      values.append(item);
    });
    $('.decade-values').replaceChildren(values);
    $('#chart-summary').textContent = `${stats.total} country records, grouped by the year in the source timeline. ${stats.mostDecades.map(d => d.label).join(' and ')} ${stats.mostDecades.length > 1 ? 'share' : 'has'} the largest group: ${stats.mostDecades[0].count}.`;
  }

  async function loadDataset() {
    if (pending) return pending;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    pending = window.DashboardData.load('countries', { signal:controller.signal })
      .then(Model.validateDataset)
      .finally(() => { clearTimeout(timeout); pending = null; });
    return pending;
  }

  async function start() {
    const retryRequested = document.activeElement === $('#retry-data');
    const controls = [...document.querySelectorAll('[data-needs-data]')];
    controls.forEach(control => { control.disabled = true; });
    document.body.dataset.dataState = 'loading';
    setText('#list-results-count', 'Loading the full country list…');
    setText('#map-search-status', 'Loading country data…');
    $('#retry-data').disabled = true;
    $('#retry-data').textContent = 'Loading…';
    try {
      dataset = await loadDataset();
      updateSharedContent();
      if (!pageInitialized) {
        if (pageType.includes('page--list')) initList();
        if (pageType.includes('page--map')) initMap();
        if (pageType.includes('page--chart')) initChart();
        pageInitialized = true;
      }
      controls.forEach(control => { control.disabled = false; });
      $('#data-feedback').hidden = true;
      document.body.dataset.dataState = 'ready';
    } catch (error) {
      document.body.dataset.dataState = 'error';
      // Local-file previews omit the developer setup banner; setup lives in README.
      $('#data-feedback').hidden = location.protocol === 'file:';
      $('#data-error').textContent = 'Country data is unavailable or could not be read. The text preview remains available. Please try again.';
      setText('#list-results-count', 'Full country data is unavailable. The preview below contains eight entries.');
      setText('#map-search-status', 'Country search is unavailable until the dataset loads.');
    } finally {
      $('#retry-data').disabled = false;
      $('#retry-data').textContent = 'Try again';
      // Restore the reading position after a retry, without taking focus from
      // someone who moved to another control while the request was pending.
      if (retryRequested && [document.body, $('#retry-data')].includes(document.activeElement)) {
        const target = document.body.dataset.dataState === 'ready'
          ? $('#list-search') || $('#map-search') || $('#main-content') : $('#retry-data');
        target.focus();
      }
    }
  }

  $('#retry-data').addEventListener('click', start);
  start();
})();
