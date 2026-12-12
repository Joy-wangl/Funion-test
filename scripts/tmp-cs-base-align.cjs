/* 量测公司卡基线两格标签/数值对齐（红框＝基线标签行） */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1800);
  await page.evaluate(() => { const el = [...document.querySelectorAll('.qc-nav.qc-nav-parent')].find((e) => (e.textContent || '').includes('客服监控')); el.click(); });
  await page.waitForTimeout(1200);
  const m = await page.evaluate(() => {
    return [...document.querySelectorAll('.qc-cs-company .co-card')].slice(0, 4).map((c) => {
      const base = c.querySelector('.co-card-base');
      const ms = [...base.querySelectorAll('.co-m')];
      const r = (el) => { const b = el.getBoundingClientRect(); return { top: +b.top.toFixed(2), bottom: +b.bottom.toFixed(2), left: +b.left.toFixed(2) }; };
      return {
        name: c.querySelector('.co-card-name')?.textContent.trim(),
        label1: r(ms[0].querySelector('i')), value1: r(ms[0].querySelector('b')),
        label2: r(ms[1].querySelector('i')), value2: r(ms[1].querySelector('b')),
      };
    });
  });
  for (const c of m) {
    console.log(c.name, '| labelTop Δ=' + (c.label2.top - c.label1.top).toFixed(2), '| valueBottom Δ=' + (c.value2.bottom - c.value1.bottom).toFixed(2), '| label1.top=' + c.label1.top, 'label2.top=' + c.label2.top);
  }
  const clip = await page.evaluate(() => { const r = document.querySelector('.qc-cs-company').getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(r.width + 16, 2560), height: Math.min(r.height + 16, 980) }; });
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-base-align.png', clip });
  await browser.close();
})();