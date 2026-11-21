const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'commit', timeout: 15000 });
  await page.waitForTimeout(3500);
  const info = await page.evaluate(() => ({
    root: document.getElementById('root')?.children.length ?? 0,
    navs: Array.from(document.querySelectorAll('.nav-parent')).map((n) => n.textContent?.trim()).slice(0, 20),
    topTabs: Array.from(document.querySelectorAll('.top-tabs button, .tt-item')).map((n) => n.textContent?.trim()).slice(0, 10),
    bodyText: document.body.innerText.slice(0, 200),
  }));
  console.log('INFO', JSON.stringify(info));
  console.log('ERRORS', JSON.stringify(errors));
  await page.screenshot({ path: 'd:/PM.funion/screenshots/tmp-probe-nav.png' });
  await browser.close();
})();
