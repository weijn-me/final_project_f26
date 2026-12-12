const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Model = require('../js/globe-model.js');
const topojson = require('../js/vendor/topojson-client-3.1.0.min.js');
const d3 = require('../js/vendor/d3-7.9.0.min.js');
const countries = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/countries.json'))).countries;
const topology = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/world-countries-50m.json')));
const features = topojson.feature(topology, topology.objects.countries).features;

test('all 70 records join exactly once, using numeric codes plus the explicit Kosovo exception', () => {
  const entries = Model.joinCountries(features, countries);
  assert.equal(entries.filter(e => e.country).length, 70);
  for (const entry of entries.filter(e => e.country && e.country.id !== 'XKX')) {
    assert.equal(String(entry.feature.id).padStart(3, '0'), entry.country.m49);
  }
  assert.equal(entries.find(e => e.country?.id === 'XKX').feature.properties.name, 'Kosovo');
  assert.equal(entries.find(e => e.feature.properties.name === 'Somaliland').country, null);
  assert.equal(entries.find(e => e.feature.id === '840').country, null);
  // Every country, including microstates, has real nonempty polygon geometry.
  assert(entries.filter(e => e.country).every(e => d3.geoArea(e.feature) > 0));
});

test('five-year bins share no boundaries and the final bin explicitly includes 2025', () => {
  for (let year = 1975; year <= 2025; year++) {
    const bin = Model.yearBin(year);
    assert(bin >= 0);
    assert.equal(Model.YEAR_BINS.filter(([lo, hi]) => year >= lo && year <= hi).length, 1);
  }
  assert.equal(Model.yearBin(1979), 0);
  assert.equal(Model.yearBin(1980), 1);
  assert.equal(Model.yearBin(2000), 5);
  assert.equal(Model.yearBin(2025), 9);
  for (const value of [1974, 2026, null, '2020', NaN, 2000.5]) assert.equal(Model.yearBin(value), -1);
});

test('missing or duplicated geometry and years outside the legend fail instead of silently miscoloring', () => {
  assert.throws(() => Model.joinCountries(features.filter(f => f.id !== '752'), countries), /Missing geography: SWE/);
  assert.throws(() => Model.joinCountries([...features, features.find(f => f.id === '752')], countries), /Duplicate geography: SWE/);
  assert.throws(() => Model.joinCountries(features, countries.map(c => c.id === 'SWE' ? {...c, banYear:2026} : c)), /Year outside/);
});
