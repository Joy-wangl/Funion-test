/* 验证：分页机制实测（运行时注入25行，不改文件）——翻页/行切片/页码跳转/每页条数 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto('http://127.0.0.1:5174/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(800);
  await page.click('.top-tabs-more');
  await page.waitForTimeout(300);
  await page.click('.top-tabs-pop-row:has-text("蜜蜂智投")');
  await page.waitForSelector('.bee-frame');
  await page.waitForTimeout(900);
  const fl = page.frameLocator('.bee-frame');
  await fl.locator('.ht-nav a[data-tab="account"]').click();
  await page.waitForTimeout(400);

  const seed = await page.evaluate(() => {
    const sec = document.querySelector('.bee-frame').contentDocument.querySelector('[data-view="account"]');
    const wrap = sec.querySelector('.tbl-foot').previousElementSibling;
    const tbody = wrap.querySelector('tbody');
    const base = tbody.querySelectorAll('tr');
    const n0 = base.length;
    while (tbody.querySelectorAll('tr').length < 25) {
      const c = base[tbody.querySelectorAll('tr').length % n0].cloneNode(true);
      tbody.appendChild(c);
    }
    sec.querySelector('.pager span').textContent = '共 25 条';
    return { n0, now: tbody.querySelectorAll('tr').length };
  });
  console.log('seed rows:', JSON.stringify(seed));

  const state = () => page.evaluate(() => {
    const sec = document.querySelector('.bee-frame').contentDocument.querySelector('[data-view="account"]');
    const wrap = sec.querySelector('.tbl-foot').previousElementSibling;
    const vis = [...wrap.querySelectorAll('tbody tr')].filter((r) => r.style.display !== 'none').length;
    return { num: sec.querySelector('.pg-num').textContent, vis };
  });

  const next = fl.locator('[data-view="account"] .pager .pg-btn').nth(1);
  const prev = fl.locator('[data-view="account"] .pager .pg-btn').nth(0);

  await next.click(); await page.waitForTimeout(200);
  console.log('after next:', JSON.stringify(await state()));
  await page.screenshot({ path: `${OUT}/bee-12-pager.png` });

  await prev.click(); await page.waitForTimeout(200);
  console.log('after prev:', JSON.stringify(await state()));

  await fl.locator('[data-view="account"] .pg-num').click();
  await page.waitForTimeout(150);
  await fl.locator('[data-view="account"] .pg-jump').fill('2');
  await fl.locator('[data-view="account"] .pg-jump').press('Enter');
  await page.waitForTimeout(200);
  console.log('after jump 2:', JSON.stringify(await state()));

  /* 交叉：小店订单列表 翻页×页签筛选 */
  await fl.locator('.ht-nav a[data-tab="shop"]').click();
  await page.waitForTimeout(300);
  await fl.locator('#sider-shop .s-item[data-page="sh-order-list"]').click();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const doc = document.querySelector('.bee-frame').contentDocument;
    const sec = doc.querySelector('[data-view="sh-order-list"]');
    const wrap = sec.querySelector('.tbl-wrap');
    const tbody = wrap.querySelector('tbody');
    const base = [...tbody.querySelectorAll('tr')];
    while (tbody.querySelectorAll('tr').length < 25) tbody.appendChild(base[tbody.querySelectorAll('tr').length % base.length].cloneNode(true));
    sec.querySelector('.pager span').textContent = '共 25 条';
  });
  const shState = () => page.evaluate(() => {
    const doc = document.querySelector('.bee-frame').contentDocument;
    const sec = doc.querySelector('[data-view="sh-order-list"]');
    const wrap = sec.querySelector('.tbl-wrap');
    const vis = [...wrap.querySelectorAll('tbody tr')].filter((r) => r.style.display !== 'none');
    return { num: sec.querySelector('.pg-num').textContent, total: sec.querySelector('.pager span').textContent, vis: vis.length, allHit: vis.every((r) => r.children[1].textContent.includes('待发货')) };
  });
  await fl.locator('[data-view="sh-order-list"] .pager .pg-btn').nth(1).click();
  await page.waitForTimeout(200);
  console.log('sh page2:', JSON.stringify(await shState()));
  await fl.locator('#shOrderTabs .l-tab', { hasText: '待发货' }).click();
  await page.waitForTimeout(200);
  console.log('sh filter 待发货:', JSON.stringify(await shState()));
  await page.screenshot({ path: `${OUT}/bee-13-pager-filter.png` });
  await fl.locator('#shOrderTabs .l-tab', { hasText: '全部订单' }).click();
  await page.waitForTimeout(200);
  console.log('sh filter 全部:', JSON.stringify(await shState()));

  console.log('ERRORS:', errors.length ? errors.slice(0, 10) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });