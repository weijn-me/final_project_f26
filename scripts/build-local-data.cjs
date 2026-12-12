/* Generated preview files let classic scripts load data from file:// URLs.
 * The two JSON files remain the editable source of truth. No dependencies.
 */
const fs = require('node:fs');
const path = require('node:path');
const Model = require('../js/country-model.js');
const root = path.resolve(__dirname, '..');
const check = process.argv.includes('--check');
const resources = [
  { key:'countries', source:'data/countries.json', target:'data/local/countries.js' },
  { key:'world', source:'data/world-countries-50m.json', target:'data/local/world-countries-50m.js' }
];
let stale = false;
for (const resource of resources) {
  const data = JSON.parse(fs.readFileSync(path.join(root, resource.source), 'utf8'));
  if (resource.key === 'countries') Model.validateDataset(data);
  else if (data.type !== 'Topology' || !data.objects?.countries) throw new Error('The world topology is invalid.');
  const serialized = JSON.stringify(data).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const output = `/* Generated from ${resource.source} by scripts/build-local-data.cjs. Do not edit. */\n`
    + 'globalThis.DashboardLocalData = globalThis.DashboardLocalData || {};\n'
    + `globalThis.DashboardLocalData.${resource.key} = ${serialized};\n`;
  const target = path.join(root, resource.target);
  if (check) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== output) { console.error(`Out of date: ${resource.target}`); stale = true; }
  } else {
    fs.mkdirSync(path.dirname(target), { recursive:true });
    fs.writeFileSync(target, output, 'utf8');
    console.log(`Updated ${resource.target}`);
  }
}
if (stale) { console.error('Run node scripts/build-local-data.cjs to refresh direct-file previews.'); process.exitCode = 1; }
else if (check) console.log('Local preview data matches both source JSON files.');
