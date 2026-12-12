/* 成员管理页头重构验证：筛选+动作单行、计数落表底、全部交互保留、岗位管理不受影响 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const ok = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) process.exitCode = 1; };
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
  const rows = () => page.evaluate(() => document.querySelectorAll('.qc-perm-memtbl tbody tr').length);
  const foot = () => page.evaluate(() => document.querySelector('.qc-perm-foot').textContent.trim());
  await clickText('.qc-nav-text', '成员管理');
  await page.waitForTimeout(500);

  /* 1. 布局：单行头＋右对齐动作组＋表底计数 */
  const layout = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const r = (el) => el.getBoundingClientRect();
    const filter = q('.qc-perm-filter'); const acts = q('.qc-perm-acts');
    const footEl = q('.qc-perm-foot'); const wrap = q('.qc-perm-tblwrap'); const main = q('.qc-perm-memmain');
    const ctrls = [...filter.querySelectorAll('.bselect-trigger, .sg-input, .sg-btn, .qc-perm-fclear')];
    const centers = ctrls.map((c) => { const b = r(c); return b.top + b.height / 2; });
    return {
      oldGone: !q('.qc-perm-actrow') && !q('.qc-perm-fcount'),
      ctrlCount: ctrls.length,
      sameRow: Math.max(...centers) - Math.min(...centers) < 2,
      filterH: Math.round(r(filter).height),
      actsFlush: Math.abs(r(acts).right - r(filter).right) < 2,
      actsAfterClear: r(acts).left > r(q('.qc-perm-fclear')).right,
      footBelow: r(footEl).top >= r(wrap).bottom - 2,
      footInside: r(footEl).bottom <= r(main).bottom,
      noHScroll: main.scrollWidth <= main.clientWidth + 1,
    };
  });
  ok('旧两行结构已移除', layout.oldGone);
  ok('7控件同排(实际' + layout.ctrlCount + ')', layout.ctrlCount === 7 && layout.sameRow);
  ok('头部单行高' + layout.filterH + 'px', layout.filterH <= 40);
  ok('动作组右贴边且位于清除条件之后', layout.actsFlush && layout.actsAfterClear);
  ok('计数条在表格下方卡片内', layout.footBelow && layout.footInside);
  ok('主卡无横向溢出', layout.noHScroll);
  ok('初始12人/共12人', (await rows()) === 12 && (await foot()) === '共 12 人');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/qc-perm-header-1-overview.png' });

  /* 2. 搜索＋清除条件 */
  await page.fill('.qc-perm-fkw .sg-input', '张');
  await clickText('.qc-perm-filter .sg-btn', '搜索');
  await page.waitForTimeout(300);
  ok('搜索张→1人', (await rows()) === 1 && (await foot()) === '共 1 人');
  await page.click('.qc-perm-fclear');
  await page.waitForTimeout(300);
  const kwVal = await page.evaluate(() => document.querySelector('.qc-perm-fkw .sg-input').value);
  ok('清除条件→12人且输入清空', (await rows()) === 12 && kwVal === '');

  /* 3. 账号状态筛选 */
  await page.click('.qc-perm-fstatus .bselect-trigger');
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((o) => o.textContent.includes('冻结'));
    opt.click();
  });
  await page.waitForTimeout(300);
  ok('状态冻结→2人', (await rows()) === 2 && (await foot()) === '共 2 人');
  await page.click('.qc-perm-fclear');
  await page.waitForTimeout(300);
  const triggerTxt = await page.evaluate(() => document.querySelector('.qc-perm-fstatus .bselect-text').textContent.trim());
  ok('清除后状态复位账号状态/12人', triggerTxt === '账号状态' && (await rows()) === 12);

  /* 4. 添加成员抽屉开合 */
  await clickText('.qc-perm-acts .sg-btn', '添加成员');
  await page.waitForTimeout(350);
  const drTitle = await page.evaluate(() => document.querySelector('.drawer .d-title')?.textContent.trim());
  ok('添加成员抽屉打开', drTitle === '添加成员');
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.drawer-foot .btn')].find((x) => x.textContent.trim() === '取消');
    b.click();
  });
  await page.waitForTimeout(300);
  ok('抽屉可关闭', await page.evaluate(() => !document.querySelector('.drawer')));

  /* 5. 删除成员随勾选启用 */
  const delDisabled = () => page.evaluate(() => {
    const b = [...document.querySelectorAll('.qc-perm-acts .sg-btn')].find((x) => x.textContent.trim() === '删除成员');
    return b.disabled;
  });
  ok('未勾选时删除成员禁用', await delDisabled());
  await page.evaluate(() => document.querySelector('.qc-perm-memtbl tbody tr input[type="checkbox"]').click());
  await page.waitForTimeout(200);
  ok('勾选后删除成员启用', !(await delDisabled()));
  await page.evaluate(() => document.querySelector('.qc-perm-memtbl tbody tr input[type="checkbox"]').click());
  await page.waitForTimeout(200);

  /* 6. 批量操作菜单（新位置下展开/冻结/解冻闭环） */
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('.qc-perm-memtbl tbody tr')].find((r) => r.textContent.includes('张三'));
    row.querySelector('input[type="checkbox"]').click();
  });
  await page.waitForTimeout(200);
  await clickText('.qc-perm-bulkwrap .sg-btn', '批量操作');
  await page.waitForTimeout(250);
  const menu = await page.evaluate(() => {
    const m = document.querySelector('.qc-perm-bulkmenu');
    if (!m) return null;
    const r = m.getBoundingClientRect();
    const trig = document.querySelector('.qc-perm-bulkwrap .sg-btn').getBoundingClientRect();
    return { below: r.top >= trig.bottom, items: [...m.querySelectorAll('a')].map((a) => a.textContent.trim()) };
  });
  ok('批量菜单在按钮下方展开', !!menu && menu.below && menu.items.join(',') === '批量冻结,批量解冻');
  await page.evaluate(() => {
    const a = [...document.querySelectorAll('.qc-perm-bulkmenu a')].find((x) => x.textContent.trim() === '批量冻结');
    a.click();
  });
  await page.waitForTimeout(400);
  const zStatus1 = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.qc-perm-memtbl tbody tr')].find((r) => r.textContent.includes('张三'));
    return row.querySelector('.qc-perm-status').textContent.trim();
  });
  const toast1 = await page.evaluate(() => document.querySelector('.toast-wrap .toast .msg')?.textContent ?? '');
  ok('批量冻结生效＋提示', zStatus1 === '冻结' && toast1.includes('已批量冻结 1 人'));
  await clickText('.qc-perm-bulkwrap .sg-btn', '批量操作');
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const a = [...document.querySelectorAll('.qc-perm-bulkmenu a')].find((x) => x.textContent.trim() === '批量解冻');
    a.click();
  });
  await page.waitForTimeout(400);
  const zStatus2 = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.qc-perm-memtbl tbody tr')].find((r) => r.textContent.includes('张三'));
    return row.querySelector('.qc-perm-status').textContent.trim();
  });
  ok('批量解冻还原', zStatus2 === '正常');
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('.qc-perm-memtbl tbody tr')].find((r) => r.textContent.includes('张三'));
    row.querySelector('input[type="checkbox"]').click();
  });
  await page.waitForTimeout(200);

  /* 7. 部门树联动 */
  await page.evaluate(() => {
    const n = [...document.querySelectorAll('.qc-perm-dnodebtn')].find((x) => x.textContent.includes('运营'));
    n.click();
  });
  await page.waitForTimeout(300);
  ok('点运营→5人', (await rows()) === 5 && (await foot()) === '共 5 人');
  await page.click('.qc-perm-dall');
  await page.waitForTimeout(300);
  ok('全部成员→12人', (await rows()) === 12);

  /* 8. 岗位管理不受影响 */
  await clickText('.qc-nav-text', '岗位管理');
  await page.waitForTimeout(500);
  ok('岗位管理正常渲染', await page.evaluate(() => !!document.querySelector('.qc-perm-pltab')));
  await clickText('.qc-nav-text', '成员管理');
  await page.waitForTimeout(500);

  /* 9. 头部特写 */
  const box = await page.evaluate(() => {
    const m = document.querySelector('.qc-perm-memmain').getBoundingClientRect();
    return { x: m.x, y: m.y, width: m.width, height: 110 };
  });
  await page.screenshot({ path: 'D:/PM.funion/screenshots/qc-perm-header-2-closeup.png', clip: box });
  ok('控制台零错误', errors.length === 0);
  if (errors.length) console.log(errors.slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });