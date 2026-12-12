import { chromium } from 'file:///D:/PM.funion/.playwright/package/index.mjs';

const b = await chromium.launch({ channel: 'chrome', headless: true });
const pg = await b.newPage({ viewport: { width: 1600, height: 1000 } });
await pg.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });

await pg.click('.nav-text:has-text("商品策略")');
await pg.waitForTimeout(600);
await pg.click('button:has-text("新建策略")');
await pg.waitForTimeout(500);

const state = () => pg.evaluate(() => {
  const titles = [...document.querySelectorAll('.st-sec-t')].map((e) => e.textContent.trim());
  const labels = [...document.querySelectorAll('.st-lb')].map((e) => e.textContent.trim());
  const desc = document.querySelector('.st-sec:has(.st-cards) .st-desc')?.textContent.trim() || '';
  const actSec = [...document.querySelectorAll('.st-sec')].find((s) => s.querySelector('.st-sec-t')?.textContent.includes('活动配置'));
  const actVisible = !!actSec && actSec.offsetParent !== null;
  const actSelRows = actSec ? [...actSec.querySelectorAll('.st-lb')].map((e) => e.textContent.trim()).filter((t) => t && actSec.querySelector('.st-sec-t').textContent !== t) : [];
  const actLabels = actSec ? [...actSec.querySelectorAll('.st-lb')].map((e) => ({ t: e.textContent.trim(), vis: e.offsetParent !== null })) : [];
  const selVals = [...document.querySelectorAll('.st-sec .bselect-text')].map((e) => e.textContent.trim());
  return { titles, labels, desc, actVisible, actLabels, selVals };
});

const s0 = await state();
console.log('BASE(通用):', JSON.stringify({ titles: s0.titles, actVisible: s0.actVisible }));

// 切平台=淘宝
await pg.locator('.st-sec', { hasText: '策略类型' }).locator('.bselect-trigger').first().click();
await pg.waitForTimeout(300);
await pg.click('.bselect-menu .bselect-opt:has-text("淘宝")');
await pg.waitForTimeout(400);
const sA = await state();
console.log('TAOBAO+参与=是:', JSON.stringify(sA, null, 1));
await pg.screenshot({ path: 'scripts/st-act-A.png', fullPage: false });

// 是否参与活动=否
await pg.locator('.st-sec', { hasText: '活动配置' }).locator('.bselect-trigger').first().click();
await pg.waitForTimeout(300);
await pg.click('.bselect-menu .bselect-opt:has-text("否")');
await pg.waitForTimeout(400);
const sB = await state();
console.log('TAOBAO+参与=否:', JSON.stringify(sB, null, 1));
await pg.screenshot({ path: 'scripts/st-act-B.png', fullPage: false });

await b.close();
