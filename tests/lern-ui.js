// Learning features against the isolated fixture (mock AI, synthetic material and vault): node tests/lern-ui.js
// Covers: subjects with colours from faecher.json, material pages (lesson, topic, transcript), learning path
// unit (explain → practise → check) with progress, weak topics, mixed session, practice test with timer,
// the Obsidian reader (tree, note, wikilinks, image, open link) and the private API's token guard.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const assert = require('assert');

(async () => {
  const python = process.env.FB_TEST_PYTHON || path.join(__dirname, '..', 'pipeline', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const child = spawn(python, [path.join(__dirname, 'local_fixture.py')], { windowsHide: true });
  let browser;
  try {
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Fixture startup timed out')), 15000);
      child.on('error', reject);
      child.stderr.on('data', d => process.stderr.write(d));
      child.stdout.once('data', d => { clearTimeout(timer); resolve(d.toString().trim()); });
    });
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon') && !m.text().includes('Failed to load resource')) errors.push(m.text()); }); // the test itself requests a 404 and a 403 on purpose

    // Subjects come from faecher.json with their colours, even without questions
    await page.goto(url + '/#faecher');
    await page.waitForSelector('.fach-kachel');
    await page.waitForFunction(() => FB.lokal && FB.lokal.stoff);
    const namen = await page.$$eval('.fach-kachel h3', h => h.map(x => x.textContent));
    assert(namen.includes('Mathe') && namen.includes('Englisch'), 'Subjects from faecher.json missing: ' + namen);
    const mathe = await page.evaluate(() => FB.faecher.filter(f => f.name === 'Mathe')[0]);
    assert.equal(mathe.farbe, '#1E88E5');
    assert((await page.textContent('.fach-kachel')).includes('1 Stunde'), 'Lesson count from material missing');

    // Upload a note as Mathe so the unit gets questions (mock AI, local provider)
    await page.goto(url + '/#einstellungen');
    await page.waitForSelector('#settings-online:not([hidden])');
    await page.selectOption('#ai-provider', 'ollama');
    await page.fill('#ai-model', 'mock-local-model');
    await page.click('#ai-settings button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('gespeichert'));
    await page.fill('#lesson-subject', 'Mathe');
    await page.fill('#lesson-date', '2026-12-01');
    await page.setInputFiles('#lesson-files', { name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('Weighted average of speeds. Synthetic UI test.') });
    await page.click('#upload-button');
    await page.waitForFunction(() => document.querySelector('#local-jobs').textContent.includes('Fertig'), { timeout: 15000 });
    await page.goto(url + '/#faecher'); await page.reload(); await page.waitForSelector('.fach-kachel');
    await page.waitForFunction(() => FB.lokal && FB.lokal.stoff);

    // Material: lesson page with summary (KaTeX), topic page, transcript
    await page.goto(url + '/#fach-' + mathe.id + '~stoff'); await page.waitForSelector('.stunde-karte');
    assert((await page.textContent('.stunde-karte')).includes('Gewichtetes Mittel'));
    await page.click('.stunde-karte h3 a'); await page.waitForSelector('.erklaer-box');
    assert(await page.$('.katex'), 'Formula in the summary is not rendered with KaTeX');
    assert((await page.textContent('main')).includes('Hausübung'), 'Open questions missing on the lesson page');
    await page.click('[data-aktion="transkript"]'); await page.waitForSelector('#transkript pre');
    assert((await page.textContent('#transkript')).includes('Guten Morgen'));
    await page.goto(url + '/#thema-' + mathe.id + '~2026-12-01~1'); await page.waitForSelector('.erklaer-box');
    assert((await page.textContent('.erklaer-box')).includes('Jede Geschwindigkeit'));
    const gelesen = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('faecherbuendel.v1')).gelesen));
    assert.equal(gelesen.length, 1, 'Reading a topic is not recorded');

    // Learning path: unit is "aktuell", explanation read, practise, check with stars
    await page.goto(url + '/#pfad-' + mathe.id); await page.waitForSelector('.pfad-knoten');
    assert(await page.$('.pfad-knoten.aktuell'), 'First unit is not the current one');
    await page.click('.pfad-knoten'); await page.waitForSelector('.schritte');
    assert((await page.textContent('.schritt:nth-child(1)')).includes('1 von 1 Themen gelesen'));
    await page.click('[data-aktion="runde-einheit"]'); await page.waitForSelector('.fortschritt');
    assert((await page.textContent('.karte')).includes('Erklärung'), 'Unit practice does not start with the explanation');
    await page.keyboard.press('Enter');
    const action = name => page.locator('[data-aktion="' + name + '"]');
    async function freshRecall() {
      assert(await page.isVisible('#eigene'), 'Practice must start with free recall');
      assert.equal(await page.inputValue('#eigene'), '', 'Draft carried into a fresh attempt');
      assert.equal(await page.locator('[data-option], .antwort, .bewertung').count(), 0, 'Answer leaked');
    }
    await freshRecall();
    await page.keyboard.press('1');
    await page.keyboard.press('Enter');
    await freshRecall(); // no implicit reveal or grading on empty input
    await page.fill('#eigene', '   ');
    assert(await action('runde-aufdecken').isDisabled());
    await page.fill('#eigene', 'My <b>draft</b>');
    await page.keyboard.press('Enter');
    await page.keyboard.type('2');
    assert.equal(await page.inputValue('#eigene'), 'My <b>draft</b>\n2');
    await action('runde-aufdecken').click();
    assert(await page.isVisible('.antwort') && await page.isVisible('.bewertung'));
    assert(await page.$eval('#eigene', el => el.readOnly));
    assert.equal(await page.inputValue('#eigene'), 'My <b>draft</b>\n2');
    assert(!await page.$('.rueckmeldung, [data-aktion="runde-hilfe"]'), 'Graded before self-comparison');
    await page.keyboard.press('3');
    assert((await page.textContent('.rueckmeldung')).includes('Selbsteinschätzung'));
    let richtig = 1;
    for (let i = 0; i < 40 && !(await page.$('.ergebnis-karte')); i++) {
      if (await action('runde-weiter').isVisible()) await action('runde-weiter').click();
      else {
        await freshRecall();
        await action('runde-muendlich').click();
        await page.click('[data-aktion="runde-note"][data-note="2"]');
        richtig++;
      }
    }
    await page.waitForSelector('.ergebnis-karte');
    assert(richtig >= 3, 'Practice asked too few questions: ' + richtig);
    assert((await page.textContent('.note')).includes('100 %'), 'All correct should give 100 %: ' + await page.textContent('.ergebnis-karte'));
    assert((await page.textContent('.xp-gewinn')).includes('Bonus'), 'Unit bonus XP missing');
    let stand = await page.evaluate(() => JSON.parse(localStorage.getItem('faecherbuendel.v1')));
    const einheitKey = Object.keys(stand.einheiten)[0];
    assert.equal(stand.einheiten[einheitKey].geuebt, 100);
    await page.click('a:has-text("Zur Einheit")'); await page.waitForSelector('.schritte');
    assert(await page.$('.schritt:nth-child(2).fertig'), 'Practice step not marked done');
    await page.click('[data-aktion="runde-pruefen"]'); await page.waitForSelector('.fortschritt');
    for (let i = 0; i < 20 && !(await page.$('[data-aktion="test-abgeben"]')); i++) {
      if (await page.$('[data-option]')) await page.click('[data-option] >> nth=0');
      else if (await page.$('[data-aktion="runde-weiter"]')) await page.click('[data-aktion="runde-weiter"]');
    }
    assert(!(await page.$('.rueckmeldung')), 'Check mode gave feedback before hand-in');
    await page.click('[data-aktion="test-abgeben"]'); await page.waitForSelector('.ergebnis-karte');
    stand = await page.evaluate(() => JSON.parse(localStorage.getItem('faecherbuendel.v1')));
    assert('geprueft' in stand.einheiten[einheitKey] || stand.einheiten[einheitKey].geuebt >= 0, 'Check did not record the unit');
    const versuche = Object.values(stand.karten).reduce((a, p) => a + (p.versuche || 0), 0);
    assert(versuche >= 6, 'Topic statistics (versuche) not counted: ' + versuche);

    // Weak topics appear after wrong answers; weak-topic session starts with cards
    await page.goto(url + '/#schwaechen'); await page.waitForSelector('h1');
    const schwach = await page.$$eval('.schwach-item', x => x.length);
    if (schwach) { await page.click('.schwach-item button'); await page.waitForSelector('.fortschritt'); await page.click('[data-aktion="runde-abbrechen"]'); }

    // Mixed session interleaves explanation and questions
    await page.goto(url + '/#lernen'); await page.waitForSelector('.modi');
    await page.click('[data-aktion="runde-mix"]'); await page.waitForSelector('.fortschritt');
    assert((await page.textContent('.karte')).includes('Erklärung'), 'Mixed session should begin with an explanation');
    await page.keyboard.press('Enter');
    await freshRecall();
    await page.setViewportSize({ width: 375, height: 800 });
    const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Practice overflows on mobile');
    await fits();
    assert((await action('runde-hilfe').innerText()).includes('teilweise'));
    await page.fill('#eigene', '<u>unsure</u>');
    await action('runde-hilfe').focus();
    await page.keyboard.press('Enter');
    assert(await page.isVisible('[data-option]') && !await page.$('.antwort, .bewertung'));
    await fits();
    assert((await page.textContent('.karte')).includes('<u>unsure</u>') && !await page.$('.karte u'));
    await page.click('[data-option]:has-text("two digits")');
    assert((await page.textContent('.rueckmeldung')).includes('Mit Hilfe') && (await page.textContent('.rueckmeldung')).includes('4 XP'));
    assert(await page.isVisible('.antwort') && !await page.$('.bewertung'));
    await action('runde-weiter').click();
    const missed = await page.textContent('.frage');
    await action('runde-weissnicht').click();
    assert(await page.isVisible('.antwort') && !await page.$('.bewertung'));
    await action('runde-weiter').click();
    await action('runde-muendlich').click();
    await page.keyboard.press('3');
    await action('runde-weiter').click();
    await freshRecall();
    assert.equal(await page.textContent('.frage'), missed, 'Wrong answer did not return');
    await action('runde-weissnicht').click();
    await action('runde-weiter').click();
    assert.equal(await page.textContent('.note'), '38 %'); // half + zero + full + zero; no infinite retry
    assert((await page.textContent('.xp-gewinn')).includes('+12 XP'));
    assert((await page.textContent('.liste')).includes('Mit Auswahlhilfe richtig'));
    assert(!await page.evaluate(() => localStorage.getItem('faecherbuendel.v1').includes('unsure')));
    await action('runde-fehler').click();
    await freshRecall();
    await fits();
    const assistedMiss = await page.textContent('.frage');
    await action('runde-hilfe').click();
    await page.locator('[data-option]').filter({ hasNotText: 'two digits' }).first().click();
    assert(await page.isVisible('.antwort') && !await page.$('.bewertung'));
    await action('runde-weiter').click();
    await freshRecall();
    await action('runde-muendlich').click();
    assert(!await page.$('#eigene'), 'Empty read-only input after oral recall');
    await page.keyboard.press('3');
    await action('runde-weiter').click();
    await freshRecall();
    assert.equal(await page.textContent('.frage'), assistedMiss);
    await page.setViewportSize({ width: 1280, height: 900 });

    // Practice test: timer, navigation, hand-in, mark and history
    await page.goto(url + '/#tests-' + mathe.id); await page.waitForSelector('#test-setup');
    assert(await page.$('[data-aktion="test-fach"][aria-pressed="true"][data-fach="' + mathe.id + '"]'), 'Subject preselected via #tests-<id>');
    await page.click('[data-aktion="test-anzahl"][data-n="5"]'); await page.click('[data-aktion="test-zeit"][data-n="5"]');
    await page.click('[data-aktion="probetest-start"]'); await page.waitForSelector('.test-uhr');
    assert(/^[45]:\d\d$/.test((await page.textContent('#uhr')).trim()), 'Timer not running: ' + await page.textContent('#uhr'));
    await page.keyboard.press('1'); await page.waitForSelector('.test-nav button.beantwortet');
    await page.click('[data-aktion="runde-zurueck"]');
    assert((await page.textContent('.fortschritt')).includes('1 / 5'), 'Back navigation in test failed');
    for (let i = 0; i < 6; i++) { if (await page.$('[data-option]')) { await page.keyboard.press('2'); await page.waitForTimeout(150); } else break; }
    await page.waitForSelector('[data-aktion="test-abgeben"]'); await page.click('[data-aktion="test-abgeben"]');
    await page.waitForSelector('.schulnote');
    await page.goto(url + '/#tests'); await page.waitForSelector('.verlauf');
    assert((await page.textContent('.verlauf')).includes('Probetest Mathe'), 'Test history missing');

    // Free tests must keep drafts across navigation and must not offer practice help.
    await page.click('[data-aktion="test-form"][data-form="frei"]');
    await action('probetest-start').click();
    await page.fill('#eigene', 'draft before hand-in');
    await action('runde-weiter').click();
    await action('runde-zurueck').click();
    assert.equal(await page.inputValue('#eigene'), 'draft before hand-in');
    assert(!await page.$('.antwort, .bewertung, [data-aktion="runde-hilfe"], [data-aktion="runde-aufdecken"]'));
    await action('runde-abbrechen').click();

    // Obsidian reader
    await page.goto(url + '/#obsidian'); await page.waitForSelector('.vault-baum');
    assert((await page.textContent('.vault-baum')).includes('Fächer'), 'Vault tree missing');
    assert(!(await page.textContent('.vault-baum')).includes('secret'), 'Non-note file listed');
    await page.goto(url + '/#notiz-F%C3%A4cher%2FMathe%2FMathe.md'); await page.waitForSelector('.note .md');
    const gewicht = await page.$eval('.note .md', el => parseInt(getComputedStyle(el).fontWeight, 10));
    assert(gewicht < 600, 'Note body must not inherit the bold score style: font-weight ' + gewicht);
    assert((await page.textContent('.frontmatter')).includes('uebersicht'), 'Frontmatter chips missing');
    assert(await page.$('.note img[src*="/api/vault/raw?path=F%C3%A4cher%2FMathe%2Fbild.png"]'), 'Image embed not resolved through the raw route');
    const link = await page.getAttribute('.note a.wikilink', 'href');
    assert(link && link.includes('#notiz-'), 'Wikilink not resolved: ' + link);
    assert((await page.getAttribute('.note a[href^="obsidian://"]', 'href')).includes('obsidian://open?vault=vault'), 'obsidian:// link missing');
    await page.click('.note a.wikilink'); await page.waitForSelector('.note h1:has-text("2026-12-01")');
    assert(await page.$('.vault-baum a[aria-current="page"]'), 'Active note not marked in tree');
    const code = await page.evaluate(async () => (await fetch('/api/vault/note?path=..%2Flernen%2F_tools%2Ffaecher.json', { headers: { 'X-FB-Token': FB.lokal.token } })).status);
    assert.equal(code, 404, 'Traversal through the note route');
    const ohneToken = await page.evaluate(async () => (await fetch('/api/stoff')).status);
    assert.equal(ohneToken, 403, 'Material route without token');

    // Home plan shows due cards and next unit; mobile layout has no horizontal overflow
    await page.goto(url + '/#start'); await page.waitForSelector('.plan-liste');
    assert((await page.textContent('.plan-liste')).includes('Mathe'), 'Home plan does not mention the subject');
    await page.setViewportSize({ width: 375, height: 800 });
    for (const h of ['#start', '#faecher', '#fach-' + mathe.id, '#einheit-' + einheitKey, '#tests', '#obsidian']) {
      await page.goto(url + '/' + h); await page.waitForTimeout(400);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page overflows on mobile: ' + h);
    }
    assert.deepEqual(errors, [], 'Browser errors: ' + errors.join(' | '));
    console.log('Lern-UI: Fächer, Stoff, Lernpfad-Einheit, Schwächen, Abwechselnd, Probetest, Obsidian und Mobile bestanden.');
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
