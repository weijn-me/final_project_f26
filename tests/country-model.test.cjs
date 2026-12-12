const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Model = require('../js/country-model.js');
const dataset = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/countries.json'), 'utf8'));
const countries = dataset.countries;

test('the reviewed source has 70 unique records, local flags and the documented code exception', () => {
  assert.equal(Model.validateDataset(dataset), dataset);
  assert.equal(countries.length, 70);
  assert.equal(new Set(countries.map(c => c.id)).size, 70);
  assert(countries.every(c => fs.existsSync(path.join(__dirname, '..', c.flag))));
  assert.equal(Model.findCountry(countries, 'Kosovo').iso3, null);
  assert.equal(Model.findCountry(countries, 'XKX').id, 'XKX');
  const fallback = fs.readFileSync(path.join(__dirname, '../list.html'), 'utf8');
  const rows = [...fallback.matchAll(/country-row__name">([^<]+)<\/span><span class="country-row__meta"><span class="visually-hidden">Recorded ban year: <\/span>(\d{4}) - ([^<]+)/g)];
  assert.equal(rows.length, 8);
  for (const [,name,year,region] of rows) {
    const country = Model.findCountry(countries, name);
    assert.equal(Number(year), country.banYear);
    assert.equal(region, country.region);
  }
});

test('source reconciliations and regional totals remain explicit', () => {
  for (const [id, year] of Object.entries({ BGR:2000, CPV:2013, AND:2014, GIN:2020, JPN:2020, LAO:2023 })) assert.equal(Model.findCountry(countries, id).banYear, year);
  assert.equal(dataset.metadata.researchDifferences.length, 5);
  assert.deepEqual(Object.fromEntries(Model.REGIONS.map(r => [r,countries.filter(c => c.region === r).length])), { Africa:12, Americas:11, Asia:11, Europe:35, Oceania:1 });
  assert.equal(Model.findCountry(countries, 'CZE').banYear, 2025);
  assert.equal(Model.findCountry(countries, 'CZE').effectiveDate, '2026-01-01');
});

test('search handles case, accents, partial words, names, aliases and codes without inventing unlisted countries', () => {
  assert.deepEqual(Model.searchCountries(countries, 'sW').map(c => c.name).sort(), ['Sweden','Switzerland']);
  for (const [query,id] of Object.entries({ 'Cábo Vérde':'CPV', 'Cape Verde':'CPV', Czechia:'CZE', Laos:'LAO', 'South Korea':'KOR', 'Republic of Korea':'KOR', swe:'SWE', NZ:'NZL' })) {
    assert(Model.searchCountries(countries, query).some(c => c.id === id));
    assert.equal(Model.findCountry(countries, query).id, id);
  }
  assert.equal(Model.searchCountries(countries, 'DR Congo').length, 0);
  assert.equal(Model.searchCountries(countries, 'not-a-country').length, 0);
  assert.equal(Model.searchCountries(countries, '   ').length, 70);
  assert.equal(Model.findCountry(countries, 'unknown'), null);
  assert.equal(Model.findCountry(countries, ''), null);
});

test('sorting is deterministic, combines with filtering and leaves the source array unchanged', () => {
  const before = countries.map(c => c.id);
  const byYear = Model.sortCountries(countries, 'year');
  assert.equal(byYear[0].id, 'SWE');
  for (let i=1; i<byYear.length; i++) assert(byYear[i].banYear >= byYear[i-1].banYear);
  const alpha = Model.sortCountries(countries, 'name');
  assert.equal(alpha[0].name, 'Albania');
  assert.equal(alpha.at(-1).name, 'Zambia');
  const region = Model.sortCountries(countries, 'region');
  assert.equal(region[0].region, 'Africa');
  assert.equal(region.at(-1).region, 'Oceania');
  assert.deepEqual(Model.sortCountries(Model.searchCountries(countries, 'sw'), 'name').map(c=>c.name), ['Sweden','Switzerland']);
  assert.deepEqual(countries.map(c => c.id), before);
});

test('all statistics are derived from individual years and missing decades retain a zero', () => {
  const groups = Model.groupByDecade(countries);
  assert.deepEqual(groups.map(g => g.count), [1,3,4,20,30,12]);
  assert.equal(groups.reduce((sum,g) => sum+g.count,0), 70);
  const sample = [{...countries[0],banYear:1979},{...countries[1],banYear:2000}];
  assert.deepEqual(Model.groupByDecade(sample).map(g => g.count), [1,0,0,1]);
  assert.equal(Model.summarize(sample).total, 2);
  assert.deepEqual(Model.summarize([]).decades, []);
  assert.equal(Model.summarize(countries).mostDecades[0].label, '2010s');
  assert.equal(Model.summarize(countries).firstCountries[0].id, 'SWE');
});

test('same-year records share a rank; ordinals handle teens correctly', () => {
  const bulgaria = Model.findCountry(countries,'BGR');
  assert.deepEqual(Model.rankByYear(countries, bulgaria), {position:9,tied:3});
  assert.equal(Model.rankByYear(countries,Model.findCountry(countries,'DEU')).position, 9);
  assert.deepEqual([1,2,3,11,12,13,21,111].map(Model.ordinal), ['1st','2nd','3rd','11th','12th','13th','21st','111th']);
});

test('invalid data is rejected before enabling the page controls', () => {
  for (const change of [d=>d.countries.push(d.countries[0]), d=>d.countries[0].banYear=9999, d=>d.countries[0].region='Imaginary', d=>d.countries[0].sourceUrl='javascript:alert(1)', d=>d.countries[0].flag='../outside.svg', d=>d.countries=[]]) {
    const copy = structuredClone(dataset);
    change(copy);
    assert.throws(()=>Model.validateDataset(copy));
  }
});
