/* 验证：成员管理v2 运营归属列标签＝仅职位＋组长/专员/助理三档配色；转交组长副标题保留全量口径 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1000);
  const tab = page.locator('.top-tabs-item:has-text("智能运营中心")');
  if (await tab.count()) { await tab.first().click(); await page.waitForTimeout(600); }
  await page.locator('.nav-text', { hasText: '设置' }).first().click();
  await page.waitForTimeout(400);
  await page.locator('.subnav-wrap.show .subnav', { hasText: '成员管理v2' }).first().click();
  await page.waitForTimeout(600);
  await page.locator('.mv2-vswitch button', { hasText: '按运营组' }).first().click();
  await page.waitForTimeout(400);
  await page.locator('.mv2-dnodebtn', { hasText: '运营一组' }).first().click();
  await page.waitForTimeout(400);
  const tags = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return vis('.mv2-opstag').map((e) => {
      const cs = getComputedStyle(e);
      return { text: e.textContent.trim(), cls: e.className, bg: cs.backgroundColor, fg: cs.color, fw: cs.fontWeight };
    });
  });
  console.log('运营归属标签 =', JSON.stringify(tags, null, 1));
  await page.screenshot({ path: OUT + '/permv2-opstag.png' });
  // 转交组长副标题仍为 平台·组·职位 全量口径
  await page.locator('.mv2-rops a', { hasText: '运营归属' }).first().click();
  await page.waitForTimeout(400);
  await page.locator('.mv2-opsact', { hasText: '转交组长' }).first().click();
  await page.waitForTimeout(400);
  const sub = await page.evaluate(() => [...document.querySelectorAll('.mv2-m-sub')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  console.log('转交组长副标题 =', JSON.stringify(sub));
  await page.screenshot({ path: OUT + '/permv2-opstag-transfer.png' });
  console.log('ERRORS:', errors.length ? errors.slice(0, 8) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });