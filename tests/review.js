// Isolated Chromium profile, public examples only. Optional REVIEW_SCREENSHOTS directory.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const base = require('node:url').pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ timezoneId: 'Europe/Vienna', viewport: { width: 1160, height: 820 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    const act = name => page.locator('[data-aktion="' + name + '"]');
    const home = async () => { await page.goto(base + '#start'); await page.waitForSelector('.held-karte'); };
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('faecherbuendel.v1')));
    const shot = async name => {
      if (process.env.REVIEW_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.REVIEW_SCREENSHOTS, 'review-' + name + '.png') });
    };
    async function restore(data) {
      await page.goto(base + '#daten');
      await act('stand-einfuegen').click();
      await page.fill('#standeingabe', JSON.stringify(data));
      await act('stand-uebernehmen').click();
      await page.getByText('Ersetzen', { exact: true }).click();
      await home();
    }
    await page.clock.setFixedTime(new Date('2027-03-27T22:59:00Z'));
    await home();
    const cards = await page.evaluate(() => FB.kern.alleKarten());
    assert.equal(await act('runde-kurz').count(), 0);
    assert(await act('runde-neu').isVisible());
    assert.deepEqual(await page.locator('.held-zahl b').allTextContents(), ['🔥 0', String(cards.length), '0']);
    const old = { version: 2, karten: {}, custom: { keep: true }, tagesziel: 90 };
    function seed(i, fields) {
      old.karten[cards[i].id] = { box: 1, zuletzt: '2027-03-20', faellig: '2027-03-27', ...fields };
    }
    for (let i = 0; i < 5; i++) seed(i, { faellig: '2027-03-2' + (i + 3) });
    seed(5, { zuletztAntwort: '2027-03-27' }); // MC today, older Leitner date
    seed(6, { faellig: '2027-03-28' });
    seed(7, { zuletzt: undefined });
    seed(8, { zuletzt: '2027-03-30' });
    seed(9, { zuletzt: '2027-02-31' });
    await restore(old);
    assert.equal((await state()).kurzrunden, undefined);
    assert.equal(await page.locator('.kurzverlauf').count(), 0);
    assert.deepEqual(await page.locator('.held-zahl b').allTextContents(), ['🔥 0', String(cards.length - 10), '9']);
    const eligible = () => page.evaluate(() => FB.kern.kurzrunde(FB.kern.alleKarten()).map(k => k.id));
    assert.deepEqual(await eligible(), cards.slice(0, 5).map(k => k.id));
    assert.match(await page.locator('#kopf-status').textContent(), /90 XP/);
    await page.reload(); await page.waitForSelector('.held-karte');
    await shot('home');
    await act('runde-kurz').click();
    assert.equal(await page.locator('.frage').textContent(), cards[0].frage);
    assert.equal(await page.locator('.antwort, [data-option]').count(), 0);
    await page.fill('#eigene', 'draft-never-saved');
    await act('runde-aufdecken').click();
    await page.click('[data-note="2"]');
    await page.keyboard.press('3'); // cannot duplicate the first rating
    await act('runde-weiter').click();
    await act('runde-muendlich').click();
    await page.click('[data-note="1"]');
    await act('runde-weiter').click();
    await act('runde-hilfe').click();
    await page.locator('[data-option]').filter({ hasText: cards[2].kurz }).click();
    await act('runde-weiter').click();
    await act('runde-weissnicht').click();
    await act('runde-weiter').click();
    await act('runde-hilfe').click();
    await page.locator('[data-option]').filter({ hasNotText: cards[4].kurz }).first().click();
    await act('runde-weiter').click();
    assert.match(await page.locator('.ergebnis-karte').innerText(), /1 von 5 ohne Hilfe/);
    await shot('result');
    const saved = await state();
    assert.equal(saved.karten[cards[1].id].faellig, '2027-03-28');
    assert.equal(saved.karten[cards[2].id].faellig, '2027-03-28');
    assert.equal(saved.karten[cards[3].id].faellig, '2027-03-27');
    assert.deepEqual(saved.kurzrunden, [{ tag: '2027-03-27', frei: 1, teilweise: 1, hilfe: 1, nicht: 2 }]);
    assert(!JSON.stringify(saved).includes('draft-never-saved'));
    assert.equal(saved.xp['2027-03-27'], 16);
    assert.deepEqual(saved.custom, old.custom);
    assert.equal(saved.tagesziel, 90);
    await home();
    assert.deepEqual(await eligible(), []);
    assert.equal(await act('runde-kurz').count(), 0);
    await act('runde-neu').click();
    await act('runde-weissnicht').click();
    await act('runde-abbrechen').click();
    assert.deepEqual((await state()).kurzrunden, saved.kurzrunden);
    await restore(saved);
    assert.deepEqual((await state()).kurzrunden, saved.kurzrunden);
    // Two minutes later, still the same UTC date; local midnight makes partial cards eligible.
    await page.clock.setFixedTime(new Date('2027-03-27T23:01:00Z'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert(await act('runde-kurz').isVisible());
    assert.deepEqual(await eligible(), [3, 4, 5, 0, 1].map(i => cards[i].id));
    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator('.kurzverlauf summary').click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.REVIEW_SCREENSHOTS) await page.locator('#toast').waitFor({ state: 'hidden', timeout: 8000 });
    await shot('mobile');
    await act('runde-kurz').click();
    await act('runde-weissnicht').click();
    await act('runde-abbrechen').click();
    assert.match(await page.locator('.ergebnis-karte').innerText(), /0 von 1 ohne Hilfe/);
    assert.match(await page.locator('.ergebnis-karte .unter').innerText(), /1 von 5 Fragen bewertet/);
    await home();
    assert.equal((await state()).kurzrunden.length, 2);
    // Another batch on the same day merges, and the next day after DST uses local time.
    await act('runde-kurz').click();
    await act('runde-weissnicht').click();
    await home();
    assert.equal((await state()).kurzrunden[0].nicht, 2);
    for (let i = 0; i < 6; i++) {
      await page.clock.setFixedTime(new Date(Date.UTC(2027, 2, 28 + i, 22, 1)));
      await page.reload(); await page.waitForSelector('.held-karte');
      await act('runde-kurz').click();
      await act('runde-weissnicht').click();
      await home();
    }
    const rows = (await state()).kurzrunden;
    assert.equal(rows.length, 7);
    assert.equal(rows[0].tag, '2027-04-03');
    assert.equal(rows[6].tag, '2027-03-28');
    await restore({ ...old, kurzrunden: [{ tag: '<img src=x>' }, null] });
    assert.equal(await page.locator('.kurzverlauf').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Home review passed: legacy restore, due only, outcomes, no drafts, XP, mobile, local midnight, DST and retention');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
