/* 视觉复核：首视列边界（毛利ROI 完整可见）＋子页切换回顶 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(String(e)));
  const waitFor = async (sel, ms = 15000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await page.locator(sel).count()) return; await page.waitForTimeout(120); }
    throw new Error('timeout ' + sel);
  };
  await page.goto('http://127.0.0.1:5173/#bee-ads-v2', { waitUntil: 'networkidle' });
  await waitFor('.b2-page');
  await page.waitForTimeout(300);
  const geo = await page.evaluate(() => {
    const wrap = document.querySelector('.b2-tblwrap');
    const row = document.querySelector('.b2-table tbody tr');
    const tds = row.querySelectorAll('td');
    const roi = tds[11].getBoundingClientRect();
    const act = tds[15].getBoundingClientRect();
    return { scrollport: wrap.clientWidth, roiRight: Math.round(roi.right), actLeft: Math.round(act.left), clean: roi.right <= act.left + 0.5 };
  });
  console.log('GEO', JSON.stringify(geo));
  await page.screenshot({ path: `${OUT}/bee-v2-1-data.png` });
  /* 滚到底再切子页：应回顶 */
  await page.locator('.b2-main').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await page.waitForTimeout(150);
  await page.locator('.b2-nav-item').filter({ hasText: '停投策略' }).click();
  await page.waitForTimeout(250);
  const top = await page.locator('.b2-main').evaluate((el) => el.scrollTop);
  console.log('STRATEGY_SCROLLTOP', top);
  await page.screenshot({ path: `${OUT}/bee-v2-9-strategy.png` });
  /* 投流推荐页：1600 全列可见；1440 横滚时操作列 sticky 不越界 */
  await page.locator('.b2-nav-item').filter({ hasText: '投流推荐' }).click();
  await page.waitForTimeout(250);
  const geoPick = await page.evaluate(() => {
    const wrap = document.querySelector('.b2-tblwrap');
    const row = document.querySelector('.b2-pick-table tbody tr');
    const tds = row.querySelectorAll('td');
    const score = tds[7].getBoundingClientRect();
    const act = tds[8].getBoundingClientRect();
    return { scrollport: wrap.clientWidth, scoreRight: Math.round(score.right), actLeft: Math.round(act.left), clean: score.right <= act.left + 0.5 };
  });
  console.log('GEO_PICK_1600', JSON.stringify(geoPick));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(250);
  const geoPick1440 = await page.evaluate(() => {
    const wrap = document.querySelector('.b2-tblwrap');
    const row = document.querySelector('.b2-pick-table tbody tr');
    const tds = row.querySelectorAll('td');
    const score = tds[7].getBoundingClientRect();
    const act = tds[8].getBoundingClientRect();
    const wr = wrap.getBoundingClientRect();
    return { scrollport: wrap.clientWidth, tableW: Math.round(wrap.scrollWidth), scoreRight: Math.round(score.right), actLeft: Math.round(act.left), scoreVisible: score.right <= act.left + 0.5, noHScroll: wrap.scrollWidth <= wrap.clientWidth + 1, actRight: Math.round(act.right), wrapRight: Math.round(wr.right), stickyOk: act.right <= wr.right + 0.5, bodyOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  });
  console.log('GEO_PICK_1440', JSON.stringify(geoPick1440));
  await page.screenshot({ path: `${OUT}/bee-v2-19-pick-1440.png` });
  /* 热点风向v2：1600/1440 首视无横滚、操作列 sticky 不越界 */
  await page.setViewportSize({ width: 1600, height: 950 });
  await page.locator('.b2-nav-item').filter({ hasText: '热点风向' }).click();
  await page.waitForTimeout(250);
  const geoHot1600 = await page.evaluate(() => {
    const wrap = document.querySelector('.b2-tblwrap');
    const row = document.querySelector('.b2-hot-table tbody tr');
    const act = row.querySelectorAll('td')[12].getBoundingClientRect();
    const wr = wrap.getBoundingClientRect();
    return { scrollport: wrap.clientWidth, tableW: Math.round(wrap.scrollWidth), noHScroll: wrap.scrollWidth <= wrap.clientWidth + 1, stickyOk: act.right <= wr.right + 0.5 };
  });
  console.log('GEO_HOT_1600', JSON.stringify(geoHot1600));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(250);
  const geoHot1440 = await page.evaluate(() => {
    const wrap = document.querySelector('.b2-tblwrap');
    const row = document.querySelector('.b2-hot-table tbody tr');
    const tds = row.querySelectorAll('td');
    const sw = tds[11].getBoundingClientRect();
    const act = tds[12].getBoundingClientRect();
    const wr = wrap.getBoundingClientRect();
    return { scrollport: wrap.clientWidth, tableW: Math.round(wrap.scrollWidth), noHScroll: wrap.scrollWidth <= wrap.clientWidth + 1, headClean: [...document.querySelectorAll('.b2-hot-table th')].every((th) => th.scrollWidth <= th.clientWidth + 1), swVisible: sw.right <= act.left + 0.5, actRight: Math.round(act.right), wrapRight: Math.round(wr.right), stickyOk: act.right <= wr.right + 0.5, bodyOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  });
  console.log('GEO_HOT_1440', JSON.stringify(geoHot1440));
  await page.screenshot({ path: `${OUT}/bee-v2-20-hot-1440.png` });
  /* 停投策略预览：1440 行内 chips 不截断、胶囊不溢出、列表内滚动 */
  await page.locator('.b2-nav-item').filter({ hasText: '停投策略' }).click();
  await page.waitForTimeout(250);
  const geoPv1440 = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.b2-pv-row')];
    const tabs = document.querySelector('.b2-pv-tabs');
    const list = document.querySelector('.b2-pv-list');
    return {
      rows: rows.length,
      rowsClean: rows.every((r) => r.scrollWidth <= r.clientWidth + 1),
      evClean: rows.every((r) => [...r.querySelectorAll('.b2-ev')].every((c) => c.scrollWidth <= c.clientWidth + 1)),
      tabsFit: tabs.scrollWidth <= tabs.clientWidth + 1,
      listScrollable: getComputedStyle(list).overflowY === 'auto',
      bodyOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  console.log('GEO_PV_1440', JSON.stringify(geoPv1440));
  await page.screenshot({ path: `${OUT}/bee-v2-21-strategy-1440.png` });
  /* 四个流程子页：1440 首视无横滚、表头不截断、操作列 sticky 不越界 */
  const geoTable = (sel, actIdx) => page.evaluate(([s, ai]) => {
    const wrap = document.querySelector('.b2-tblwrap');
    const table = document.querySelector(s);
    const row = table.querySelector('tbody tr');
    const tds = row.querySelectorAll('td');
    const wr = wrap.getBoundingClientRect();
    const act = ai >= 0 ? tds[ai].getBoundingClientRect() : null;
    const last = tds[tds.length - 1].getBoundingClientRect();
    return {
      scrollport: wrap.clientWidth,
      tableW: Math.round(wrap.scrollWidth),
      noHScroll: wrap.scrollWidth <= wrap.clientWidth + 1,
      headClean: [...table.querySelectorAll('th')].every((th) => th.scrollWidth <= th.clientWidth + 1),
      stickyOk: act ? act.right <= wr.right + 0.5 : last.right <= wr.right + 0.5,
      bodyOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  }, [sel, actIdx]);
  const navTo = async (label) => { await page.locator('.b2-nav-item').filter({ hasText: label }).click(); await page.waitForTimeout(250); };
  await navTo('素材数据');
  console.log('GEO_MT_1440', JSON.stringify(await geoTable('.b2-mt-table', 11)));
  await page.screenshot({ path: `${OUT}/bee-v2-24-material-1440.png` });
  await navTo('计划包');
  console.log('GEO_PKG_1440', JSON.stringify(await geoTable('.b2-pkg-table', 9)));
  await page.screenshot({ path: `${OUT}/bee-v2-25-package-1440.png` });
  await navTo('投放记录');
  console.log('GEO_RC_1440', JSON.stringify(await geoTable('.b2-rc-table', 8)));
  await page.screenshot({ path: `${OUT}/bee-v2-26-record-1440.png` });
  await navTo('财务日报');
  console.log('GEO_FIN_1440', JSON.stringify(await geoTable('.b2-fin-table', -1)));
  await page.screenshot({ path: `${OUT}/bee-v2-27-finance-1440.png` });
  console.log('ERRS', errs.length ? errs.join('|') : 'none');
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(2); });