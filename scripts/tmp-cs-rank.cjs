/* 接待看板·C方案 右侧占比排行栏验证
   覆盖：排行栏存在(标题+指标切换)/默认接待会话数/全量公司直标名称·数值·占比+条宽=份额/
        Σ占比≈100%·各行占比=值÷合计·降序·排行值=条板对应指标·Σ值=横幅聚合/
        四指标切换重算(含静默/非静默/无需打标，精确匹配防子串误选)/
        公司行可点下钻→组别排行(叶子不可点·Σ≈100%公司合计)·返回复位/
        搜索仅作用左条板·排行恒全量/平台筛选联动重算+下钻复位/
        宽视口双列并排无重叠·窄容器堆叠排行在下/24公司克隆限高内滚动不撑长页面/多视口无页面溢出/无控制台错误 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
const COMPANIES = ['宝妈接待有限公司', '天猫接待有限公司', '星辰接待有限公司'];
const GROUP_N = { 宝妈接待有限公司: 4, 天猫接待有限公司: 2, 星辰接待有限公司: 2 };
const METRICS = ['接待会话数', '非静默打标数', '静默打标数', '无需打标会话数'];
const METRIC_FIELD = { 接待会话数: 'sessions', 非静默打标数: 'taggedNonSilent', 静默打标数: 'taggedSilent', 无需打标会话数: 'noNeed' };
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
  const sum = (arr, k) => arr.reduce((x, r) => x + (r[k] || 0), 0);

  /* 条板态（复用公司块口径）：横幅合计＋公司/组别条六指标 */
  const boardState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const readM = (root) => {
      const ms = [...root.querySelectorAll('.co-m')];
      const v = (i) => num(ms[i]?.querySelector('b')?.textContent);
      return { sessions: v(0), noNeed: v(1), taggedNonSilent: v(2), rateNonSilent: v(3), taggedSilent: v(4), rateSilent: v(5) };
    };
    const sumEl = document.querySelector('.qc-cs-company .co-sum');
    const total = sumEl ? readM(sumEl) : null;
    const rows = [...document.querySelectorAll('.qc-cs-company .co-strip')].map((s) => ({
      level: s.classList.contains('co-strip-drill') ? 'company' : 'group',
      name: s.querySelector('.co-strip-name')?.textContent.trim(), ...readM(s),
    }));
    const back = document.querySelector('.qc-cs-company .qc-detail-back');
    const drilledName = document.querySelector('.qc-cs-company .qc-detail-name')?.textContent.trim() || null;
    return { view: back ? 'groups' : 'companies', drilledName, total, rows };
  });

  /* 排行态：当前指标＋各行名称/数值/占比/条宽/可下钻/色点＋列表限高滚动 */
  const rankState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const panel = document.querySelector('.qc-cs-company .co-rank');
    if (!panel) return null;
    const metric = panel.querySelector('.co-rank-sel .bselect-text')?.textContent.trim() || null;
    const rows = [...panel.querySelectorAll('.co-rank-row')].map((r) => {
      const bar = r.querySelector('.co-rank-track > i');
      return {
        name: r.querySelector('.co-rank-name')?.textContent.trim(),
        value: num(r.querySelector('.co-rank-val')?.textContent),
        pct: num(r.querySelector('.co-rank-pct')?.textContent),
        barW: bar ? parseFloat(bar.style.width) : null,
        barColor: bar ? bar.style.background : null,
        drill: r.classList.contains('co-rank-drill'),
        dot: !!r.querySelector('.co-dot'),
      };
    });
    const list = panel.querySelector('.co-rank-list');
    const cs = list ? getComputedStyle(list) : null;
    return { metric, rows, empty: !!panel.querySelector('.co-rank-empty'), maxH: cs?.maxHeight, ovY: cs?.overflowY, scrollable: list ? list.scrollHeight > list.clientHeight : false, clientH: list?.clientHeight, scrollH: list?.scrollHeight };
  });

  const pickBubble = async (sel, label) => {
    await click(sel + ' .bselect-trigger'); await wait(220);
    await page.evaluate((lb) => { const o = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.textContent || '').includes(lb)); if (!o) throw new Error('opt missing ' + lb); o.click(); }, label);
    await wait(400);
  };
  /* 指标精确匹配（静默打标数 是 非静默打标数 子串，须 === 防误选） */
  const pickRankMetric = async (label) => {
    await click('.co-rank-sel .bselect-trigger'); await wait(220);
    await page.evaluate((lb) => { const o = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === lb); if (!o) throw new Error('rank metric missing ' + lb); o.click(); }, label);
    await wait(420);
  };
  const drillRank = (nm) => page.evaluate((n) => { const r = [...document.querySelectorAll('.qc-cs-company .co-rank-row.co-rank-drill')].find((x) => (x.querySelector('.co-rank-name')?.textContent || '').includes(n)); if (!r) throw new Error('rank drill row missing ' + n); r.click(); }, nm);
  const back = () => page.evaluate(() => { const b = document.querySelector('.qc-cs-company .qc-detail-back'); if (!b) throw new Error('back missing'); b.click(); });
  const setSearch = (v) => page.evaluate((val) => { const inp = document.querySelector('.qc-cs-company .co-search-input'); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(inp, val); inp.dispatchEvent(new Event('input', { bubbles: true })); }, v);

  /* 排行闭合：Σ值=横幅聚合·Σ占比≈100·各行占比=值÷合计·条宽=占比·降序·值=条板对应指标 */
  const rankClosure = (rk, bd, tag) => {
    const field = METRIC_FIELD[rk.metric];
    const rows = rk.rows; const tot = bd.total[field];
    ok(Math.abs(sum(rows, 'value') - tot) < 0.5, tag + ' Σ排行值=横幅' + rk.metric + ' (' + sum(rows, 'value') + '=' + tot + ')');
    ok(Math.abs(sum(rows, 'pct') - 100) < 0.3, tag + ' Σ占比≈100% (' + sum(rows, 'pct').toFixed(2) + ')');
    ok(rows.every((r) => Math.abs(r.pct - (tot ? (r.value / tot) * 100 : 0)) < 0.06), tag + ' 各行占比=值÷合计');
    ok(rows.every((r) => r.barW != null && Math.abs(r.barW - r.pct) < 0.1), tag + ' 条宽=占比份额');
    ok(rows.every((r, i) => i === 0 || rows[i - 1].value >= r.value), tag + ' 降序排列');
    ok(rows.every((r) => { const s = bd.rows.find((x) => x.name === r.name); return s && s[field] === r.value; }), tag + ' 排行值=条板对应指标');
  };

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(1200);

  /* 1. 排行栏存在＋标题＋指标切换＋默认指标 */
  ok(await page.evaluate(() => !!document.querySelector('.qc-cs-company .co-rank')), '右侧占比排行栏存在');
  ok(await page.evaluate(() => (document.querySelector('.qc-cs-company .co-rank-title')?.textContent || '').includes('占比排行')), '排行栏标题=占比排行');
  ok(await page.evaluate(() => !!document.querySelector('.qc-cs-company .co-rank-sel .bselect-trigger')), '排行栏指标切换胶囊存在');
  const base = await boardState(); const rk0 = await rankState();
  ok(rk0.metric === '接待会话数', '默认指标=接待会话数 (实' + rk0.metric + ')');
  ok(rk0.rows.length === 3 && rk0.rows.every((r) => r.drill && r.dot), '默认三公司行均色点+可下钻');
  ok(rk0.rows.every((r) => r.name && r.value > 0 && r.pct > 0 && r.barW > 0), '各行直标名称·数值·占比+条宽有值');
  ok(await page.evaluate(() => { const o = document.querySelector('.co-rank-sel'); return !!o; }), '指标切换器挂载');
  /* 指标选项齐四（打开核对） */
  await click('.co-rank-sel .bselect-trigger'); await wait(220);
  const optLabels = await page.evaluate(() => [...document.querySelectorAll('.bselect-menu .bselect-opt .bselect-label')].map((e) => e.textContent.trim()));
  ok(JSON.stringify(optLabels) === JSON.stringify(METRICS), '指标选项齐四且顺序正确 (' + optLabels.join('/') + ')');
  await page.evaluate(() => document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))); await wait(200);

  /* 2. 默认闭合（接待会话数） */
  rankClosure(rk0, base, '默认会话');

  /* 3. 四指标切换重算＋闭合（精确匹配） */
  for (const m of METRICS) {
    await pickRankMetric(m);
    const rk = await rankState(); const bd = await boardState();
    ok(rk.metric === m, '切换指标=' + m + ' (实' + rk.metric + ')');
    rankClosure(rk, bd, '指标' + m);
  }
  await pickRankMetric('接待会话数');

  /* 4. 公司行下钻→组别排行（叶子不可点）＋返回 */
  for (const nm of COMPANIES) {
    const compRow = base.rows.find((r) => r.name.includes(nm));
    await drillRank(nm); await wait(380);
    const bd = await boardState(); const rk = await rankState();
    ok(bd.view === 'groups' && bd.drilledName === nm, nm + ' 点排行公司行下钻(标题=公司名)');
    ok(rk.rows.length === GROUP_N[nm], nm + ' 排行组别行数=' + GROUP_N[nm] + ' (实' + rk.rows.length + ')');
    ok(rk.rows.every((r) => !r.drill && r.dot), nm + ' 组别排行行＝色点叶子(不可下钻)');
    rankClosure(rk, bd, nm + '组别会话');
    /* 组别行点击不改变视图 */
    await page.evaluate(() => { const r = document.querySelector('.qc-cs-company .co-rank-row'); r && r.click(); }); await wait(200);
    ok((await boardState()).drilledName === nm, nm + ' 组别排行行点击无下钻(叶子)');
    await back(); await wait(320);
    const b2 = await boardState(); const r2 = await rankState();
    ok(b2.view === 'companies' && r2.rows.length === 3 && r2.rows.every((r) => r.drill), nm + ' 返回复位公司排行');
  }

  /* 5. 搜索仅作用左条板·排行恒全量 */
  await setSearch('宝妈'); await wait(300);
  const bdS = await boardState(); const rkS = await rankState();
  ok(bdS.rows.length === 1 && bdS.rows[0].name.includes('宝妈'), '搜索宝妈→左条板仅1公司');
  ok(rkS.rows.length === 3, '搜索不影响右排行(恒全量3行 实' + rkS.rows.length + ')');
  const bannerSessions = await page.evaluate(() => { const m = document.querySelector('.qc-cs-company .co-sum .co-m-sess b')?.textContent || '0'; return Number(m.replace(/,/g, '')); });
  ok(Math.abs(sum(rkS.rows, 'value') - bannerSessions) < 0.5, '搜索态排行Σ值=横幅会话(恒全量 ' + sum(rkS.rows, 'value') + '=' + bannerSessions + ')');
  ok(Math.abs(sum(rkS.rows, 'pct') - 100) < 0.3, '搜索态排行Σ占比≈100% (' + sum(rkS.rows, 'pct').toFixed(2) + ')');
  await setSearch('zzz不存在'); await wait(250);
  ok((await boardState()).rows.length === 0 && (await rankState()).rows.length === 3, '无匹配→左空态·右排行仍全量');
  await setSearch(''); await wait(250);
  ok((await rankState()).rows.length === 3, '清除搜索→排行三公司');

  /* 6. 平台筛选联动重算＋下钻复位 */
  await drillRank('宝妈接待有限公司'); await wait(300);
  ok((await boardState()).view === 'groups', '筛选前排行处于下钻态');
  await pickBubble('.qc-cs-plat-sel', '天猫');
  const bdP = await boardState(); const rkP = await rankState();
  ok(bdP.view === 'companies' && rkP.rows.length === 3 && rkP.rows.every((r) => r.drill), '平台筛选复位排行下钻态');
  ok(sum(rkP.rows, 'value') > 0 && sum(rkP.rows, 'value') < sum(rk0.rows, 'value'), '平台=天猫 排行会话收敛 (' + sum(rk0.rows, 'value') + '→' + sum(rkP.rows, 'value') + ')');
  rankClosure(rkP, bdP, '平台天猫');
  await pickBubble('.qc-cs-plat-sel', '全部'); await wait(300);
  ok(Math.abs(sum((await rankState()).rows, 'value') - sum(rk0.rows, 'value')) < 0.5, '平台恢复全部 排行会话复原');

  /* 7. 宽视口双列并排：排行在条板右侧·无重叠·条板无横向溢出 */
  const wide = await page.evaluate(() => {
    const body = document.querySelector('.qc-cs-company .co-body');
    const strips = document.querySelector('.qc-cs-company .co-strips');
    const rank = document.querySelector('.qc-cs-company .co-rank');
    const sr = strips.getBoundingClientRect(); const rr = rank.getBoundingClientRect();
    const blockW = document.querySelector('.qc-cs-company').getBoundingClientRect().width;
    return { dir: getComputedStyle(body).flexDirection, blockW: Math.round(blockW), rankRightOf: rr.left >= sr.right - 2, sameRow: Math.abs(rr.top - sr.top) < 4, rankW: Math.round(rr.width), stripsOv: strips.scrollWidth - strips.clientWidth };
  });
  console.log('  [wide1600] blockW=' + wide.blockW + ' dir=' + wide.dir + ' rankW=' + wide.rankW + ' stripsOv=' + wide.stripsOv);
  ok(wide.dir === 'row', '1600 双列并排(flex row)');
  ok(wide.rankRightOf && wide.sameRow, '1600 排行在条板右侧同行无重叠');
  ok(wide.stripsOv <= 1, '1600 左条板无横向溢出(ov=' + wide.stripsOv + ')');
  const rankStyle = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.qc-cs-company .co-rank')); return { bg: s.backgroundColor, border: s.borderTopWidth, radius: s.borderTopLeftRadius, shadow: s.boxShadow }; });
  ok(rankStyle.bg === 'rgb(255, 255, 255)' && rankStyle.border === '1px' && rankStyle.radius === '12px' && rankStyle.shadow !== 'none', '排行栏白底1px描边12圆角轻阴影(同条板语言)');

  /* 8. 截图（双列/下钻/指标切换） */
  await page.screenshot({ path: OUT + '/cs-rank-1600.png', fullPage: true });
  const blockClip = () => page.evaluate(() => { const r = document.querySelector('.qc-cs-company').getBoundingClientRect(); return { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 40), width: Math.min(r.width + 32, 2560), height: r.height + 56 }; });
  await page.screenshot({ path: OUT + '/cs-rank-block.png', clip: await blockClip() });
  await pickRankMetric('非静默打标数');
  await page.screenshot({ path: OUT + '/cs-rank-metric.png', clip: await blockClip() });
  await pickRankMetric('接待会话数');
  await drillRank('宝妈接待有限公司'); await wait(380);
  await page.screenshot({ path: OUT + '/cs-rank-drill.png', clip: await blockClip() });
  await back(); await wait(320);

  /* 9. 24公司克隆：排行限高内滚动不撑长页面·末行可达 */
  const many = await page.evaluate(() => {
    const list = document.querySelector('.qc-cs-company .co-rank-list');
    const first = list.querySelector('.co-rank-row');
    for (let i = 0; i < 21; i++) { const c = first.cloneNode(true); c.classList.remove('co-rank-drill'); list.appendChild(c); }
    const rows = [...list.querySelectorAll('.co-rank-row')];
    const r = { n: rows.length, clientH: list.clientHeight, scrollH: list.scrollHeight, scrollable: list.scrollHeight > list.clientHeight, maxH: getComputedStyle(list).maxHeight };
    document.querySelector('.qc-cs-company').scrollIntoView({ block: 'center' });
    return r;
  });
  await wait(300);
  ok(many.n === 24, '24公司排行行克隆 (实' + many.n + ')');
  ok(many.scrollable && many.clientH <= 414, '24公司排行限高内滚动不撑长页面 (clientH=' + many.clientH + ',scrollH=' + many.scrollH + ',maxH=' + many.maxH + ')');
  const reach = await page.evaluate(() => { const l = document.querySelector('.qc-cs-company .co-rank-list'); l.scrollTop = l.scrollHeight; const rows = [...l.querySelectorAll('.co-rank-row')]; const last = rows[rows.length - 1].getBoundingClientRect(); const lr = l.getBoundingClientRect(); return { reached: last.bottom <= lr.bottom + 2 && last.top >= lr.top - 2, scrollTop: l.scrollTop }; });
  ok(reach.reached && reach.scrollTop > 0, '排行滚动到底末行可见 (scrollTop=' + Math.round(reach.scrollTop) + ')');
  await page.screenshot({ path: OUT + '/cs-rank-many.png', clip: await blockClip() });
  await page.evaluate(() => { const l = document.querySelector('.qc-cs-company .co-rank-list'); [...l.querySelectorAll('.co-rank-row')].slice(3).forEach((r) => r.remove()); l.scrollTop = 0; }); await wait(200);

  /* 10. 多视口：窄容器堆叠（排行在条板下方）＋无页面溢出 */
  const pageOv = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const stackState = () => page.evaluate(() => {
    const body = document.querySelector('.qc-cs-company .co-body');
    const strips = document.querySelector('.qc-cs-company .co-strips').getBoundingClientRect();
    const rank = document.querySelector('.qc-cs-company .co-rank').getBoundingClientRect();
    return { dir: getComputedStyle(body).flexDirection, rankBelow: rank.top >= strips.bottom - 2, fullWidth: Math.abs(rank.width - strips.width) < 4, blockW: Math.round(document.querySelector('.qc-cs-company').getBoundingClientRect().width) };
  });
  await page.setViewportSize({ width: 2048, height: 1200 }); await wait(500);
  ok((await stackState()).dir === 'row' && await pageOv() <= 1, '2048 双列并排+无页面溢出');
  await page.screenshot({ path: OUT + '/cs-rank-2048.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500);
  const st1280 = await stackState();
  console.log('  [1280] blockW=' + st1280.blockW + ' dir=' + st1280.dir);
  ok(st1280.dir === 'column' && st1280.rankBelow && st1280.fullWidth, '1280 窄容器堆叠排行在条板下方全宽');
  ok(await pageOv() <= 1, '1280 无页面横向溢出');
  await page.screenshot({ path: OUT + '/cs-rank-1280.png', fullPage: true });
  await page.setViewportSize({ width: 900, height: 900 }); await wait(500);
  const st900 = await stackState();
  ok(st900.dir === 'column' && st900.rankBelow, '900 堆叠排行在下');
  ok(await pageOv() <= 1, '900 无页面横向溢出');
  await page.screenshot({ path: OUT + '/cs-rank-900.png', fullPage: true });

  ok(errors.length === 0, '无控制台错误 (' + errors.length + ')' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  console.log('\n==== ' + pass + '/' + (pass + fail) + ' PASS ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();