import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&(?:nbsp|#160);/gi, ' ')
  .replace(/&(?:oslash|#248|#x[fF]8);/gi, 'ø').replace(/\s+/g, ' ').trim();

export function tax(html, year, vat = false) {
  // A request for a future year can return HTTP 200 with the current year selected.
  const selector = html.match(/<select\b[^>]*\bid="js-rateSelectedYear"[^>]*>([\s\S]*?)<\/select>/i);
  assert(selector, 'Missing year selector');
  const selected = [...selector[1].matchAll(/<option\b([^>]*)>(.*?)<\/option>/gi)]
    .filter(m => /\bselected\b/i.test(m[1]));
  assert.equal(selected.length, 1, 'Missing or ambiguous selected year');
  const printed = Number(text(selected[0][2]));
  assert.equal(Number(selected[0][1].match(/\bvalue="(\d{4})"/i)?.[1]), printed, 'Year mismatch');
  assert(printed >= 2025 && printed <= year, 'Unexpected selected year');
  if (printed !== year) return null;
  const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row =>
    [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => text(c[1])))
    .filter(cells => /^alminnelig sats\b/i.test(cells[0]));
  assert.equal(rows.length, 1, 'Multiple periods or missing ordinary rate');
  assert.equal(rows[0].length, 2);
  assert.match(rows[0][0], /^alminnelig sats$/i);
  const match = rows[0][1].match(vat ? /^(\d{1,2}(?:,\d{1,2})?)\s*%$/ : /^(\d{1,2}(?:,\d{1,3})?) øre (?:per |\/)kWh$/i);
  assert(match, 'Unrecognized amount or unit');
  return Number(match[1].replace(',', '.'));
}

export function household(html) {
  const body = text(html);
  assert(body.includes('Forskrift om Energifondet'), 'Unknown regulation');
  const found = [...body.matchAll(/For husholdningsbruk skal påslaget utgjøre (\d+(?:,\d+)?) øre\/kWh\./gi)];
  assert.equal(found.length, 1, 'Missing or ambiguous household levy');
  return Number(found[0][1].replace(',', '.'));
}

export function validate(feed) {
  assert.equal(feed.schema, 1);
  assert.equal(feed.unit, 'ore/kWh');
  assert(Number.isSafeInteger(feed.revision) && feed.revision >= 1);
  assert(Array.isArray(feed.rates) && feed.rates.length > 0 && feed.rates.length <= 64);
  feed.rates.forEach(({ year, electricityTax, enova, vatPercent }, i) => {
    assert.equal(year, 2027 + i, 'Rates must be consecutive');
    assert(Number.isFinite(electricityTax) && electricityTax > 0 && electricityTax <= 50);
    assert(Number.isFinite(enova) && enova > 0 && enova <= 10);
    assert(Number.isFinite(vatPercent) && vatPercent >= 10 && vatPercent <= 35);
  });
}

export function update(feed, row) {
  validate(feed);
  const { year, electricityTax, enova, vatPercent } = row;
  if (electricityTax === null || vatPercent === null || year < 2027) return feed;
  const prior = feed.rates.find(r => r.year === year);
  if (prior) {
    assert.deepEqual(prior, row, 'Changed published rate. Check the effective date before revising the feed.');
    return feed;
  }
  const result = { ...feed, revision: feed.revision + 1, rates: [...feed.rates, row] };
  validate(result);
  const last = feed.rates.at(-1);
  assert(Math.abs(last.electricityTax - electricityTax) <= 5 && Math.abs(last.vatPercent - vatPercent) <= 3,
    'Large change needs review');
  // The regulation describes the current levy without a rate year.
  assert.equal(enova, last.enova, 'Changed Enova levy needs review of its effective date');
  return result;
}

async function get(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { 'User-Agent': 'pg-avgifter/1.0 (+https://github.com/5olvik/pg-avgifter)' } });
  assert(response.ok, 'Source unavailable, HTTP ' + response.status);
  const html = await response.text();
  assert(html.length < 500000, 'Unexpected response size');
  return html;
}

async function main() {
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Oslo' }).format(new Date());
  const year = Number(date.slice(0, 4));
  const source = await readFile('rates.json', 'utf8');
  let feed = JSON.parse(source);
  validate(feed);
  const enova = household(await get('https://lovdata.no/dokument/SF/forskrift/2001-12-10-1377'));
  assert.equal(feed.rates.at(-1).enova, enova, 'Check the effective date for the household levy');
  const checks = { month: date.slice(0, 7), enova, years: [] };
  for (const y of [year, year + 1]) {
    const base = 'https://www.skatteetaten.no/satser/';
    const electricityTax = tax(await get(base + 'elektrisk-kraft/?year=' + y), y);
    const vatPercent = tax(await get(base + 'merverdiavgift/?year=' + y), y, true);
    const row = { year: y, electricityTax, enova, vatPercent };
    console.log(row);
    if (y === year && (electricityTax === null || vatPercent === null)) {
      console.warn('::warning::Current annual table is incomplete. Retaining last verified rates.');
    }
    checks.years.push({ year: y, electricityTax, vatPercent });
    feed = update(feed, row);
  }
  const format = data => JSON.stringify(data, null, 2) + '\n';
  if (format(feed) !== source) await writeFile('rates.json', format(feed));
  // Record a monthly observation even in years with no price changes.
  await writeFile('checks.json', format(checks));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
