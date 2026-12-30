import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tax, household, update, validate } from './update.mjs';

const base = { schema: 1, revision: 1, unit: 'ore/kWh',
  rates: [{ year: 2027, electricityTax: 7.32, enova: 1, vatPercent: 25 }] };
const row = { year: 2028, electricityTax: 7.55, enova: 1, vatPercent: 25 };
const html = '<select id="js-rateSelectedYear"><option selected value="2028">2028</option></select>' +
  '<table><tr><td>Alminnelig sats</td><td><b>7,55 &oslash;re per kWh</b></td></tr>' +
  '<tr><td>Redusert sats</td><td>0,60 øre per kWh</td></tr></table>';

test('published data', () => validate(JSON.parse(readFileSync('rates.json', 'utf8'))));
test('selected year and units', () => {
  assert.equal(tax(html, 2028), row.electricityTax);
  assert.equal(tax(html, 2029), null);
  assert.equal(tax(html.replace('7,55 &oslash;re per kWh', '25 %'), 2028, true), 25);
  assert.equal(household('Forskrift om Energifondet. For husholdningsbruk skal påslaget utgjøre 1 øre/kWh.'), 1);
  for (const bad of [html + html, html.replace('kWh', 'MWh'), html.replace('Alminnelig', 'Lav'), html.replace('selected', '')]) {
    assert.throws(() => tax(bad, 2028));
  }
  assert.throws(() => household('1 øre/kWh'));
});
test('new full years only, with explicit review of conflicts', () => {
  assert.equal(update(base, { ...row, electricityTax: null }), base);
  assert.equal(update(base, { ...row, vatPercent: null }), base);
  const next = update(base, row);
  assert.equal(next.revision, 2);
  assert.deepEqual(next.rates, [...base.rates, row]);
  assert.equal(update(next, row), next);
  for (const invalid of [{year: 2030}, {year: 2027}, {enova: 2}, {vatPercent: 2}, {electricityTax: 100}]) {
    assert.throws(() => update(base, { ...row, ...invalid }));
  }
});
