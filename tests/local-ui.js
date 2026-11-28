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
    const page = await browser.newPage({viewport: {width: 1280, height: 900}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
    await page.goto(url);
    await page.waitForSelector('#local-panel[open]');
    await page.fill('#ai-model', 'mock-local-model');
    await page.click('#ai-settings button');
    await page.waitForFunction(() => document.querySelector('#local-status').textContent.includes('saved locally'));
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
    await page.waitForFunction(() => document.querySelector('#local-jobs').textContent.includes('Drop test'));
    const artifacts = path.join(os.homedir(), '.faecherbuendel', 'test-artifacts');
    fs.mkdirSync(artifacts, {recursive: true});
    await page.screenshot({path: path.join(artifacts, 'local-desktop.png'), fullPage: true});
    await page.setViewportSize({width: 390, height: 844});
    await page.emulateMedia({colorScheme: 'dark'});
    await page.screenshot({path: path.join(artifacts, 'local-mobile-dark.png'), fullPage: true});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Mobile page overflows');
    assert.deepEqual(errors, [], 'Browser errors');
    console.log('Local UI: settings, upload, drag/drop, results, XSS text, quiz, M switch, desktop/mobile/dark passed. Mock AI only.');
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
