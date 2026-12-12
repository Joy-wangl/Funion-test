import { chromium } from 'file:///D:/PM.funion/.playwright/package/index.mjs';

const b = await chromium.launch({ channel: 'chrome', headless: true });
const pg = await b.newPage({ viewport: { width: 1600, height: 1000 } });
await pg.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await pg.click('.nav-text:has-text("店铺商品")');
await pg.waitForTimeout(800);

const info = await pg.evaluate(() => {
  const vis = (e) => e.offsetParent !== null;
  const table = [...document.querySelectorAll('table')].find((t) => vis(t) && t.textContent.includes('商品策略') && t.textContent.includes('销量趋势'));
  const ths = [...table.querySelectorAll('thead th')].map((e) => e.textContent.trim()).filter(Boolean);
  const rows = [...table.querySelectorAll('tbody tr')].slice(0, 4).map((tr) => {
    const tds = [...tr.querySelectorAll('td')].map((td) => td.innerText.replace(/\n/g, ' | '));
    return tds;
  });
  return { ths, rows };
});
console.log(JSON.stringify(info, null, 1));
await pg.screenshot({ path: 'scripts/sg-actcols.png' });
await b.close();
