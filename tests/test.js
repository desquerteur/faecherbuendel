// Rauchtest für die Vorlage: node tests/test.js
// Prüft im echten Browser (Playwright/Chromium): Startseite, Training mit Auswahlantworten,
// Antwortstufen je Wertung, Schema-Übungen, Lernstand kopieren und einfügen, eigene Einstellungen.
const { chromium } = require('playwright');
const path = require('path');
const BASE = 'file://' + path.resolve(__dirname, '..', 'index.html');
const fehler = []; let n = 0;
function check(bed, text) { n++; if (!bed) fehler.push(text); }

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => fehler.push('Seitenfehler: ' + e.message));
  await page.goto(BASE + '#start');
  await page.waitForSelector('.kachel');
  const faecher = await page.$$eval('.kachel h3', h => h.map(x => x.textContent));
  check(faecher.length >= 1, 'kein Fach gefunden');

  // Einstellungen greifen: Rang-Name aus daten/einstellungen.js
  const info = await page.textContent('.kachel');
  const rangName = await page.evaluate(() => (FB.einstellungen.raenge || [])[1][1]);
  check(info.includes(rangName), 'Rang aus den Einstellungen wird nicht angezeigt');

  // Training je Antwortstufe: Anzahl der Optionen stimmt
  const ERW = [[1000, 3], [1150, 4], [1350, 4], [1550, 4], [1750, 5]];
  for (const [r, opt] of ERW) {
    await page.evaluate(r => {
      const s = JSON.parse(localStorage.getItem('faecherbuendel.v1') || '{}');
      s.wertung = { alle: { r, n: 60, best: r } }; s.bereich = 'alle';
      localStorage.setItem('faecherbuendel.v1', JSON.stringify(s));
    }, r);
    await page.reload(); await page.waitForSelector('.kachel');
    await page.click('[data-aktion="training"]');
    await page.waitForSelector('[data-option]');
    const k = await page.$$eval('[data-option]', b => b.length);
    check(k === opt, `Wertung ${r}: ${k} statt ${opt} Antworten`);
    const texte = await page.$$eval('[data-option] span', s => s.map(x => x.textContent));
    texte.forEach(t => check(/[.!?“]$/.test(t.trim()) || /[.!?]$/.test(t.trim()), `kein ganzer Satz: ${t}`));
    await page.click('[data-option]');
    await page.waitForSelector('.rueckmeldung, .ergebnis, [data-aktion="weiter"]');
    await page.goto(BASE + '#start'); await page.waitForSelector('.kachel');
  }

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
  await page.goto(BASE + '#start'); await page.waitForSelector('.kachel');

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

  // Lernstand kopieren und wieder einfügen
  await page.goto(BASE + '#daten'); await page.waitForSelector('#sicherung');
  await page.click('[data-aktion="stand-kopieren"]');
  const stand = await page.inputValue('#standtext');
  check(stand.includes('"wertung"'), 'Lernstand-Export enthält keine Wertung');
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await page.waitForSelector('#sicherung');
  await page.click('[data-aktion="stand-einfuegen"]');
  await page.fill('#standeingabe', stand);
  await page.click('[data-aktion="stand-uebernehmen"]');
  await page.click('button:has-text("Ersetzen")');
  const zurueck = await page.evaluate(() => JSON.parse(localStorage.getItem('faecherbuendel.v1') || '{}'));
  check(zurueck.wertung && zurueck.wertung.alle, 'Lernstand-Import hat die Wertung verloren');
  if (schemaId) check(zurueck.schemata && zurueck.schemata[schemaId], 'Lernstand-Import hat die Schema-Sterne verloren');

  await browser.close();
  console.log(n + ' Prüfungen, ' + fehler.length + ' Fehler');
  fehler.forEach(f => console.log('  ✗ ' + f));
  process.exit(fehler.length ? 1 : 0);
})();
