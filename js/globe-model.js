/* Geography joins and year bins, kept independent of D3 and the DOM. */
(function (root) {
  'use strict';
  const YEAR_BINS = [
    [1975, 1979], [1980, 1984], [1985, 1989], [1990, 1994], [1995, 1999],
    [2000, 2004], [2005, 2009], [2010, 2014], [2015, 2019], [2020, 2025]
  ];

  function yearBin(year) {
    return YEAR_BINS.findIndex(([first, last]) => Number.isInteger(year) && year >= first && year <= last);
  }

  function joinCountries(features, countries) {
    const byCode = new Map(countries.filter(c => c.m49).map(c => [c.m49, c]));
    const kosovo = countries.find(c => c.id === 'XKX');
    const seen = new Set();
    const entries = features.map(feature => {
      const code = feature.id == null ? null : String(feature.id).padStart(3, '0');
      // This atlas has no numeric id for Kosovo. Do not match other unnamed codes.
      const country = code ? byCode.get(code) : feature.properties?.name === 'Kosovo' ? kosovo : undefined;
      if (country) {
        if (seen.has(country.id)) throw new Error(`Duplicate geography: ${country.id}`);
        if (yearBin(country.banYear) < 0) throw new Error(`Year outside the map legend: ${country.id}`);
        seen.add(country.id);
      }
      return { feature, country: country || null, key: code || feature.properties.name };
    });
    const missing = countries.filter(c => !seen.has(c.id));
    if (missing.length) throw new Error(`Missing geography: ${missing.map(c => c.id).join(', ')}`);
    return entries;
  }

  const api = { YEAR_BINS, yearBin, joinCountries };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GlobeModel = api;
})(typeof window === 'object' ? window : globalThis);
