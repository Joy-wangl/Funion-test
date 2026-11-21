/* 验证：蜜蜂智投整模块移植 + 素材中心注册应用化 */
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

  /* 1) 顶栏：独立素材中心按钮应消失；下拉含 15 个应用且含两新项 */
  const matBtn = await page.locator('.app-matcenter').count();
  await page.click('.top-tabs-more');
  await page.waitForTimeout(300);
  const rows = await page.locator('.top-tabs-pop-row').count();
  const beeRow = await page.locator('.top-tabs-pop-row:has-text("蜜蜂智投")').count();
  const mcRow = await page.locator('.top-tabs-pop-row:has-text("素材中心")').count();
  console.log(`header matBtn=${matBtn} popRows=${rows} beeRow=${beeRow} mcRow=${mcRow}`);
  await page.screenshot({ path: `${OUT}/bee-1-dropdown.png` });

  /* 2) 拖拽排序：素材中心 拖到 应用中心 行 */
  await page.locator('.top-tabs-pop-row:has-text("素材中心")').dragTo(page.locator('.top-tabs-pop-row:has-text("应用中心")'));
  await page.waitForTimeout(200);
  const order = await page.evaluate(() => localStorage.getItem('funion:topTabsOrder'));
  console.log('order after drag:', order);
  await page.screenshot({ path: `${OUT}/bee-2-drag.png` });

  /* 3) 进入蜜蜂智投 */
  await page.click('.top-tabs-pop-row:has-text("蜜蜂智投")');
  await page.waitForSelector('.bee-frame');
  await page.waitForTimeout(900);
  const fl = page.frameLocator('.bee-frame');
  await fl.locator('.ht-nav a.active').waitFor();
  const activeTab = await fl.locator('.ht-nav a.active').textContent();
  console.log('bee default tab:', activeTab);
  await page.screenshot({ path: `${OUT}/bee-3-screen.png` });

  /* 4) 五大页签轮巡 */
  for (const t of ['home', 'product-card', 'shop', 'account']) {
    await fl.locator(`.ht-nav a[data-tab="${t}"]`).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/bee-4-tab-${t}.png` });
  }
  await fl.locator('.ht-nav a[data-tab="short-video"]').click();
  await page.waitForTimeout(300);

  /* 5) 侧栏子页：计划包分页 / 投放数据日历+页签 / 创建计划 / 自动删评 */
  await fl.locator('#sider-short-video .s-item[data-page="sv-put-record"]').click();
  await page.waitForTimeout(300);
  const pgBefore = await fl.locator('[data-view~="sv-put-record"] .pager .pg-num').first().textContent();
  const nextBtn = fl.locator('[data-view~="sv-put-record"] .pager .pg-btn').nth(1);
  await nextBtn.click();
  await page.waitForTimeout(200);
  const pgAfter = await fl.locator('[data-view~="sv-put-record"] .pager .pg-num').first().textContent();
  console.log(`pager ${pgBefore} -> ${pgAfter}`);
  await page.screenshot({ path: `${OUT}/bee-5-planlist.png` });

  await fl.locator('#sider-short-video .s-item[data-page="sv-launch-data"]').click();
  await page.waitForTimeout(300);
  await fl.locator('[data-view="sv-launch-data"] .range .ctl').first().click();
  await page.waitForTimeout(300);
  const dtShow = await fl.locator('.dt-pop.show').count();
  console.log('calendar open:', dtShow);
  await page.screenshot({ path: `${OUT}/bee-6-calendar.png` });
  if (dtShow) { await fl.locator('.dt-pop .dt-ok').click(); await page.waitForTimeout(200); }
  await fl.locator('#svLaunchTabs .l-tab').nth(1).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/bee-7-launchtabs.png` });

  await fl.locator('#sider-short-video .s-item[data-page="sv-create-plan"]').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/bee-8-create.png` });

  const aideItem = fl.locator('#sider-short-video .s-item[data-page="sv-aide-auto-del"]');
  if (!(await aideItem.isVisible())) await fl.locator('#sider-short-video .s-group', { hasText: '视频号助手' }).click();
  await page.waitForTimeout(200);
  await aideItem.click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/bee-9-autodel.png` });

  /* 6) 素材中心应用 */
  await page.click('.top-tabs-more');
  await page.waitForTimeout(200);
  await page.click('.top-tabs-pop-row:has-text("素材中心")');
  await page.waitForSelector('.vs-home');
  await page.waitForTimeout(600);
  const vsH = await page.evaluate(() => document.querySelector('.vs-home').getBoundingClientRect().height);
  console.log('material-center vs-home height:', vsH);
  await page.screenshot({ path: `${OUT}/bee-10-material.png` });

  /* 7) Ai作图桥：ops-center 商品创建→淘宝→详情→Ai作图 应落素材中心生图态 */
  await page.click('.top-tabs-more');
  await page.waitForTimeout(200);
  await page.click('.top-tabs-pop-row:has-text("智能运营中心")');
  await page.waitForTimeout(700);
  try {
    await page.click('.side :text("商品创建")', { timeout: 3000 });
    await page.waitForTimeout(300);
    await page.click('.side :text("淘宝")', { timeout: 3000 });
    await page.waitForTimeout(600);
    await page.locator('a:visible', { hasText: '详情' }).first().click();
    await page.waitForTimeout(600);
    await page.click('.cpd-side-btn:has-text("Ai作图")', { timeout: 3000 });
    await page.waitForTimeout(900);
    const inMc = await page.locator('.vs-home').count();
    const prodCard = await page.locator('.vs-home .vs-prod, .vs-home :text("已带入")').count();
    console.log('ai-img handoff: vs-home=', inMc, 'handoff-markers=', prodCard);
    await page.screenshot({ path: `${OUT}/bee-11-aiimg.png` });
  } catch (e) {
    console.log('ai-img flow skip:', e.message.split('\n')[0]);
    await page.screenshot({ path: `${OUT}/bee-11-aiimg-skip.png` });
  }

  console.log('ERRORS:', errors.length ? errors.slice(0, 10) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });