/* 接待明细 手动查询（草稿 draft＋已应用 applied）：组别即小组不新增重复字段，新增「查询」按钮，条件点查询才生效。
   覆盖：看板无查询钮·看板平台即时生效(无需查询)·明细预填公司+组别仍生效·
        改公司/客服控件仅改草稿行不变·点查询才提交并回第1页·翻页后改草稿页码不变·查询后页码复位·
        客服姓名查询生效·明细跳转Σ会话=看板组别卡(闭合)·1600六列(5条件+按钮)·1280两列回绕按钮可见无溢出·无控制台错误 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
const COMPANIES = ['宝妈接待有限公司', '天猫接待有限公司', '星辰接待有限公司', '云锦接待有限公司', '启明接待有限公司', '澜庭接待有限公司', '悦达接待有限公司', '恒信接待有限公司', '嘉禾接待有限公司', '北辰接待有限公司'];
const GROUP_N = Object.fromEntries(COMPANIES.map((c, i) => [c, 2 + (i % 2)]));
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
  const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };

  const boardState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const present = !!document.querySelector('.qc-cs-company');
    const cards = [...document.querySelectorAll('.qc-cs-company .co-card')].map((c) => ({
      name: c.querySelector('.co-card-name')?.textContent.trim(),
      sessions: num(c.querySelector('.co-card-base .co-m-sess b')?.textContent),
      drill: c.classList.contains('co-card-drill'),
      hasDetail: !!c.querySelector('.co-card-detail'),
    }));
    const queryBtns = document.querySelectorAll('.qc-rv-ov .sg-query-btn').length;
    return { present, cards, queryBtns, view: document.querySelector('.qc-cs-company .qc-detail-back') ? 'groups' : 'companies' };
  });

  const listState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const tbl = document.querySelector('.qc-cs-table');
    if (!tbl) return { present: false };
    const fieldVal = (lb) => {
      const f = [...document.querySelectorAll('.sg-filter .sg-field')].find((x) => (x.querySelector('label')?.textContent || '').trim() === lb);
      if (!f) return null;
      const bt = f.querySelector('.bselect-text');
      if (bt) return bt.textContent.trim();
      return f.querySelector('input')?.value ?? null;
    };
    const rows = [...tbl.querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('.qc-cs-name')).map((tr) => {
      const td = [...tr.querySelectorAll('td')];
      return { name: td[0].querySelector('.qc-cs-name')?.textContent.trim(), company: td[0].querySelectorAll('.qc-cs-sub')[0]?.textContent.trim(), group: td[1]?.textContent.trim(), sessions: num(td[2]?.textContent) };
    });
    const filterLabels = [...document.querySelectorAll('.sg-filter .sg-field > label')].map((l) => l.textContent.trim());
    const gridCols = (() => { const g = document.querySelector('.sg-filter .sg-grid'); return g ? getComputedStyle(g).gridTemplateColumns.trim().split(/\s+/).length : 0; })();
    const qbtn = document.querySelector('.sg-filter .sg-query-btn');
    const queryBtn = qbtn ? { text: qbtn.textContent.trim(), visible: !!qbtn.offsetParent } : null;
    const activePage = document.querySelector('.ib-pagebtn.active')?.textContent.trim() || '1';
    const hasPagination = !!document.querySelector('.ib-pagination');
    const declared = num(document.querySelector('.ib-pageinfo')?.textContent || '');
    return { present: true, filters: { company: fieldVal('公司'), group: fieldVal('组别'), agent: fieldVal('客服'), plat: fieldVal('平台'), rtype: fieldVal('接待类型') }, rows, filterLabels, gridCols, queryBtn, activePage, hasPagination, declared };
  });
  const sig = (L) => JSON.stringify({ names: L.rows.map((r) => r.name), sum: L.rows.reduce((s, r) => s + r.sessions, 0), count: L.rows.length });

  const drillCard = (nm) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card.co-card-drill')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').includes(n)); if (!c) throw new Error('card drill missing ' + n); c.click(); }, nm);
  const clickDetail = (groupName) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').trim() === n); const d = c.querySelector('.co-card-detail'); if (!d) throw new Error('detail missing ' + n); d.click(); }, groupName);
  const navSub = (t) => click('.qc-nav.qc-subnav', t);
  const pickFilter = async (lb, opt) => {
    await page.evaluate((l) => { const f = [...document.querySelectorAll('.sg-filter .sg-field')].find((x) => (x.querySelector('label')?.textContent || '').trim() === l); if (!f) throw new Error('field missing ' + l); f.querySelector('.bselect-trigger').click(); }, lb);
    await wait(220);
    await page.evaluate((o) => { const el = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === o); if (!el) throw new Error('opt missing ' + o); el.click(); }, opt);
    await wait(360);
  };
  const boardPlatOpts = async () => {
    await page.evaluate(() => document.querySelector('.qc-cs-plat-sel .bselect-trigger').click());
    await wait(220);
    const opts = await page.evaluate(() => [...document.querySelectorAll('.bselect-menu .bselect-opt .bselect-label')].map((x) => x.textContent.trim()));
    return opts;
  };
  const pickBoardPlat = async (opt) => {
    await page.evaluate((o) => { const el = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === o); if (!el) throw new Error('board plat opt missing ' + o); el.click(); }, opt);
    await wait(420);
  };
  const runQuery = async () => { await page.evaluate(() => { const b = document.querySelector('.sg-filter .sg-query-btn'); if (!b) throw new Error('query btn missing'); b.click(); }); await wait(420); };
  const fillAgent = async (v) => { await page.fill('.sg-filter .sg-field:nth-child(3) .sg-input', v); await wait(300); };
  const clearAgent = async () => { await page.evaluate(() => { const b = document.querySelector('.sg-filter .sg-field:nth-child(3) .sg-clear'); if (b) b.click(); }); await wait(260); };
  const gotoPage = async (n) => { await page.evaluate((p) => { const b = [...document.querySelectorAll('.ib-pages .ib-pagebtn')].find((x) => x.textContent.trim() === String(p)); if (!b) throw new Error('page btn missing ' + p); b.click(); }, n); await wait(320); };
  const ensureAllRows = async () => {
    const has = await page.evaluate(() => !!document.querySelector('.ib-page-size'));
    if (has) {
      await page.evaluate(() => document.querySelector('.ib-page-size .bselect-trigger').click());
      await wait(200);
      await page.evaluate(() => { const el = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === '100条/页'); if (el) el.click(); });
      await wait(360);
    }
  };

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(1200);

  /* A. 看板：无查询钮·平台即时生效（无需查询） */
  const b0 = await boardState();
  ok(b0.present && b0.view === 'companies' && b0.cards.length === 10, '看板10公司卡(回归)');
  ok(b0.queryBtns === 0, '看板无查询按钮(查询仅明细)');
  const sum0 = b0.cards.reduce((s, c) => s + c.sessions, 0);
  const platOpts = await boardPlatOpts();
  const aPlat = platOpts.find((p) => p !== '全部');
  await pickBoardPlat(aPlat);
  const b1 = await boardState();
  const sum1 = b1.cards.reduce((s, c) => s + c.sessions, 0);
  ok(sum1 < sum0, '看板平台即时生效无需查询 (' + aPlat + ': ' + sum0 + '→' + sum1 + ')');
  await boardPlatOpts(); await pickBoardPlat('全部');

  /* B. 明细预填＋公司草稿不即时生效＋查询提交 */
  const CO = '天猫接待有限公司';
  await drillCard(CO); await wait(400);
  const bg = await boardState();
  ok(bg.view === 'groups' && bg.cards.every((c) => c.hasDetail), CO + ' 组别卡有明细钮');
  const g0 = bg.cards[0];
  await clickDetail(g0.name); await wait(500);
  const L0 = await listState();
  ok(L0.present, '接待明细列表可见');
  ok(L0.queryBtn && L0.queryBtn.text === '查询' && L0.queryBtn.visible, '明细新增「查询」按钮可见');
  ok(JSON.stringify(L0.filterLabels) === JSON.stringify(['公司', '组别', '客服', '平台', '接待类型']), '五条件标签齐·组别即小组未新增重复字段 实' + L0.filterLabels.join('/'));
  ok(L0.gridCols === 6, '1600 筛选六列(5条件+查询按钮) 实' + L0.gridCols);
  ok(L0.filters.company === CO && L0.filters.group === g0.name, '明细跳转预填公司+组别 (' + L0.filters.company + '/' + L0.filters.group + ')');
  ok(L0.rows.length > 0 && L0.rows.every((r) => r.company === CO && r.group === g0.name), '初始行均=' + CO + '/' + g0.name);
  const sig0 = sig(L0);

  /* 改公司→全部（仅草稿）：控件显示全部，但行不变 */
  await pickFilter('公司', '全部');
  const L1 = await listState();
  ok(L1.filters.company === '全部' && L1.filters.group === '全部', '公司控件改全部(草稿) 实' + L1.filters.company + '/' + L1.filters.group);
  ok(sig(L1) === sig0, '未点查询行不变(公司草稿不即时生效)');

  /* 改客服姓名（仅草稿）：行仍不变 */
  await fillAgent('张');
  const L1b = await listState();
  ok(L1b.filters.agent === '张', '客服控件输入张(草稿)');
  ok(sig(L1b) === sig0, '未点查询行不变(客服草稿不即时生效)');
  await clearAgent();

  /* 点查询：提交草稿→跨公司行刷新＋回第1页 */
  await runQuery();
  const L2 = await listState();
  ok(L2.filters.company === '全部', '查询后公司=全部生效');
  ok([...new Set(L2.rows.map((r) => r.company))].length > 1, '查询后跨多公司(行已刷新)');
  ok(sig(L2) !== sig0, '查询后行集合变化(草稿提交)');
  ok(L2.activePage === '1', '查询后回第1页');
  await page.screenshot({ path: OUT + '/cs-staged-query-1600.png', fullPage: true });

  /* C. 翻页后改草稿页码不变；查询后页码复位 */
  ok(L2.hasPagination, '全部公司多页(分页可见)');
  if (L2.hasPagination) {
    await gotoPage(2);
    const Lp2 = await listState();
    ok(Lp2.activePage === '2', '翻到第2页');
    const sigP2 = sig(Lp2);
    await pickFilter('公司', CO);
    const Lp2b = await listState();
    ok(Lp2b.activePage === '2', '改公司草稿页码不变(仍第2页)');
    ok(sig(Lp2b) === sigP2, '改公司草稿第2页行不变');
    await runQuery();
    const Lq = await listState();
    ok(Lq.activePage === '1', '查询后页码复位第1页');
    ok(Lq.filters.company === CO && Lq.rows.every((r) => r.company === CO), '查询后公司=' + CO + '生效');
  }

  /* D. 客服姓名查询生效（草稿→查询） */
  const Ld0 = await listState();
  const targetName = Ld0.rows[0].name;
  const sigD0 = sig(Ld0);
  await fillAgent(targetName);
  const Ld1 = await listState();
  ok(sig(Ld1) === sigD0, '输入客服姓名未查询行不变');
  await runQuery();
  const Ld2 = await listState();
  ok(Ld2.rows.length >= 1 && Ld2.rows.every((r) => r.name.includes(targetName)), '查询后仅匹配客服姓名 (' + targetName + '→' + Ld2.rows.length + '行)');
  ok(sig(Ld2) !== sigD0, '客服姓名查询行已刷新');

  /* E. 明细跳转预填闭合：Σ会话=看板组别卡 */
  await navSub('接待看板'); await wait(500);
  await drillCard('星辰接待有限公司'); await wait(380);
  const bg3 = await boardState();
  await clickDetail(bg3.cards[0].name); await wait(450); await ensureAllRows();
  const L6 = await listState();
  ok(L6.filters.company === '星辰接待有限公司' && L6.filters.group === bg3.cards[0].name, '再次明细预填公司+组别(承接看板)');
  ok(L6.rows.reduce((s, r) => s + r.sessions, 0) === bg3.cards[0].sessions, 'Σ列表会话=看板组别卡(闭合 ' + L6.rows.reduce((s, r) => s + r.sessions, 0) + '=' + bg3.cards[0].sessions + ')');
  ok(L6.rows.every((r) => r.group === bg3.cards[0].name), '预填行组别均=' + bg3.cards[0].name);

  /* F. 1280 窄视口：两列回绕·查询按钮可见·无横向溢出 */
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500);
  const L8 = await listState();
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(L8.gridCols === 2, '1280 筛选两列回绕 (实' + L8.gridCols + ')');
  ok(L8.queryBtn && L8.queryBtn.visible, '1280 查询按钮可见');
  ok(ov <= 1, '1280 页面无横向溢出 (ov=' + ov + ')');
  await page.screenshot({ path: OUT + '/cs-staged-query-1280.png', fullPage: true });

  const mine = errors.filter((e) => !/QcPermMember|POST_TYPES/.test(e));
  const unrelated = errors.filter((e) => /QcPermMember|POST_TYPES/.test(e));
  if (unrelated.length) console.log('  [note] 排除无关在制品报错 ' + unrelated.length + ' 条(QcPermMember.vue，用户并行WIP)');
  ok(mine.length === 0, '本次模块无控制台错误 (' + mine.length + ')' + (mine.length ? ': ' + mine.slice(0, 3).join(' | ') : ''));
  console.log('\n==== ' + pass + '/' + (pass + fail) + ' PASS ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();