// Smoke test without a server: node tests/test.js
// Opens index.html as a file (Playwright/Chromium): home, subjects, training with answer levels per rating,
// M key switching, schema exercises, progress backup/restore, custom names from daten/einstellungen.js,
// and the hints that material / Obsidian need the local server.
const { chromium } = require('playwright');
const path = require('path');
const BASE = require('url').pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const fehler = []; let n = 0;
function check(bed, text) { n++; if (!bed) fehler.push(text); }

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => fehler.push('Seitenfehler: ' + e.message));
  await page.goto(BASE + '#start');
  await page.waitForSelector('.fach-mini');
  const faecher = await page.$$eval('.fach-mini b', h => h.map(x => x.textContent));
  check(faecher.length >= 1, 'kein Fach gefunden');
  check(await page.$('.hauptnav a[data-nav="start"][aria-current="page"]') !== null, 'Navigation markiert Home nicht');
  check((await page.textContent('#kopf-status')).includes('XP'), 'Kopfzeile zeigt keine XP');

  // Einstellungen greifen: Rang-Name aus daten/einstellungen.js
  const rangName = await page.evaluate(() => (FB.einstellungen.raenge || [])[1][1]);
  check((await page.textContent('.modi')).includes(rangName), 'Rang aus den Einstellungen wird nicht angezeigt');

  // Fächer-Seite und Fachseite: Farbe, Tabs, Hinweis auf den lokalen Server
  await page.goto(BASE + '#faecher'); await page.waitForSelector('.fach-kachel');
  check((await page.textContent('main')).includes('lokalen Server'), 'Ohne Server fehlt der Hinweis auf Start-Faecherbuendel.cmd');
  const fachId = await page.evaluate(() => FB.faecher[0].id);
  await page.goto(BASE + '#fach-' + fachId); await page.waitForSelector('.fach-banner');
  check((await page.$$eval('.tabs a', a => a.length)) === 5, 'Fachseite hat nicht fünf Tabs');
  const farbe = await page.$eval('.fach-banner', el => getComputedStyle(el).getPropertyValue('--fachfarbe').trim());
  check(farbe.length > 3, 'Fachfarbe fehlt auf dem Banner');

  // Training je Antwortstufe: Anzahl der Optionen stimmt
  const ERW = [[1000, 3], [1150, 4], [1350, 4], [1550, 4], [1750, 5]];
  for (const [r, opt] of ERW) {
    await page.evaluate(r => {
      const s = JSON.parse(localStorage.getItem('faecherbuendel.v1') || '{}');
      s.wertung = { alle: { r, n: 60, best: r } }; s.bereich = 'alle';
      localStorage.setItem('faecherbuendel.v1', JSON.stringify(s));
    }, r);
    await page.goto(BASE + '#start'); await page.reload(); await page.waitForSelector('.fach-mini');
    await page.click('[data-aktion="training"]');
    await page.waitForSelector('[data-option]');
    const k = await page.$$eval('[data-option]', b => b.length);
    check(k === opt, `Wertung ${r}: ${k} statt ${opt} Antworten`);
    const texte = await page.$$eval('[data-option] span', s => s.map(x => x.textContent));
    texte.forEach(t => check(/[.!?“]$/.test(t.trim()), `kein ganzer Satz: ${t}`));
    await page.click('[data-option]');
    await page.waitForSelector('.rueckmeldung');
    await page.goto(BASE + '#start'); await page.waitForSelector('.fach-mini');
  }
  // XP after a correct answer
  const xp = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('faecherbuendel.v1')).xp).reduce((a, b) => a + b, 0));
  check(xp >= 0, 'XP-Zähler fehlt im Lernstand');

  // Training: M wechselt sofort zwischen Auswahl und Karteikarte, bei derselben Frage
  await page.click('[data-aktion="training"]');
  await page.waitForSelector('[data-option]');
  const frageVorher = await page.textContent('.frage');
  await page.keyboard.press('m');
  await page.waitForSelector('#eigene');
  check((await page.textContent('.frage')) === frageVorher, 'M-Taste hat die Frage gewechselt');
  await page.keyboard.press('m');
  await page.waitForSelector('[data-option]');
  check((await page.textContent('.frage')) === frageVorher, 'M-Taste zurück hat die Frage gewechselt');
  const form = await page.evaluate(() => JSON.parse(localStorage.getItem('faecherbuendel.v1')).antwortform);
  check(form === 'auswahl', 'Antwortform wird nicht gemerkt');

  // Probetest ohne Server: Fragen aus den Beispielfächern, Uhr läuft, Abgabe gibt eine Note
  await page.goto(BASE + '#tests'); await page.waitForSelector('#test-setup');
  await page.click('[data-aktion="test-anzahl"][data-n="5"]'); await page.click('[data-aktion="test-form"][data-form="mc"]');
  await page.click('[data-aktion="probetest-start"]'); await page.waitForSelector('.test-uhr');
  for (let i = 0; i < 5; i++) { await page.click('[data-option]'); }
  await page.waitForSelector('[data-aktion="test-abgeben"]'); await page.click('[data-aktion="test-abgeben"]');
  await page.waitForSelector('.schulnote');
  check(/^[1-5]$/.test((await page.textContent('.schulnote')).trim()), 'Probetest zeigt keine Schulnote');
  await page.goto(BASE + '#tests'); await page.waitForSelector('#test-setup');
  check((await page.$$eval('.verlauf tr', r => r.length)) >= 2, 'Probetest fehlt in der Liste');

  // Schema: alle drei Übungen einmal durchspielen (nur wenn ein Fach Schemata hat)
  const schemaId = await page.evaluate(() => { for (const f of FB.faecher) if ((f.schemata || []).length) return f.schemata[0].id; return null; });
  for (const art of schemaId ? ['einordnen', 'wortlaut', 'fall'] : []) {
    await page.goto(BASE + '#' + art + '-' + schemaId);
    await page.waitForSelector('[data-option]');
    for (let i = 0; i < 20; i++) {
      if (!(await page.$('[data-option]'))) break;
      await page.click('[data-option]');
      await page.click('[data-aktion="schema-weiter"]');
      if (await page.$('[data-aktion="schema-nochmal"]')) break;
    }
    check(!!(await page.$('[data-aktion="schema-nochmal"]')), 'Schema-Übung ' + art + ' endet nicht');
  }
  if (schemaId) {
    await page.goto(BASE + '#ansehen-' + schemaId);
    await page.waitForSelector('.aufbau');
    check(/Aufbau/.test(await page.textContent('main')), 'Schema ansehen zeigt keinen Aufbau');
  }

  // Obsidian ohne Server: Hinweis statt Fehler
  await page.goto(BASE + '#obsidian'); await page.waitForSelector('h1');
  check((await page.textContent('main')).includes('lokalen Server'), 'Obsidian ohne Server zeigt keinen Hinweis');

  // Lernstand kopieren und wieder einfügen
  await page.goto(BASE + '#daten'); await page.waitForSelector('#sicherung');
  await page.click('[data-aktion="stand-kopieren"]');
  const stand = await page.inputValue('#standtext');
  check(stand.includes('"wertung"') && stand.includes('"tests"'), 'Lernstand-Export enthält Wertung und Tests nicht');
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await page.waitForSelector('#sicherung');
  await page.click('[data-aktion="stand-einfuegen"]');
  await page.fill('#standeingabe', stand);
  await page.click('[data-aktion="stand-uebernehmen"]');
  await page.click('button:has-text("Ersetzen")');
  const zurueck = await page.evaluate(() => JSON.parse(localStorage.getItem('faecherbuendel.v1') || '{}'));
  check(zurueck.wertung && zurueck.wertung.alle, 'Lernstand-Import hat die Wertung verloren');
  check(zurueck.tests && zurueck.tests.length === 1, 'Lernstand-Import hat den Probetest verloren');
  if (schemaId) check(zurueck.schemata && zurueck.schemata[schemaId], 'Lernstand-Import hat die Schema-Sterne verloren');

  // Einstellungen: Farbschema und Tagesziel
  await page.goto(BASE + '#einstellungen'); await page.waitForSelector('#einst-theme');
  await page.selectOption('#einst-theme', 'dark');
  check((await page.getAttribute('html', 'data-theme')) === 'dark', 'Dunkles Farbschema wird nicht gesetzt');
  await page.selectOption('#einst-tagesziel', '100');
  check((await page.textContent('#kopf-status')).includes('/ 100'), 'Tagesziel wird in der Kopfzeile nicht übernommen');
  check(!(await page.locator('#settings-online').isVisible()), 'Offline-Fassung zeigt Server-Einstellungen');

  await browser.close();
  console.log(n + ' Prüfungen, ' + fehler.length + ' Fehler');
  fehler.forEach(f => console.log('  ✗ ' + f));
  process.exit(fehler.length ? 1 : 0);
})();
