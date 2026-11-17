/* 截图：动销策略新建抽屉条件行 且/或 与单位选择当前渲染 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
  const tab = page.locator('.top-tabs-item:has-text("智能运营中心")');
  if (await tab.count()) await tab.click();
  else { await page.click('.top-tabs-more'); await page.locator('.top-tabs-pop-row', { hasText: '智能运营中心' }).click(); }
  await page.waitForSelector('.ops-center');
  await page.click('.ops-center .side .nav:has-text("商品策略")');
  await page.waitForSelector('.st-page');
  await page.locator('.sg-tab', { hasText: '动销策略' }).click();
  await page.locator('.sg-btn', { hasText: '新建策略' }).click();
  await page.waitForSelector('.ds-drawer');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/ds-drawer-before.png' });
  const conj = page.locator('.mv-cond-conj .bselect-trigger').first();
  const box1 = await conj.boundingBox();
  const unit = page.locator('.mv-unit-toggle').first();
  const box2 = await unit.boundingBox();
  const styles1 = await conj.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { h: cs.height, w: cs.width, display: cs.display, line: cs.lineHeight };
  });
  console.log(JSON.stringify({ conjBox: box1, unitBox: box2, conjStyle: styles1 }, null, 2));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
