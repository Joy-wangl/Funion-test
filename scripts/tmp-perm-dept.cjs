/* 权限管理·成员管理 部门改造验证
   覆盖：左树恰为5固定一级部门(运营/仓库/快递/快递/品质/客服)扁平无下级/计数闭合=全部成员12/旧部门清除/
        右表部门列均为新部门(徐佳华·郑婷→运营,刘洋→客服)/点部门筛选右表联动/
        一级部门重命名置灰禁用+提示+点击不弹窗(添加下级/删除保留)/
        变更部门弹窗列5部门无钻取+预选当前+移动到其它部门落库+计数 shift 闭合/
        添加成员部门下拉=5新部门/子级部门可添加可重命名(仅锁一级)/宽窄视口无溢出无控制台错误 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
const DEPTS = ['运营', '仓库', '快递', '快递/品质', '客服'];
const BASE_COUNT = { 运营: 5, 仓库: 1, 快递: 1, '快递/品质': 1, 客服: 4 };
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const wait = (ms) => page.waitForTimeout(ms);
  const click = (sel, text) => page.evaluate(([s, t]) => {
    const els = [...document.querySelectorAll(s)];
    const el = t ? els.find((e) => (e.textContent || '').includes(t)) : els[0];
    if (!el) throw new Error('click target missing: ' + s + ' / ' + t);
    el.click();
  }, [sel, text ?? null]);

  const treeState = () => page.evaluate(() => {
    const all = document.querySelector('.qc-perm-dall');
    const allCount = Number(all?.querySelector('.qc-perm-dcount')?.textContent || 0);
    const nodes = [...document.querySelectorAll('.qc-perm-dnode')].map((n) => ({
      name: n.querySelector('.qc-perm-dname .ell-inner')?.textContent.trim(),
      count: Number(n.querySelector('.qc-perm-dcount')?.textContent || 0),
      root: n.classList.contains('root'),
      hasCaret: !!n.querySelector('.qc-perm-dcaret'),
    }));
    return { allCount, nodes };
  });
  const tableState = () => page.evaluate(() => {
    const rows = [...document.querySelectorAll('.qc-perm-memtbl tbody tr')].filter((tr) => tr.querySelector('.qc-perm-mname'));
    return rows.map((tr) => ({
      name: tr.querySelector('.qc-perm-mname')?.textContent.trim(),
      dept: tr.querySelector('.qc-perm-deptcell')?.textContent.trim(),
      posts: [...tr.querySelectorAll('.qc-perm-posttag')].map((t) => t.textContent.trim()),
    }));
  });
  const openNodeMenu = (nm) => page.evaluate((n) => {
    const node = [...document.querySelectorAll('.qc-perm-dnode')].find((x) => x.querySelector('.qc-perm-dname .ell-inner')?.textContent.trim() === n);
    if (!node) throw new Error('node missing: ' + n);
    node.querySelector('.qc-perm-dmore').click();
  }, nm);
  const menuItems = () => page.evaluate(() => {
    const m = document.querySelector('.qc-perm-dmenu');
    if (!m) return null;
    return [...m.querySelectorAll('a')].map((a) => ({ text: a.textContent.trim(), disabled: a.classList.contains('disabled'), title: a.getAttribute('title') }));
  });
  const closeMenu = () => page.evaluate(() => { const mask = document.querySelector('.qc-perm-dmenumask'); if (mask) mask.click(); });
  const clickMenu = (txt) => page.evaluate((t) => { const a = [...document.querySelectorAll('.qc-perm-dmenu a')].find((x) => x.textContent.trim() === t); if (a) a.click(); }, txt);
  const modalSave = () => page.evaluate(() => { const b = [...document.querySelectorAll('.modal-foot .btn.primary')].pop(); if (b) b.click(); });
  const setModalInput = (v) => page.evaluate((val) => { const inp = document.querySelector('.modal .sg-input'); inp.value = val; inp.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const pageOv = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1600);
  await click('.qc-nav.qc-nav-parent', '权限管理');
  await wait(1000);
  ok(await page.evaluate(() => !!document.querySelector('.qc-perm-memlayout')), '成员管理页渲染');

  /* A. 左树＝5固定一级部门 + 计数闭合 + 旧部门清除 */
  const t0 = await treeState();
  ok(t0.nodes.length === 5 && t0.nodes.every((n) => n.root), '左树恰为5个一级部门 (实' + t0.nodes.length + ')');
  ok(JSON.stringify(t0.nodes.map((n) => n.name)) === JSON.stringify(DEPTS), '部门名＝运营/仓库/快递/快递/品质/客服');
  ok(t0.nodes.every((n) => !n.hasCaret), '五部门扁平无下级');
  ok(t0.allCount === 12, '全部成员=12 (实' + t0.allCount + ')');
  for (const d of DEPTS) { const n = t0.nodes.find((x) => x.name === d); ok(n && n.count === BASE_COUNT[d], d + ' 计数=' + BASE_COUNT[d] + ' (实' + (n && n.count) + ')'); }
  ok(t0.nodes.reduce((s, n) => s + n.count, 0) === t0.allCount, 'Σ部门计数=全部成员');
  ok(!t0.nodes.some((n) => /江西南昌|视频号|淘宝|拼多多|默认部门|一级部门|杭州|长沙|二级部门|三级部门/.test(n.name || '')), '旧部门已清除');

  /* B. 右表部门列均为新部门 */
  const rows0 = await tableState();
  ok(rows0.length === 12, '右表默认12人 (实' + rows0.length + ')');
  ok(rows0.every((r) => DEPTS.includes(r.dept)), '右表部门列均为新部门');
  ok(rows0.find((r) => r.name === '徐佳华')?.dept === '运营', '徐佳华→运营');
  ok(rows0.find((r) => r.name === '郑婷')?.dept === '运营', '郑婷→运营');
  ok(rows0.find((r) => r.name === '刘洋')?.dept === '客服', '刘洋→客服');
  ok(rows0.find((r) => r.name === '赵六')?.dept === '快递/品质', '赵六→快递/品质(斜杠本名)');
  await page.screenshot({ path: OUT + '/perm-member-1600.png', fullPage: true });
  const treeClip = await page.evaluate(() => { const r = document.querySelector('.qc-perm-dtree').getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: r.width + 16, height: Math.min(r.height + 16, 980) }; });
  await page.screenshot({ path: OUT + '/perm-member-tree.png', clip: treeClip });

  /* C. 一级部门重命名锁定 */
  await openNodeMenu('运营'); await wait(260);
  const menu = await menuItems();
  ok(menu && menu.length === 3, '根节点菜单三项 (实' + (menu && menu.length) + ')');
  const ren = menu && menu.find((i) => i.text === '重命名');
  ok(ren && ren.disabled, '一级部门重命名置灰禁用');
  ok(ren && /不可修改/.test(ren.title || ''), '重命名禁用提示「一级部门名称不可修改」');
  ok(menu && menu.some((i) => i.text === '添加下级部门') && menu.some((i) => i.text === '删除部门'), '添加下级/删除保留');
  const menuClip = await page.evaluate(() => { const r = document.querySelector('.qc-perm-dmenu').getBoundingClientRect(); return { x: Math.max(0, r.x - 160), y: Math.max(0, r.y - 10), width: r.width + 180, height: r.height + 20 }; });
  await page.screenshot({ path: OUT + '/perm-member-menu-lock.png', clip: menuClip });
  await clickMenu('重命名'); await wait(260);
  ok(await page.evaluate(() => !document.querySelector('.modal')), '点禁用重命名不弹改名窗');
  await closeMenu(); await wait(220);

  /* D. 点部门筛选右表联动 */
  await click('.qc-perm-dnodebtn', '运营'); await wait(420);
  const rowsYY = await tableState();
  ok(rowsYY.length === 5 && rowsYY.every((r) => r.dept === '运营'), '点运营→右表5人皆运营 (实' + rowsYY.length + ')');
  await click('.qc-perm-dall'); await wait(320);

  /* E. 变更部门：移动到其它部门 */
  await page.evaluate(() => {
    const tr = [...document.querySelectorAll('.qc-perm-memtbl tbody tr')].find((r) => r.querySelector('.qc-perm-mname')?.textContent.trim() === '刘洋');
    const a = [...tr.querySelectorAll('.qc-perm-rops a')].find((x) => x.textContent.trim() === '变更部门');
    a.click();
  });
  await wait(460);
  const picker = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('.qc-perm-dprow')].map((r) => ({ name: r.querySelector('.qc-perm-dpname')?.textContent.trim(), drill: !!r.querySelector('.qc-perm-dpdrill') })),
    sel: document.querySelector('.qc-perm-dpselname')?.textContent.trim(),
  }));
  ok(picker.rows.length === 5 && JSON.stringify(picker.rows.map((r) => r.name)) === JSON.stringify(DEPTS), '变更部门弹窗列5部门');
  ok(picker.rows.every((r) => !r.drill), '弹窗部门无下级钻取(扁平)');
  ok(picker.sel === '客服', '弹窗预选当前部门=客服 (实' + picker.sel + ')');
  await page.screenshot({ path: OUT + '/perm-member-picker.png', clip: await page.evaluate(() => { const r = document.querySelector('.modal').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });
  await page.evaluate(() => { const r = [...document.querySelectorAll('.qc-perm-dprow')].find((x) => x.querySelector('.qc-perm-dpname')?.textContent.trim() === '运营'); r.click(); });
  await wait(220);
  ok(await page.evaluate(() => document.querySelector('.qc-perm-dpselname')?.textContent.trim() === '运营'), '弹窗已选=运营');
  await modalSave(); await wait(460);
  const liu2 = (await tableState()).find((r) => r.name === '刘洋');
  ok(liu2 && liu2.dept === '运营', '刘洋已移动到运营 (实' + (liu2 && liu2.dept) + ')');
  const t1 = await treeState();
  ok(t1.nodes.find((n) => n.name === '运营')?.count === 6, '运营计数5→6');
  ok(t1.nodes.find((n) => n.name === '客服')?.count === 3, '客服计数4→3');
  ok(t1.allCount === 12 && t1.nodes.reduce((s, n) => s + n.count, 0) === 12, '移动后合计仍闭合12');

  /* F. 添加成员部门下拉＝5新部门 */
  await click('.qc-perm-actrow .sg-btn.primary', '添加成员'); await wait(460);
  await page.evaluate(() => {
    const f = [...document.querySelectorAll('.drawer .sg-field')].find((x) => x.querySelector('label')?.textContent.includes('所属部门'));
    f.querySelector('.bselect-trigger').click();
  });
  await wait(280);
  const opts = await page.evaluate(() => [...document.querySelectorAll('.bselect-menu .bselect-opt')].map((o) => o.textContent.trim()));
  ok(opts.length === 5 && DEPTS.every((d) => opts.includes(d)), '添加成员部门下拉=5新部门 (实' + opts.length + ')');
  ok(!opts.some((o) => /江西南昌|视频号|淘宝|拼多多|默认部门/.test(o)), '下拉无旧部门');
  await page.evaluate(() => { const mask = document.querySelector('.drawer-mask'); if (mask) mask.click(); });
  await wait(320);

  /* G. 子级部门可添加可重命名（仅锁一级） */
  await openNodeMenu('运营'); await wait(220);
  await clickMenu('添加下级部门'); await wait(360);
  ok(await page.evaluate(() => !!document.querySelector('.modal')), '添加下级部门弹窗打开');
  await setModalInput('一组'); await wait(160);
  await modalSave(); await wait(400);
  const sub = (await treeState()).nodes.find((n) => n.name === '一组');
  ok(sub && !sub.root, '可添加下级部门(一组,非一级)');
  await openNodeMenu('一组'); await wait(220);
  const subRen = (await menuItems()).find((i) => i.text === '重命名');
  ok(subRen && !subRen.disabled, '子级部门重命名可用(仅锁一级)');
  await clickMenu('重命名'); await wait(320);
  ok(await page.evaluate(() => !!document.querySelector('.modal')), '子级重命名弹窗打开');
  await setModalInput('二组'); await wait(160);
  await modalSave(); await wait(400);
  ok((await treeState()).nodes.some((n) => n.name === '二组'), '子级部门改名生效(一组→二组)');

  /* H. 复位种子 + 宽窄视口 */
  await page.reload({ waitUntil: 'networkidle' }).catch(() => {});
  await wait(1500);
  await click('.qc-nav.qc-nav-parent', '权限管理'); await wait(900);
  ok((await treeState()).nodes.length === 5, '复位后回到5部门种子');
  ok(await pageOv() <= 1, '1600 页面无横向溢出');
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500);
  await page.screenshot({ path: OUT + '/perm-member-1280.png', fullPage: true });
  ok(await pageOv() <= 1, '1280 页面无横向溢出');
  await page.setViewportSize({ width: 900, height: 900 }); await wait(500);
  await page.screenshot({ path: OUT + '/perm-member-900.png', fullPage: true });
  ok(await pageOv() <= 1, '900 页面无横向溢出');

  ok(errors.length === 0, '无控制台错误 (' + errors.length + ')' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  console.log('\n==== ' + pass + '/' + (pass + fail) + ' PASS ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();