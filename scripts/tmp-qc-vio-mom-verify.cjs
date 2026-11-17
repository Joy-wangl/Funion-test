const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
  page.setDefaultTimeout(45000);
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);

  if (await page.locator('.top-tabs-item:has-text("品控-线上")').count()) {
    await page.click('.top-tabs-item:has-text("品控-线上")');
  } else {
    await page.click('.top-tabs-more');
    await page.waitForTimeout(300);
    await page.click('.top-tabs-pop-row:has-text("品控-线上")');
  }
  await page.waitForTimeout(1000);
  await page.getByText('数据看板', { exact: true }).first().click();
  await page.waitForTimeout(1500);

  await page.screenshot({ path: `${OUT}/qc-vio-mom.png` });
  const cards = page.locator('.qc-ov-panel .qc-flat-grid.cols-5 .flat-card');
  const n = await cards.count();
  console.log('CARDS:', n);
  for (let i = 0; i < n; i++) {
    const k = (await cards.nth(i).locator('.k').innerText()).trim();
    const v = (await cards.nth(i).locator('.v').innerText()).trim();
    const mom = (await cards.nth(i).locator('.qc-mom').innerText().catch(() => '')).trim();
    const cls = await cards.nth(i).locator('.qc-mom').getAttribute('class').catch(() => '');
    console.log(`- ${k} = ${v} | ${mom} | ${cls}`);
  }
  await browser.close();
})();
