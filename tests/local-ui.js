// Browser integration test against an isolated, mock-AI fixture. No credentials or paid calls.
const {chromium} = require('playwright');
const {spawn} = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

(async () => {
  const python = process.env.FB_TEST_PYTHON || path.join(__dirname, '..', 'pipeline', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const child = spawn(python, [path.join(__dirname, 'local_fixture.py')], {windowsHide: true});
  let browser;
  try {
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Fixture startup timed out')), 15000);
      child.on('error', reject);
      child.stderr.on('data', d => process.stderr.write(d));
      child.stdout.once('data', d => { clearTimeout(timer); resolve(d.toString().trim()); });
    });
    browser = await chromium.launch();
    const context = await browser.newContext({viewport: {width: 1280, height: 900}});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
    await page.goto(url);
    await page.waitForSelector('#local-panel[open]');
    await page.click('#settings-open');
    await page.waitForSelector('#settings-dialog[open]');
    await page.selectOption('#ai-provider', 'ollama');
    await page.fill('#ai-model', 'mock-local-model');
    await page.click('#ai-settings button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('saved locally'));
    await page.click('#discover-models');
    await page.waitForSelector('#ai-models option', {state: 'attached'});
    assert.equal(await page.locator('#ai-models option').count(), 2);
    await page.click('#test-connection');
    await page.waitForFunction(() => document.querySelector('#connection-status').textContent.startsWith('Connected'));
    assert((await page.textContent('#component-status')).includes('Missing'));
    await page.check('#download-consent');
    await page.click('#setup-install');
    await page.click('#setup-cancel');
    await page.waitForFunction(() => document.querySelector('#setup-status').textContent.startsWith('Cancelled'));
    await page.click('#setup-retry');
    await page.waitForFunction(() => document.querySelector('#setup-status').textContent.startsWith('Done'));
    await page.click('#setup-test');
    await page.waitForFunction(() => document.querySelector('#settings-readiness').textContent === 'Ready');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'settings-open');
    await page.fill('#lesson-subject', 'Mock DIC');
    await page.setInputFiles('#lesson-files', {name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('Binary numbers have two digits: zero and one. This is only a synthetic UI test.')});
    await page.click('#upload-button');
    await page.waitForFunction(() => document.querySelector('#local-jobs').textContent.includes('Done'), {timeout: 15000});
    await page.click('#local-jobs button:has-text("Summary")');
    await page.waitForFunction(() => document.querySelector('#local-result').textContent.includes('Mock lesson'));
    assert((await page.textContent('#local-result')).includes('<img'));
    assert.equal(await page.locator('#local-result img').count(), 0);
    await page.click('#local-jobs a');
    await page.waitForSelector('.kachel');
    await page.locator('#local-panel').evaluate(el => el.open = false);
    await page.click('[data-aktion="training"]');
    await page.waitForSelector('[data-option]');
    var optionsBefore = await page.locator('[data-option]').count();
    await page.click('#settings-open');
    await page.keyboard.press('m');
    assert.equal(await page.locator('[data-option]').count(), optionsBefore, 'Quiz shortcut fired behind modal');
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      assert(await page.evaluate(() => document.querySelector('#settings-dialog').contains(document.activeElement)), 'Focus escaped modal: ' + await page.evaluate(() => document.activeElement.outerHTML.slice(0, 300)));
    }
    await page.keyboard.press('Escape');
    await page.keyboard.press('m');
    assert.equal(await page.locator('[data-option]').count(), 0);
    await page.keyboard.press('m');
    await page.waitForSelector('[data-option]');
    await page.goto(url);
    await page.waitForSelector('#local-panel');
    await page.locator('#local-panel').evaluate(el => el.open = true);
    await page.fill('#lesson-subject', 'Drop test');
    await page.locator('#lesson-drop').evaluate(el => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['A synthetic lesson note about binary numbers and how they represent values.'], 'dropped.md', {type: 'text/markdown'}));
      el.dispatchEvent(new DragEvent('drop', {bubbles: true, dataTransfer}));
    });
    await page.waitForFunction(() => document.querySelector('#import-files').textContent.includes('dropped.md'));
    assert(!(await page.textContent('#local-jobs')).includes('Drop test'), 'Drop processed without explicit action');
    await page.click('#upload-button');
    await page.waitForFunction(() => document.querySelector('#local-jobs').textContent.includes('Drop test'));
    // Native directory picker: relative nesting, mixed files, duplicate basenames,
    // and credential/hidden exclusions. Selection must never start a request.
    const folderTemp = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-folder-ui-'));
    try {
      const root = path.join(folderTemp, 'Course');
      for (const sub of ['Week1', 'Week2', 'Empty', '.hidden']) fs.mkdirSync(path.join(root, sub), {recursive: true});
      for (const name of ['Week1/notes.md', 'Week2/notes.md', '.hidden/private.md', 'credentials.txt', 'run.exe']) fs.writeFileSync(path.join(root, name), 'This is synthetic lesson text about binary numbers and digits.');
      let uploads = 0;
      const countUpload = request => { if (request.url().endsWith('/api/upload')) uploads++; };
      page.on('request', countUpload);
      await page.setInputFiles('#lesson-folder', root);
      await page.waitForFunction(() => document.querySelector('#import-summary').textContent.startsWith('2 selected'));
      assert.equal(await page.locator('#import-skipped li').count(), 3);
      assert((await page.textContent('#import-files')).includes('Course/Week1/notes.md'));
      assert((await page.textContent('#import-files')).includes('duplicate filename, stored separately'));
      assert.equal(uploads, 0, 'Folder selection uploaded without consent/action');
      await page.fill('#lesson-subject', 'Nested folder');
      await page.click('#upload-button');
      await page.waitForFunction(() => document.querySelector('#import-summary').textContent.startsWith('0 selected'));
      await page.waitForFunction(() => document.querySelector('#local-status').textContent.startsWith('2 files queued') && !document.querySelector('#import-clear').disabled);
      assert.equal(uploads, 2);
      assert((await page.textContent('#local-jobs')).includes('Course/Week2/notes.md'));
      page.off('request', countUpload);
      // Browser directory-entry drop API: readEntries must be called until empty,
      // rather than silently losing entries beyond the first browser batch.
      await page.locator('#lesson-drop').evaluate(el => {
        const file = name => ({name, isFile: true, isDirectory: false, file: resolve => resolve(new File(['Synthetic binary lesson notes for the folder drop test.'], name))});
        const directory = (name, batches) => ({name, isDirectory: true, isFile: false, createReader: () => { let i = 0; return {readEntries: resolve => resolve(batches[i++] || [])}; }});
        const root = directory('Dropped', [[file('one.md'), directory('Empty', [[]])], [directory('Sub', [[file('one.md')]])], []]);
        const event = new Event('drop', {bubbles: true});
        Object.defineProperty(event, 'dataTransfer', {value: {items: [{kind: 'file', webkitGetAsEntry: () => root}], files: []}});
        el.dispatchEvent(event);
      });
      await page.waitForFunction(() => document.querySelector('#import-summary').textContent.startsWith('2 selected'));
      assert((await page.textContent('#import-files')).includes('Dropped/Sub/one.md'));
      assert((await page.textContent('#import-skipped')).includes('Empty folder'));
      await page.click('#import-clear');
      assert(await page.locator('#upload-button').isDisabled());
      await page.locator('#lesson-drop').evaluate(el => {
        const event = new Event('drop', {bubbles: true});
        Object.defineProperty(event, 'dataTransfer', {value: {items: [{kind: 'file'}], files: [new File(['fallback lesson notes'], 'fallback.md')]}});
        el.dispatchEvent(event);
      });
      await page.waitForFunction(() => document.querySelector('#import-summary').textContent.startsWith('1 selected'));
      assert((await page.textContent('#import-skipped')).includes('Folder drop unavailable'));
      await page.click('#import-clear');
      // Empty directory drop produces actionable preview, not an empty upload.
      await page.locator('#lesson-drop').evaluate(el => {
        const event = new Event('drop', {bubbles: true});
        Object.defineProperty(event, 'dataTransfer', {value: {items: [{kind: 'file', webkitGetAsEntry: () => ({name: 'Empty', isDirectory: true, createReader: () => ({readEntries: resolve => resolve([])})})}], files: []}});
        el.dispatchEvent(event);
      });
      await page.waitForFunction(() => document.querySelector('#import-skipped').textContent.includes('Empty folder'));
      assert(await page.locator('#upload-button').isDisabled());
      // All mobile upload controls and path lists remain in the viewport.
      await page.setViewportSize({width: 375, height: 900});
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Upload page overflows');
      if (process.env.FB_AXE_MODULE) {
        const AxeBuilder = require(process.env.FB_AXE_MODULE).default;
        const audit = await new AxeBuilder({page}).include('#local-panel').analyze();
        assert.deepEqual(audit.violations.map(v => ({id: v.id, nodes: v.nodes.map(n => n.target)})), [], 'Upload accessibility audit');
      }
      await page.setViewportSize({width: 1280, height: 900});
    } finally {
      fs.rmSync(folderTemp, {recursive: true, force: true});
    }
    const artifacts = path.join(os.homedir(), '.faecherbuendel', 'test-artifacts');
    fs.mkdirSync(artifacts, {recursive: true});
    await page.screenshot({path: path.join(artifacts, 'local-desktop.png'), fullPage: true});
    await page.click('#settings-open');
    await page.fill('#ai-model', 'mock-local-model');
    await page.click('#ai-settings button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('saved locally'));
    await page.reload();
    await page.click('#settings-open');
    assert.equal(await page.inputValue('#ai-model'), 'mock-local-model');
    await page.selectOption('#ai-provider', 'openai');
    await page.fill('#ai-model', 'mock-api-model');
    await page.fill('#ai-key', 'synthetic-ui-secret');
    await page.click('#ai-settings button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('saved locally'));
    assert.equal(await page.inputValue('#ai-key'), '');
    assert((await page.getAttribute('#ai-key', 'placeholder')).includes('Saved locally'));
    assert(!(await page.content()).includes('synthetic-ui-secret'));
    assert(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('synthetic-ui-secret'));
    await page.selectOption('#ai-provider', 'ollama');
    await page.fill('#ai-model', 'fail-model');
    await page.click('#ai-settings button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('saved locally'));
    await page.click('#test-connection');
    await page.waitForFunction(() => document.querySelector('#connection-status').textContent.startsWith('Failed'));
    await page.fill('#ai-model', 'mock-local-model');
    await page.click('#ai-settings button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('saved locally'));
    await page.click('#setup-retry');
    await page.waitForFunction(() => document.querySelector('#connection-status').textContent.startsWith('Connected'));
    await page.selectOption('#ai-provider', 'chatgpt');
    assert(await page.locator('#settings-unsaved').isVisible(), 'Unsaved provider warning missing');
    assert(await page.locator('#oauth-select').isDisabled(), 'Empty account switch enabled');
    assert(await page.locator('#oauth-connect').isVisible(), 'Official sign-in entry missing');
    assert((await page.textContent('#provider-help')).toLowerCase().includes('eligible'));
    await page.locator('#settings-dialog details').evaluateAll(items => items.forEach(el => el.open = true));
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({width, height: 900});
      await page.emulateMedia({colorScheme: width === 375 ? 'dark' : 'light'});
      await page.locator('#settings-dialog').evaluate(el => el.scrollTop = 0);
      await page.screenshot({path: path.join(artifacts, 'settings-' + width + '.png')});
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page overflows');
      assert(await page.locator('#settings-dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Dialog overflows');
      if (process.env.FB_AXE_MODULE) {
        const AxeBuilder = require(process.env.FB_AXE_MODULE).default;
        const audit = await new AxeBuilder({page}).include('#settings-dialog').analyze();
        assert.deepEqual(audit.violations.map(v => ({id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target)})), [], 'Settings accessibility audit');
      }
    }
    assert.deepEqual(errors, [], 'Browser errors');
    await page.goto(require('url').pathToFileURL(path.join(__dirname, '..', 'index.html')).href);
    await page.click('#settings-open');
    assert(await page.locator('#settings-offline').isVisible(), 'Offline settings instructions missing');
    assert(!(await page.locator('#settings-online').isVisible()), 'Offline app exposes broken local controls');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'settings-open');
    console.log('Local UI: settings regression plus native nested-folder picker, mixed/hidden/credential exclusions, duplicate filenames, explicit processing, recursive multi-batch drop, empty folders, fallback and mobile upload passed. Mock AI/setup only.');
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
