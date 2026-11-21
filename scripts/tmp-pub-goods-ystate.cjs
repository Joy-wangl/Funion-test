/* 复现用户截图状态：淘宝／XL-A100／猜你喜欢／优家日用百货店 → 商品区应在店铺之后出现 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const path = require('path');
const OUT = 'd:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  for (const port of [5173, 5174]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'commit', timeout: 15000 });
    await page.waitForSelector('.nav-parent', { timeout: 30000 });
    await page.waitForTimeout(800);
    const vis = await page.locator('.subnav:has-text("素材发布")').isVisible().catch(() => false);
    if (!vis) { await page.click('.nav-parent:has-text("系列编码知识库")'); await page.waitForTimeout(500); }
    await page.click('.subnav:has-text("素材发布")');
    await page.waitForTimeout(600);
    await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
    await page.waitForSelector('.mp-cdr', { timeout: 8000 });
    await page.waitForTimeout(400);
    await page.click('.mp-cdr .mp-serinput');
    await page.waitForTimeout(300);
    await page.click('.mp-cdr .mp-serpanel .mp-seropt:has-text("XL-A100")');
    await page.waitForTimeout(200);
    await page.click('.mp-cdr .mp-dh-title');
    await page.waitForTimeout(200);
    await page.click('.mp-cdr .mv-chip-add');
    await page.waitForSelector('.mp-shopmodal', { timeout: 5000 });
    await page.waitForTimeout(250);
    await page.click('.mp-shopmodal .mv-shopitem:has-text("优家日用百货店")');
    await page.waitForTimeout(150);
    await page.click('.mp-shopmodal .mv-src-foot .sg-btn.primary');
    await page.waitForTimeout(400);
    const state = await page.evaluate(() => ({
      labels: Array.from(document.querySelectorAll('.mp-cdr label')).map((l) => l.textContent.replace(/\*/g, '').trim()),
      goodsItems: Array.from(document.querySelectorAll('.mp-cdr .mp-goods-item .id')).map((x) => x.textContent.replace('商品ID', '').trim()),
      seg: Array.from(document.querySelectorAll('.mp-cdr .mp-gseg-btn')).map((b) => b.textContent.trim()),
    }));
    console.log(`PORT ${port} ` + JSON.stringify(state) + ' errors=' + errors.length);
    await page.evaluate(() => { const b = document.querySelector('.mp-cdr .mp-drawer-body'); if (b) b.scrollTop = b.scrollHeight; });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, `pub-goods-ystate-${port}.png`) });
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(2); });