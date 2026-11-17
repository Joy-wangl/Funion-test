const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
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
  await page.waitForTimeout(2000);

  const dims = await page.evaluate(() => {
    const l = document.querySelector('.qc-trend-panel');
    const r = document.querySelector('.qc-rv-top-panel');
    const lb = l.getBoundingClientRect();
    const rb = r.getBoundingClientRect();
    return {
      leftH: Math.round(lb.height), rightH: Math.round(rb.height),
      leftTop: Math.round(lb.top), rightTop: Math.round(rb.top),
      scrollH: Math.round(r.scrollHeight), clientH: Math.round(r.clientHeight),
    };
  });
  console.log('DIMS@1440:', JSON.stringify(dims));

  await page.locator('.qc-trend-ov').screenshot({ path: `${OUT}/qc-vio-trend-top-1440.png` });
  await browser.close();
})();
