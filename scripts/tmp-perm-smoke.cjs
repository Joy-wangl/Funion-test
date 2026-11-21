/* 冒烟：权重与豁免权限叶删除后 成员管理/岗位管理 渲染无错、运维主管概括更新 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('http://127.0.0.1:5174/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(800);
  await page.click('.top-tabs-item:has-text("品控-线上")');
  await page.waitForTimeout(600);
  const clickText = (sel, t) => page.evaluate(([s, x]) => {
    const el = [...document.querySelectorAll(s)].find((e) => (e.textContent || '').trim() === x);
    if (!el) throw new Error('missing ' + x); el.click();
  }, [sel, t]);
  await clickText('.qc-nav-text', '成员管理');
  await page.waitForTimeout(500);
  const memberHasLeaf = await page.evaluate(() => document.body.innerText.includes('权重与豁免'));
  await clickText('.qc-nav-text', '岗位管理');
  await page.waitForTimeout(500);
  await page.click('.qc-perm-pltab:has-text("运维")');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('.qc-perm-pltbl tbody tr')].find((r) => r.textContent.includes('主管'));
    row.querySelector('.qc-au-ops a').click();
  });
  await page.waitForTimeout(400);
  const txt = await page.evaluate(() => document.body.innerText);
  console.log('member has 权重与豁免=', memberHasLeaf, '| cfg desc updated=', txt.includes('命中问题、问题商品定义、指标配置'), '| cfg has 权重与豁免=', txt.includes('权重与豁免'));
  await page.screenshot({ path: 'D:/PM.funion/screenshots/qc-scope-6-perm.png' });
  console.log('ERRORS:', errors.length ? errors.slice(0, 5) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
