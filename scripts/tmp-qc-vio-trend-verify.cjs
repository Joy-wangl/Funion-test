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
  await page.waitForTimeout(2000);

  const axes = await page.$$eval('.trend-svg .ax', (els) => els.map((e) => e.textContent));
  console.log('AXES:', JSON.stringify(axes));

  const dims = await page.evaluate(() => {
    const l = document.querySelector('.qc-trend-panel');
    const r = document.querySelector('.qc-rv-top-panel');
    if (!l || !r) return null;
    const lb = l.getBoundingClientRect();
    const rb = r.getBoundingClientRect();
    const row = document.querySelector('.top-row');
    const name = document.querySelector('.qc-rv-top-panel .top-info .n');
    const meta = document.querySelector('.qc-rv-top-panel .top-info .m');
    const val = document.querySelector('.qc-rv-top-panel .top-val b');
    const cs = (el, p) => (el ? getComputedStyle(el)[p] : '');
    return {
      leftH: Math.round(lb.height), leftTop: Math.round(lb.top), leftW: Math.round(lb.width),
      rightH: Math.round(rb.height), rightTop: Math.round(rb.top), rightW: Math.round(rb.width),
      rowH: row ? Math.round(row.getBoundingClientRect().height) : 0,
      fontName: cs(name, 'fontSize'), fontMeta: cs(meta, 'fontSize'), fontVal: cs(val, 'fontSize'),
      weightVal: cs(val, 'fontWeight'), scrollH: Math.round(r.scrollHeight), clientH: Math.round(r.clientHeight),
    };
  });
  console.log('DIMS:', JSON.stringify(dims, null, 2));

  await page.locator('.qc-trend-ov').screenshot({ path: `${OUT}/qc-vio-trend-top.png` });
  await browser.close();
})();
