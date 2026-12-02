// Settings and upload regression against the isolated fixture (mock AI, no credentials, no paid calls): node tests/local-ui.js
// Covers the settings page: provider save/discover/test, install with consent, cancel/retry, readiness, upload of a note,
// result reading without HTML injection, folder picker and directory drop with exclusions, secrets never reaching the
// browser, provider switch, unsaved warning, dark/mobile layout, and the offline file:// fallback.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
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
    page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
    const saved = () => page.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('gespeichert'));
    await page.goto(url + '/#einstellungen');
    await page.waitForSelector('#settings-online:not([hidden])');
    assert(await page.locator('#einstellungen-seite').isVisible() && !(await page.locator('#app').isVisible()), 'Settings page replaces the app view');
    assert(await page.$('.hauptnav a[data-nav="einstellungen"][aria-current="page"]'), 'Navigation does not mark settings');
    await page.selectOption('#ai-provider', 'ollama');
    await page.fill('#ai-model', 'mock-local-model');
    await page.click('#ai-settings button[type=submit]'); await saved();
    await page.click('#discover-models');
    await page.waitForSelector('#ai-models option', { state: 'attached' });
    assert.equal(await page.locator('#ai-models option').count(), 2);
    await page.click('#test-connection');
    await page.waitForFunction(() => document.querySelector('#connection-status').textContent.startsWith('Verbunden'));
    assert((await page.textContent('#component-status')).includes('Fehlt'));
    await page.check('#download-consent');
    await page.click('#setup-install');
    await page.click('#setup-cancel');
    await page.waitForFunction(() => document.querySelector('#setup-status').textContent.startsWith('Abgebrochen'));
    await page.click('#setup-retry');
    await page.waitForFunction(() => document.querySelector('#setup-status').textContent.startsWith('Fertig'));
    await page.click('#setup-test');
    await page.waitForFunction(() => document.querySelector('#settings-readiness').textContent === 'Bereit');
    assert.equal(await page.textContent('#setup-badge'), 'Bereit');

    // Upload a note: preview first, processing only on click; result is text, never HTML
    await page.fill('#lesson-subject', 'Mock DIC');
    await page.setInputFiles('#lesson-files', { name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('Binary numbers have two digits: zero and one. This is only a synthetic UI test.') });
    assert((await page.textContent('#import-summary')).startsWith('1 gewählt'));
    await page.click('#upload-button');
    await page.waitForFunction(() => document.querySelector('#local-jobs').textContent.includes('Fertig'), { timeout: 15000 });
    await page.click('#local-jobs button:has-text("Zusammenfassung")');
    await page.waitForFunction(() => document.querySelector('#local-result').textContent.includes('Mock lesson'));
    assert((await page.textContent('#local-result')).includes('<img'));
    assert.equal(await page.locator('#local-result img').count(), 0);
    await page.click('#local-jobs a:has-text("Fragen neu laden")');
    await page.waitForSelector('.fach-kachel');
    assert((await page.textContent('main')).includes('Mock DIC'), 'Uploaded subject missing after reload');
    // Quiz shortcuts do not fire inside settings fields
    await page.goto(url + '/#start'); await page.waitForSelector('.held-karte');
    await page.click('[data-aktion="training"]'); await page.waitForSelector('[data-option]');
    await page.keyboard.press('m'); await page.waitForSelector('#eigene');
    await page.keyboard.press('m'); await page.waitForSelector('[data-option]');

    // Drop a file: previewed, not processed until the button
    await page.goto(url + '/#einstellungen'); await page.waitForSelector('#settings-online:not([hidden])');
    await page.fill('#lesson-subject', 'Drop test');
    await page.locator('#lesson-drop').evaluate(el => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['A synthetic lesson note about binary numbers and how they represent values.'], 'dropped.md', { type: 'text/markdown' }));
      el.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }));
    });
    await page.waitForFunction(() => document.querySelector('#import-files').textContent.includes('dropped.md'));
    assert(!(await page.textContent('#local-jobs')).includes('Drop test'), 'Drop processed without explicit action');
    await page.click('#upload-button');
    await page.waitForFunction(() => document.querySelector('#local-jobs').textContent.includes('Drop test'));
    // Native directory picker: nesting, duplicate basenames, hidden/credential exclusions; selection never uploads
    const folderTemp = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-folder-ui-'));
    try {
      const root = path.join(folderTemp, 'Course');
      for (const sub of ['Week1', 'Week2', 'Empty', '.hidden']) fs.mkdirSync(path.join(root, sub), { recursive: true });
      for (const name of ['Week1/notes.md', 'Week2/notes.md', '.hidden/private.md', 'credentials.txt', 'run.exe']) fs.writeFileSync(path.join(root, name), 'This is synthetic lesson text about binary numbers and digits.');
      let uploads = 0;
      const countUpload = request => { if (request.url().endsWith('/api/upload')) uploads++; };
      page.on('request', countUpload);
      await page.setInputFiles('#lesson-folder', root);
      await page.waitForFunction(() => document.querySelector('#import-summary').textContent.startsWith('2 gewählt'));
      assert.equal(await page.locator('#import-skipped li').count(), 3);
      assert((await page.textContent('#import-files')).includes('Course/Week1/notes.md'));
      assert((await page.textContent('#import-files')).includes('gleicher Dateiname'));
      assert.equal(uploads, 0, 'Folder selection uploaded without action');
      await page.fill('#lesson-subject', 'Nested folder');
      await page.click('#upload-button');
      await page.waitForFunction(() => document.querySelector('#import-summary').textContent.startsWith('0 gewählt'));
      await page.waitForFunction(() => document.querySelector('#local-status').textContent.startsWith('2 Dateien') && !document.querySelector('#import-clear').disabled);
      assert.equal(uploads, 2);
      assert((await page.textContent('#local-jobs')).includes('Course/Week2/notes.md'));
      page.off('request', countUpload);
      // Directory-entry drop: readEntries until empty, empty folders reported
      await page.locator('#lesson-drop').evaluate(el => {
        const file = name => ({ name, isFile: true, isDirectory: false, file: resolve => resolve(new File(['Synthetic binary lesson notes for the folder drop test.'], name)) });
        const directory = (name, batches) => ({ name, isDirectory: true, isFile: false, createReader: () => { let i = 0; return { readEntries: resolve => resolve(batches[i++] || []) }; } });
        const root = directory('Dropped', [[file('one.md'), directory('Empty', [[]])], [directory('Sub', [[file('one.md')]])], []]);
        const event = new Event('drop', { bubbles: true });
        Object.defineProperty(event, 'dataTransfer', { value: { items: [{ kind: 'file', webkitGetAsEntry: () => root }], files: [] } });
        el.dispatchEvent(event);
      });
      await page.waitForFunction(() => document.querySelector('#import-summary').textContent.startsWith('2 gewählt'));
      assert((await page.textContent('#import-files')).includes('Dropped/Sub/one.md'));
      assert((await page.textContent('#import-skipped')).includes('Leerer Ordner'));
      await page.click('#import-clear');
      assert(await page.locator('#upload-button').isDisabled());
      await page.locator('#lesson-drop').evaluate(el => {
        const event = new Event('drop', { bubbles: true });
        Object.defineProperty(event, 'dataTransfer', { value: { items: [{ kind: 'file' }], files: [new File(['fallback lesson notes'], 'fallback.md')] } });
        el.dispatchEvent(event);
      });
      await page.waitForFunction(() => document.querySelector('#import-summary').textContent.startsWith('1 gewählt'));
      assert((await page.textContent('#import-skipped')).includes('Ordner-Ablegen geht'));
      await page.click('#import-clear');
      await page.setViewportSize({ width: 375, height: 900 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Settings page overflows on mobile');
      await page.setViewportSize({ width: 1280, height: 900 });
    } finally {
      fs.rmSync(folderTemp, { recursive: true, force: true });
    }

    // Secrets never reach the browser; provider switch; unsaved warning; failed connection
    await page.reload(); await page.waitForSelector('#settings-online:not([hidden])');
    assert.equal(await page.inputValue('#ai-model'), 'mock-local-model');
    await page.selectOption('#ai-provider', 'openai');
    await page.fill('#ai-model', 'mock-api-model');
    await page.fill('#ai-key', 'synthetic-ui-secret');
    await page.click('#ai-settings button[type=submit]'); await saved();
    assert.equal(await page.inputValue('#ai-key'), '');
    assert((await page.getAttribute('#ai-key', 'placeholder')).includes('Lokal gespeichert'));
    assert(!(await page.content()).includes('synthetic-ui-secret'));
    assert(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('synthetic-ui-secret'));
    await page.selectOption('#ai-provider', 'ollama');
    await page.fill('#ai-model', 'fail-model');
    await page.click('#ai-settings button[type=submit]'); await saved();
    await page.click('#test-connection');
    await page.waitForFunction(() => document.querySelector('#connection-status').textContent.startsWith('Fehlgeschlagen'));
    await page.fill('#ai-model', 'mock-local-model');
    await page.click('#ai-settings button[type=submit]'); await saved();
    await page.click('#setup-retry');
    await page.waitForFunction(() => document.querySelector('#connection-status').textContent.startsWith('Verbunden'));
    await page.selectOption('#ai-provider', 'chatgpt');
    assert(await page.locator('#settings-unsaved').isVisible(), 'Unsaved provider warning missing');
    assert(await page.locator('#oauth-select').isDisabled(), 'Empty account switch enabled');
    assert(await page.locator('#oauth-connect').isVisible(), 'Official sign-in entry missing');
    const artifacts = path.join(os.homedir(), '.faecherbuendel', 'test-artifacts');
    fs.mkdirSync(artifacts, { recursive: true });
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: width === 375 ? 'dark' : 'light' });
      await page.screenshot({ path: path.join(artifacts, 'settings-' + width + '.png') });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page overflows at ' + width);
    }
    assert.deepEqual(errors, [], 'Browser errors: ' + errors.join(' | '));
    await page.goto(require('url').pathToFileURL(path.join(__dirname, '..', 'index.html')).href + '#einstellungen');
    await page.waitForSelector('#settings-offline:not([hidden])');
    assert(!(await page.locator('#settings-online').isVisible()), 'Offline app exposes broken local controls');
    console.log('Local UI: Einstellungen, Verbindung, Installation, Upload, Ordner-Import, Geheimnisse, Layout und Offline-Fassung bestanden. Nur Mock-KI.');
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
