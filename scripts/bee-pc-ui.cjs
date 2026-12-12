/* 验证：商品卡·投放数据页 品控规范重制 —— 结构/交互/隔离 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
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
  /* 二级侧栏为 hover 浮层：导航后把指针移回主区，等其收起再操作内容 */
  const settle = async () => { await page.mouse.move(1250, 500); await page.waitForTimeout(350); };
  await fl.locator('#railNav .rail-item[data-tab="product-card"]').click();
  await page.waitForTimeout(400);
  await fl.locator('#sider-product-card .s-item[data-page="product-card"]').click();
  await page.waitForTimeout(400);
  await settle();

  const ok = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

  /* 结构盘点 */
  const struct = await page.evaluate(() => {
    const sec = document.querySelector('.bee-frame').contentDocument.querySelector('[data-view="product-card"]');
    const kpis = [...sec.querySelectorAll('.pcx-kpi')].map((k) => Math.round(k.getBoundingClientRect().width));
    const ths = sec.querySelectorAll('thead th').length;
    const rows = sec.querySelectorAll('tbody tr').length;
    const more = sec.querySelector('.pcx-more');
    return {
      cards: sec.querySelectorAll('.pcx-card').length,
      tabs: sec.querySelectorAll('.pc-tab').length,
      selects: sec.querySelectorAll('.pcx-filter select').length,
      search: !!sec.querySelector('.pcx-search'),
      rangeInputs: sec.querySelectorAll('.pcx-range input.ctl[readonly]').length,
      kpis, ths, rows,
      moreTxt: more ? more.textContent.trim() : null,
      moreIsBtn: more ? more.tagName : null,
      foot: sec.querySelector('.tbl-foot .pager span') ? sec.querySelector('.tbl-foot .pager span').textContent : null,
      statuses: [...sec.querySelectorAll('.status-cell')].map((s) => s.className.replace('status-cell', '').trim() + ':' + s.textContent.trim()),
      title: sec.querySelector('.pcx-title') ? sec.querySelector('.pcx-title').textContent : null,
    };
  });
  console.log('struct:', JSON.stringify(struct));
  ok(struct.cards === 3, '三张整合卡');
  ok(struct.tabs === 4 && struct.selects === 9 && struct.search, '4页签+9下拉+搜索保留');
  ok(struct.rangeInputs === 2, '复合区间双readonly输入');
  ok(struct.kpis.length === 6 && new Set(struct.kpis).size === 1, 'KPI六等分 ' + struct.kpis.join(','));
  ok(struct.ths === 38 && struct.rows === 3, '38列3行保留');
  ok(struct.moreTxt === '更多' && struct.moreIsBtn === 'BUTTON', '更多为横向按钮');
  ok(struct.foot === '共 3 条', '分页计数');
  ok(struct.statuses.join('|') === 'st-run:投放中|st-end:已结束|st-pause:已暂停', '状态标签三态');

  await page.screenshot({ path: `${OUT}/bee-pc-1-overview.png` });

  /* 页签切换 */
  await fl.locator('#pcTabs .pc-tab', { hasText: '商品计划' }).click();
  await page.waitForTimeout(150);
  const tabOn = await page.evaluate(() => {
    const sec = document.querySelector('.bee-frame').contentDocument.querySelector('[data-view="product-card"]');
    return sec.querySelector('.pc-tab.active').textContent.trim();
  });
  ok(tabOn === '商品计划', '页签切换生效');
  await fl.locator('#pcTabs .pc-tab', { hasText: '计划列表' }).click();

  /* 日历区间弹层 */
  await fl.locator('.pcx-range input.ctl').first().click();
  await page.waitForTimeout(300);
  const popOpen = await fl.locator('.dt-pop.show').count();
  ok(popOpen === 1, '日历弹层打开');
  await page.screenshot({ path: `${OUT}/bee-pc-2-dtpop.png` });
  await fl.locator('.dt-pop .dt-shortcuts button', { hasText: '今天' }).click();
  await page.waitForTimeout(150);
  await fl.locator('.dt-pop .dt-ok').click();
  await page.waitForTimeout(200);
  const rangeVal = await page.evaluate(() => {
    const sec = document.querySelector('.bee-frame').contentDocument.querySelector('[data-view="product-card"]');
    return [...sec.querySelectorAll('.pcx-range input')].map((i) => i.value);
  });
  ok(/^2026-11-21/.test(rangeVal[0]) && /^2026-11-21/.test(rangeVal[1]), '快捷今天+确定写回 ' + rangeVal.join(' ~ '));

  /* 更多 / 刷新 toast */
  await fl.locator('.pcx-more').click();
  await page.waitForTimeout(250);
  let toast = await fl.locator('.ht-toast').textContent().catch(() => '');
  ok((toast || '').includes('查看全部指标'), '更多toast: ' + toast);
  await fl.locator('.pcx-filter button.btn', { hasText: '刷新' }).click();
  await page.waitForTimeout(250);

  /* 横滚 + 固定操作列 */
  await page.evaluate(() => {
    const sec = document.querySelector('.bee-frame').contentDocument.querySelector('[data-view="product-card"]');
    sec.querySelector('.tbl-wrap').scrollLeft = 900;
  });
  await page.waitForTimeout(250);
  const sticky = await page.evaluate(() => {
    const sec = document.querySelector('.bee-frame').contentDocument.querySelector('[data-view="product-card"]');
    const wrap = sec.querySelector('.tbl-wrap');
    const act = sec.querySelector('td.col-act');
    const wr = wrap.getBoundingClientRect(); const ar = act.getBoundingClientRect();
    const ops = sec.querySelector('.pcx-ops');
    return { scrollLeft: wrap.scrollLeft, actRight: Math.round(ar.right), wrapRight: Math.round(wr.right), opsH: Math.round(ops.getBoundingClientRect().height), opsTxt: ops.textContent };
  });
  console.log('sticky:', JSON.stringify(sticky));
  ok(sticky.scrollLeft > 500 && Math.abs(sticky.actRight - sticky.wrapRight) <= 2, '横滚后操作列仍固定右缘');
  ok(sticky.opsH <= 22, '操作链接单行不折行');
  await page.screenshot({ path: `${OUT}/bee-pc-3-scroll.png` });

  /* 计划复投链路（既有 isPc 接线：product-card 令牌不含 pc-，落 sv-create-plan，保持原行为） */
  await fl.locator('.pcx-ops .lnk', { hasText: '计划复投' }).click();
  await page.waitForTimeout(400);
  const jumped = await page.evaluate(() => {
    const doc = document.querySelector('.bee-frame').contentDocument;
    return doc.querySelector('[data-view~="sv-create-plan"]').classList.contains('show');
  });
  ok(jumped, '计划复投跳转创建页(既有接线)');
  await fl.locator('#railNav .rail-item[data-tab="product-card"]').click();
  await page.waitForTimeout(300);
  await fl.locator('#sider-product-card .s-item[data-page="product-card"]').click();
  await page.waitForTimeout(300);
  await settle();

  /* 分页：末页提示 */
  await fl.locator('[data-view="product-card"] .pager .pg-btn').nth(1).click();
  await page.waitForTimeout(250);

  /* 隔离：长期计划投放数据仍用旧 pc-sum */
  await fl.locator('#railNav .rail-item[data-tab="short-video"]').click();
  await page.waitForTimeout(300);
  await fl.locator('#sider-short-video .s-group', { hasText: '长期计划' }).click();
  await page.waitForTimeout(200);
  await fl.locator('#sider-short-video .s-item[data-page="sv-lt-launch-data"]').click();
  await page.waitForTimeout(400);
  await settle();
  const other = await page.evaluate(() => {
    const doc = document.querySelector('.bee-frame').contentDocument;
    const sec = doc.querySelector('[data-view="sv-lt-launch-data"]');
    return { sum: sec.querySelectorAll('.pc-sum .item').length, shown: sec.classList.contains('show') };
  });
  ok(other.shown && other.sum >= 6, '其它视图pc-sum不受影响 ' + JSON.stringify(other));
  await page.screenshot({ path: `${OUT}/bee-pc-4-other.png` });

  console.log('ERRORS:', errors.length ? errors.slice(0, 10) : 'none');
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });