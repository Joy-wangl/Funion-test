const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
  page.setDefaultTimeout(30000);
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle' });
  await page.waitForTimeout(4000);

  if (await page.locator('.top-tabs-item:has-text("品控-线上")').count()) {
    await page.click('.top-tabs-item:has-text("品控-线上")');
  } else {
    await page.click('.top-tabs-more');
    await page.waitForTimeout(300);
    await page.click('.top-tabs-pop-row:has-text("品控-线上")');
  }
  await page.waitForTimeout(1000);
  await page.click('.qc-nav-text:has-text("店铺商品")');
  await page.waitForTimeout(1200);
  // 首行「详情」打开商品详情抽屉
  await page.locator('.qc-op-col a:has-text("详情")').first().click();
  await page.waitForTimeout(1200);

  // ---- 售后数据场景 ----
  await page.locator('.qc-d-rail button:has-text("售后数据")').click();
  await page.waitForTimeout(1000);
  const after = await page.evaluate(() => {
    const seg = document.querySelector('.qc-d-segrow .qc-d-seg');
    const qrow = document.querySelector('.qc-d-segrow .qc-d-seg-qrow');
    const row = document.querySelector('.qc-d-segrow');
    if (!seg || !qrow) return null;
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), right: Math.round(b.right) }; };
    return { row: r(row), seg: r(seg), qrow: r(qrow), main: r(document.querySelector('.qc-d-scene-main')) };
  });
  console.log('AFTER:', JSON.stringify(after));
  const afterEl = await page.$('.qc-d-scene-main');
  if (afterEl) {
    const box = await afterEl.boundingBox();
    await page.screenshot({ path: `${OUT}/tmp-leftq-after.png`, clip: { x: box.x, y: box.y, width: box.width, height: Math.min(260, box.height) } });
  }

  // ---- 会话数据场景 ----
  await page.locator('.qc-d-rail button:has-text("会话数据")').click();
  await page.waitForTimeout(1000);
  const chat = await page.evaluate(() => {
    const tabs = document.querySelector('.qc-d-plat-tabs');
    const q = document.querySelector('.qc-d-rowq');
    if (!q) return null;
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), right: Math.round(b.right) }; };
    return { tabs: tabs ? r(tabs) : null, q: r(q), main: r(document.querySelector('.qc-d-scene-main')) };
  });
  console.log('CHAT:', JSON.stringify(chat));
  const chatEl = await page.$('.qc-d-scene-main');
  if (chatEl) {
    const box = await chatEl.boundingBox();
    await page.screenshot({ path: `${OUT}/tmp-leftq-chat.png`, clip: { x: box.x, y: box.y, width: box.width, height: Math.min(200, box.height) } });
  }

  await browser.close();
})();
