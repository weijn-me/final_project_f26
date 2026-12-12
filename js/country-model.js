/* Pure data operations shared by the pages and the automated checks. */
(function (root) {
  'use strict';

  const REGIONS = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania'];
  const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

  function normalize(value) {
    return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function validateDataset(data) {
    if (!data || data.schemaVersion !== 1 || !data.metadata || !Array.isArray(data.countries) || !data.countries.length) {
      throw new Error('The country dataset is missing or has an unsupported format.');
    }
    const ids = new Set();
    const names = new Set();
    const isoCodes = new Set();
    if (!Number.isInteger(data.metadata.dataThroughYear) || !/^\d{4}-\d{2}-\d{2}$/.test(data.metadata.checkedOn)) {
      throw new Error('Dataset dates are invalid.');
    }
    for (const country of data.countries) {
      const valid = country && /^[A-Z]{3}$/.test(country.id) && typeof country.name === 'string' && country.name.trim()
        && !ids.has(country.id) && !names.has(normalize(country.name))
        && Number.isInteger(country.banYear) && country.banYear >= 1900 && country.banYear <= data.metadata.dataThroughYear
        && REGIONS.includes(country.region) && typeof country.subregion === 'string' && typeof country.sourceName === 'string'
        && /^[a-z-]+$/.test(country.flagStyle) && Array.isArray(country.aliases) && country.aliases.every(a => typeof a === 'string')
        && Array.isArray(country.notes) && country.notes.every(n => typeof n === 'string')
        && typeof country.description === 'string' && country.description.length > 0
        && /^https:\/\/endcorporalpunishment\.org\/reports-on-every-state-and-territory\/[a-z-]+\/$/.test(country.sourceUrl)
        && /^assets\/(?:images|flags)\/[a-z-]+\.(?:png|svg)$/.test(country.flag)
        && country.verifiedOn === data.metadata.checkedOn;
      if (!valid) throw new Error('A country record is invalid or duplicated.');
      if (country.id === 'XKX') {
        if (country.iso3 !== null || country.iso2 !== null || country.m49 !== null) throw new Error('Kosovo must retain its documented code exception.');
      } else if (country.iso3 !== country.id || !/^[A-Z]{2}$/.test(country.iso2) || !/^\d{3}$/.test(country.m49) || isoCodes.has(country.iso2)) {
        throw new Error('A geographic code is invalid or duplicated.');
      }
      if (country.effectiveDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(country.effectiveDate)) throw new Error('An effective date is invalid.');
      if (country.effectiveYear !== null && (!Number.isInteger(country.effectiveYear) || country.effectiveYear < country.banYear)) throw new Error('An effective year is invalid.');
      if (country.photo && (!/^assets\/images\/[a-z-]+\.png$/.test(country.photo.src) || typeof country.photo.alt !== 'string' || !Number.isInteger(country.photo.width) || !Number.isInteger(country.photo.height))) throw new Error('A country photo is invalid.');
      ids.add(country.id);
      names.add(normalize(country.name));
      isoCodes.add(country.iso2);
    }
    return data;
  }

  function searchCountries(countries, query) {
    const tokens = normalize(query).split(' ').filter(Boolean);
    return countries.filter(country => {
      const haystack = normalize([country.name, country.sourceName, country.id, country.iso2 || '', ...country.aliases].join(' '));
      return tokens.every(token => haystack.includes(token));
    });
  }

  function sortCountries(countries, order = 'year') {
    return [...countries].sort((a, b) => {
      let primary = 0;
      if (order === 'year') primary = a.banYear - b.banYear;
      if (order === 'region') primary = collator.compare(a.region, b.region);
      return primary || collator.compare(a.name, b.name) || a.id.localeCompare(b.id);
    });
  }

  function findCountry(countries, key) {
    const needle = normalize(key);
    if (!needle) return null;
    return countries.find(country => [country.id, country.iso2 || '', country.name, country.sourceName, ...country.aliases]
      .some(value => normalize(value) === needle)) || null;
  }

  function groupByDecade(countries) {
    if (!countries.length) return [];
    const first = Math.floor(Math.min(...countries.map(c => c.banYear)) / 10) * 10;
    const last = Math.floor(Math.max(...countries.map(c => c.banYear)) / 10) * 10;
    const groups = [];
    for (let start = first; start <= last; start += 10) {
      const members = sortCountries(countries.filter(c => c.banYear >= start && c.banYear < start + 10));
      groups.push({ start, label: `${start}s`, count: members.length, countries: members });
    }
    return groups;
  }

  function summarize(countries) {
    if (!countries.length) return { total: 0, firstYear: null, latestYear: null, firstCountries: [], latestCountries: [], decades: [], mostDecades: [], leastDecades: [] };
    const firstYear = Math.min(...countries.map(c => c.banYear));
    const latestYear = Math.max(...countries.map(c => c.banYear));
    const decades = groupByDecade(countries);
    const largest = Math.max(...decades.map(d => d.count));
    const smallest = Math.min(...decades.map(d => d.count));
    return {
      total: countries.length, firstYear, latestYear, decades,
      firstCountries: sortCountries(countries.filter(c => c.banYear === firstYear), 'name'),
      latestCountries: sortCountries(countries.filter(c => c.banYear === latestYear), 'name'),
      mostDecades: decades.filter(d => d.count === largest),
      leastDecades: decades.filter(d => d.count === smallest),
    };
  }

  function rankByYear(countries, country) {
    return { position: countries.filter(c => c.banYear < country.banYear).length + 1, tied: countries.filter(c => c.banYear === country.banYear).length };
  }

  function ordinal(number) {
    const tens = number % 100;
    const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[number % 10] || 'th');
    return `${number}${suffix}`;
  }

  const api = Object.freeze({ REGIONS, normalize, validateDataset, searchCountries, sortCountries, findCountry, groupByDecade, summarize, rankByYear, ordinal });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CountryModel = api;
})(globalThis);
