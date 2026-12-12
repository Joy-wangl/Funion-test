/* 商品卡·投放数据页重制验证：
   ① 页签提级标题正下方独立行；② 查询条件品控 sg-filter 标准（标签在上4列网格/40px控件/日期单框月历/重置查询）；
   ③ KPI 图四灰底色点卡3列全量直显无更多；查询/重置真实过滤＋KPI 按命中行重算；其它页与侧栏浮层不受影响 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };
const PROTO = 'http://127.0.0.1:5174/%E8%9C%9C%E8%9C%82%E6%99%BA%E6%8A%95-%E5%8E%9F%E5%9E%8B.html';

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const wait = (ms) => page.waitForTimeout(ms);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const click = (sel) => ev((s) => { const el = document.querySelector(s); if (!el) throw new Error('missing ' + s); el.click(); }, sel);
  const setSel = (id, v) => ev(([i, val]) => { document.getElementById(i).value = val; }, [id, v]);
  const state = () => ev(() => {
    const view = document.querySelector('[data-view="product-card"]');
    const vis = [...view.querySelectorAll('tbody tr[data-pid]')].filter((tr) => tr.style.display !== 'none');
    const k = (id) => document.getElementById(id).textContent;
    return {
      rows: vis.map((tr) => tr.getAttribute('data-name')),
      count: view.querySelector('.tbl-foot .pager span').textContent,
      empty: !!view.querySelector('.pcx-empty'),
      kpis: [k('pcKOccupy'), k('pcKSpend'), k('pcKLife'), k('pcKBudget'), k('pcKPay'), k('pcKRefund')],
      date: document.getElementById('pcDateStart').textContent + '→' + document.getElementById('pcDateEnd').textContent,
      toast: document.querySelector('.ht-toast.show')?.textContent || '',
    };
  });

  await page.goto(PROTO + '#product-card/product-card', { waitUntil: 'networkidle', timeout: 60000 });
  await wait(600);
  await page.mouse.move(1400, 820);
  await wait(300);

  // ① 层级：head → toptabs → sg-filter → kcards → table；页签不在筛选卡内
  const layout = await ev(() => {
    const pcx = document.querySelector('[data-view="product-card"] .pcx');
    const kids = [...pcx.children].map((c) => c.className.split(' ')[0]);
    const head = pcx.querySelector('.pcx-head').getBoundingClientRect();
    const tabs = pcx.querySelector('.pcx-toptabs').getBoundingClientRect();
    const filter = pcx.querySelector('.sg-filter').getBoundingClientRect();
    return {
      kids,
      tabsInFilter: !!pcx.querySelector('.sg-filter #pcTabs'),
      tabsBelowHead: tabs.top >= head.bottom - 1,
      tabsAboveFilter: tabs.bottom <= filter.top + 1,
      tabLabels: [...pcx.querySelectorAll('#pcTabs .pc-tab')].map((t) => t.textContent.trim()),
      headActs: [...pcx.querySelectorAll('.pcx-headacts .btn')].map((b) => b.textContent.trim()),
    };
  });
  ok(JSON.stringify(layout.kids.slice(0, 4)) === JSON.stringify(['pcx-head', 'pcx-toptabs', 'sg-filter', 'pcx-kcards']), '结构序：标题→页签→筛选→KPI卡');
  ok(!layout.tabsInFilter && layout.tabsBelowHead && layout.tabsAboveFilter, '页签独立行置于标题正下方、筛选卡之上');
  ok(layout.tabLabels.join('/') === '计划列表/商品计划/投放号计划/店铺计划', '四个页签完整');
  ok(layout.headActs.join('/') === '刷新/创建计划/导出', '页面动作收在标题行右侧');

  // ② 筛选标准：4列网格、11条件+actions、标签在上、控件40px
  const grid = await ev(() => {
    const view = document.querySelector('[data-view="product-card"]');
    const g = view.querySelector('.sg-grid');
    const fields = [...g.querySelectorAll('.sg-field')];
    const labelAbove = fields.every((f) => {
      const l = f.querySelector('label').getBoundingClientRect();
      const c = f.querySelector('.sg-input, .sg-select, .pcx-date-trigger').getBoundingClientRect();
      return l.bottom <= c.top + 1;
    });
    const ctl = fields[0].querySelector('.sg-input').getBoundingClientRect();
    const acts = g.querySelector('.sg-actions');
    return {
      cols: getComputedStyle(g).gridTemplateColumns.split(' ').length,
      fields: fields.length,
      labels: fields.map((f) => f.querySelector('label').textContent.trim()),
      labelAbove,
      ctlH: ctl.height,
      actsLast: acts === g.lastElementChild,
      actBtns: [...acts.querySelectorAll('.btn')].map((b) => b.textContent.trim()),
      cardBg: getComputedStyle(view.querySelector('.sg-filter')).backgroundColor,
    };
  });
  ok(grid.cols === 4, '筛选网格4列（实际' + grid.cols + '）');
  ok(grid.fields === 11, '11个查询条件（实际' + grid.fields + '）');
  ok(grid.labelAbove, '全部标签位于控件上方');
  ok(Math.abs(grid.ctlH - 40) < 1, '控件高度40px标准');
  ok(grid.actsLast && grid.actBtns.join('/') === '重置/查询', '重置/查询收尾右对齐');
  ok(grid.labels.includes('搜索') && grid.labels.includes('日期区间') && grid.labels.includes('部门 / 员工'), '条件标签齐备（搜索/日期区间/部门员工等）');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/bee-pc-filter-default.png' });

  // ③ KPI 卡：6卡3列灰底色点、无更多
  const kpi = await ev(() => {
    const view = document.querySelector('[data-view="product-card"]');
    const cards = [...view.querySelectorAll('.pcx-kcard')];
    const cs = getComputedStyle(cards[0]);
    const dot = cards[0].querySelector('.k i').getBoundingClientRect();
    return {
      n: cards.length,
      cols: getComputedStyle(view.querySelector('.pcx-kcards')).gridTemplateColumns.split(' ').length,
      bg: cs.backgroundColor, radius: cs.borderRadius,
      dot: [dot.width, dot.height],
      more: !!view.querySelector('.pcx-more') || [...view.querySelectorAll('button')].some((b) => b.textContent.includes('更多')),
      vals: cards.map((c) => c.querySelector('.v').textContent),
    };
  });
  ok(kpi.n === 6 && kpi.cols === 3, 'KPI 6卡3列网格');
  ok(kpi.bg === 'rgb(247, 248, 250)' && kpi.radius === '12px', '灰底圆角卡（图四语言）');
  ok(kpi.dot[0] === 8 && kpi.dot[1] === 8, '8px色点');
  ok(!kpi.more, '无更多展开入口');
  ok(kpi.vals.join('/') === '￥623.7/￥623.7/￥1863.2/￥1200/￥1200/￥45.2', '默认KPI与种子合计一致');

  // 日期单框＋月历点选起止
  ok((await state()).date === '2026-11-14→2026-11-14', '日期单框默认区间');
  await click('#pcDateTrigger');
  await wait(200);
  const cal = await ev(() => ({
    open: document.getElementById('pcDatePop').classList.contains('show'),
    title: document.getElementById('pcCalTitle').textContent,
    cols: getComputedStyle(document.getElementById('pcCalGrid')).gridTemplateColumns.split(' ').length,
    days: document.querySelectorAll('#pcCalGrid .pcx-cal-day').length,
  }));
  ok(cal.open && cal.title === '2026 年 11 月' && cal.cols === 7 && cal.days === 30, '月历弹出：2026年11月/7列/30日');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/bee-pc-filter-date.png' });
  await click('#pcCalGrid [data-iso="2026-11-10"]');
  await wait(120);
  const midSel = await ev(() => ({
    tip: document.getElementById('pcCalTip').textContent,
    edge: document.querySelector('#pcCalGrid [data-iso="2026-11-10"]').classList.contains('edge'),
    open: document.getElementById('pcDatePop').classList.contains('show'),
  }));
  ok(midSel.tip === '点击选择结束日期' && midSel.edge && midSel.open, '点起点后待终点态');
  await click('#pcCalGrid [data-iso="2026-11-14"]');
  await wait(150);
  ok((await state()).date === '2026-11-10→2026-11-14', '起止点选闭环回填单框');
  ok(!(await ev(() => document.getElementById('pcDatePop').classList.contains('show'))), '选毕自动收起月历');
  await click('#pcQuery');
  await wait(200);
  let s = await state();
  ok(s.rows.length === 3 && s.count === '共 3 条', '区间含11-14命中3条');

  // 区间外 → 0条＋空态＋KPI归零
  await click('#pcDateTrigger');
  await wait(150);
  await click('#pcCalGrid [data-iso="2026-11-01"]');
  await click('#pcCalGrid [data-iso="2026-11-13"]');
  await wait(150);
  await click('#pcQuery');
  await wait(200);
  s = await state();
  ok(s.rows.length === 0 && s.empty && s.count === '共 0 条', '区间外0条＋空态提示');
  const emptyGeo = await ev(() => {
    const w = document.querySelector('[data-view="product-card"] .tbl-wrap').getBoundingClientRect();
    const r = document.querySelector('[data-view="product-card"] .pcx-empty .empty-box p').getBoundingClientRect();
    return { inView: r.left >= w.left && r.right <= w.right, centered: Math.abs((r.left + r.right) / 2 - (w.left + w.right) / 2) < 24 };
  });
  ok(emptyGeo.inView && emptyGeo.centered, '空态提示在可视口内居中不被裁切');
  const stick = await ev(() => {
    const wrap = document.querySelector('[data-view="product-card"] .tbl-wrap');
    wrap.scrollLeft = 500;
    const w = wrap.getBoundingClientRect();
    const r = document.querySelector('[data-view="product-card"] .pcx-empty .empty-box p').getBoundingClientRect();
    const centered = Math.abs((r.left + r.right) / 2 - (w.left + w.right) / 2) < 24;
    wrap.scrollLeft = 0;
    return centered;
  });
  ok(stick, '横滚后空态仍钉在可视口居中');
  ok(s.kpis.every((v) => v === '￥0'), 'KPI随命中行归零');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/bee-pc-filter-empty.png' });

  // 重置还原
  await click('#pcReset');
  await wait(200);
  s = await state();
  ok(s.rows.length === 3 && s.date === '2026-11-14→2026-11-14' && s.kpis[2] === '￥1863.2', '重置还原条件与KPI');
  ok(s.toast.includes('重置'), '重置有反馈');

  // 状态条件真实过滤＋KPI重算
  await setSel('pcStatus', '投放中');
  await click('#pcQuery');
  await wait(200);
  s = await state();
  ok(s.rows.join('/') === '手指套' && s.count === '共 1 条', '状态=投放中命中1条');
  ok(s.kpis.join('/') === '￥216.4/￥216.4/￥800/￥500/￥500/￥0', 'KPI按命中行重算（含历史累计/退款种子）');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/bee-pc-filter-result.png' });
  await click('#pcReset');
  await wait(150);

  // 搜索＋店铺条件
  await ev(() => { document.getElementById('pcQ').value = '银丝'; });
  await click('#pcQuery');
  await wait(200);
  ok((await state()).rows.join('/') === '银丝手套', '搜索命中计划/商品名');
  await click('#pcReset');
  await wait(150);
  await setSel('pcShop', '朋意绾羌百货店');
  await click('#pcQuery');
  await wait(200);
  ok((await state()).rows.join('/') === '保暖口罩', '店铺条件命中对应行');
  await click('#pcReset');
  await wait(150);

  // 页签切换语义保留；头部动作真实
  await click('#pcTabs .pc-tab:nth-child(2)');
  await wait(150);
  const tabOn = await ev(() => document.querySelector('#pcTabs .pc-tab.active').textContent.trim());
  ok(tabOn === '商品计划' && (await state()).rows.length === 3, '页签切换选中态（列表口径不变）');
  await click('#pcCreate');
  await wait(250);
  ok(await ev(() => document.querySelector('[data-view="pc-create-plan"]').classList.contains('show')), '创建计划跳转创建页');
  await ev(() => showPage('product-card', 'product-card'));
  await wait(250);
  await click('#pcRefresh');
  await wait(150);
  ok((await state()).toast.includes('已刷新'), '刷新有反馈');
  await click('#pcExport');
  await wait(150);
  ok((await state()).toast.includes('3 条'), '导出反馈带当前命中数');

  // 其它页不受影响＋侧栏浮层回归
  const other = await ev(() => {
    const sv = document.querySelector('[data-view="sv-launch-data"]');
    return { svSg: !!sv.querySelector('.sg-filter'), svKcards: !!sv.querySelector('.pcx-kcards'), svBar: !!sv.querySelector('.f-bar') };
  });
  ok(!other.svSg && !other.svKcards && other.svBar, '短视频投放数据页保持原样');
  const railR = await ev(() => { const r = document.querySelector('#railNav .rail-item[data-tab="product-card"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(railR.x, railR.y);
  await wait(300);
  ok(await ev(() => getComputedStyle(document.getElementById('sider-product-card')).display === 'flex'), '侧栏hover浮层回归正常');
  await page.mouse.move(1400, 820);
  await wait(400);
  ok(await ev(() => [...document.querySelectorAll('.ht-sider')].every((x) => getComputedStyle(x).display === 'none')), '脱离后浮层收起');

  ok(errors.length === 0, '零控制台错误' + (errors.length ? '：' + errors.join(' | ').slice(0, 300) : ''));
  console.log('----');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });