/* 接待看板·公司块改版验证：每行两公司复合卡（数·率同置，含未打标）＋右侧公司占比饼图＋10公司
   覆盖：卡阵2列10公司/复合卡基线(会话+无需打标)+打标·未打标双格(数·率同格+占比条)+静默脚行/
        未打标=分母−打标·率互补≈100·条宽=率/Σ公司各指标=横幅聚合(对账闭合)/
        饼图存在(环形+图例直标数值·占比)·10扇区·Σ占比≈100·各扇区值=卡对应指标·Σ=横幅·降序·环心=合计/
        五指标切换重算(含未打标，精确匹配防子串误选)/
        公司卡下钻→组别卡(叶子不可点·Σ组=公司)·饼图扇区/图例下钻同公司·返回复位/
        搜索仅作用左卡阵·饼图恒全量/平台筛选联动重算+下钻复位/
        宽视口卡左饼右无重叠·卡阵限高内滚不撑长页面·末卡可达/窄容器堆叠饼在下/多视口无页面溢出/无控制台错误 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
const COMPANIES = ['宝妈接待有限公司', '天猫接待有限公司', '星辰接待有限公司', '云锦接待有限公司', '启明接待有限公司', '澜庭接待有限公司', '悦达接待有限公司', '恒信接待有限公司', '嘉禾接待有限公司', '北辰接待有限公司'];
const GROUP_N = Object.fromEntries(COMPANIES.map((c, i) => [c, 2 + (i % 2)]));
const METRICS = ['接待会话数', '非静默打标数', '非静默未打标数', '静默打标数', '无需打标会话数'];
const METRIC_FIELD = { 接待会话数: 'sessions', 非静默打标数: 'taggedNonSilent', 非静默未打标数: 'untaggedNonSilent', 静默打标数: 'taggedSilent', 无需打标会话数: 'noNeed' };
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

  /* 卡阵态：横幅合计＋公司/组别复合卡（基线会话/无需打标＋打标·未打标双格数率条＋静默脚行数率）＋列数 */
  const cardState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const sumEl = document.querySelector('.qc-cs-company .co-sum');
    const bm = sumEl ? [...sumEl.querySelectorAll('.co-m')] : [];
    const bv = (i) => num(bm[i]?.querySelector('b')?.textContent);
    const total = sumEl ? { sessions: bv(0), noNeed: bv(1), taggedNonSilent: bv(2), rateNonSilent: bv(3), taggedSilent: bv(4), rateSilent: bv(5) } : null;
    if (total) total.untaggedNonSilent = total.sessions - total.noNeed - total.taggedNonSilent;
    const cellRead = (cell) => ({
      count: num(cell?.querySelector('.co-cell-v b')?.textContent),
      rate: num(cell?.querySelector('.co-cell-v em')?.textContent),
      barW: parseFloat(cell?.querySelector('.co-bar > i')?.style.width || '0'),
      hasBoth: !!cell?.querySelector('.co-cell-v b') && !!cell?.querySelector('.co-cell-v em'),
    });
    const cards = [...document.querySelectorAll('.qc-cs-company .co-card')].map((c) => {
      const base = [...c.querySelectorAll('.co-card-base .co-m')];
      const cells = [...c.querySelectorAll('.co-card-pair .co-cell')];
      const foot = c.querySelector('.co-card-foot');
      return {
        level: c.classList.contains('co-card-drill') ? 'company' : 'group',
        name: c.querySelector('.co-card-name')?.textContent.trim(),
        meta: c.querySelector('.co-card-meta')?.textContent.trim(),
        dot: !!c.querySelector('.co-dot'),
        sessions: num(base[0]?.querySelector('b')?.textContent),
        noNeed: num(base[1]?.querySelector('b')?.textContent),
        tagged: cellRead(cells[0]),
        untagged: cellRead(cells[1]),
        silentCount: num(foot?.querySelector('b')?.textContent),
        silentRate: num(foot?.querySelector('em')?.textContent),
        cellN: cells.length,
      };
    });
    const back = document.querySelector('.qc-cs-company .qc-detail-back');
    const drilledName = document.querySelector('.qc-cs-company .qc-detail-name')?.textContent.trim() || null;
    const grid = document.querySelector('.qc-cs-company .co-cards');
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length : 0;
    const empty = !!document.querySelector('.qc-cs-company .co-cards-empty');
    return { view: back ? 'groups' : 'companies', drilledName, total, cards, cols, empty };
  });

  /* 饼图态：当前指标＋图例(名称/数值/占比/显隐)＋扇区数＋环心合计/标签＋图例限高滚动 */
  const pieState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const panel = document.querySelector('.qc-cs-company .co-pie');
    if (!panel) return null;
    const metric = panel.querySelector('.co-pie-sel .bselect-text')?.textContent.trim() || null;
    const legs = [...panel.querySelectorAll('.pie-leg')].map((l) => {
      const v = l.querySelector('.pie-leg-v');
      const vt = v?.textContent || '';
      const name = (l.textContent || '').replace(vt, '').trim();
      const parts = vt.split('·');
      return { name, value: num(parts[0]), pct: num(parts[1]), off: l.classList.contains('off'), dot: !!l.querySelector('i') };
    });
    const legend = panel.querySelector('.pie-legend');
    const cs = legend ? getComputedStyle(legend) : null;
    return {
      metric, legs,
      sliceN: panel.querySelectorAll('.pie-slice').length,
      centerTotal: num(panel.querySelector('.pie-total')?.textContent),
      centerLabel: panel.querySelector('.pie-sub')?.textContent.trim() || null,
      title: panel.querySelector('.co-pie-title')?.textContent.trim() || null,
      legendMaxH: cs?.maxHeight, legendOvY: cs?.overflowY,
      legendScrollable: legend ? legend.scrollHeight > legend.clientHeight : false,
      hasSvg: !!panel.querySelector('.pie-svg'),
    };
  });

  const pickBubble = async (sel, label) => {
    await click(sel + ' .bselect-trigger'); await wait(220);
    await page.evaluate((lb) => { const o = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.textContent || '').includes(lb)); if (!o) throw new Error('opt missing ' + lb); o.click(); }, label);
    await wait(400);
  };
  /* 指标精确匹配（静默打标数 是 非静默打标数 子串，须 === 防误选） */
  const pickPieMetric = async (label) => {
    await click('.co-pie-sel .bselect-trigger'); await wait(220);
    await page.evaluate((lb) => { const o = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === lb); if (!o) throw new Error('pie metric missing ' + lb); o.click(); }, label);
    await wait(420);
  };
  const drillCard = (nm) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card.co-card-drill')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').includes(n)); if (!c) throw new Error('card drill missing ' + n); c.click(); }, nm);
  const drillPieLeg = (nm) => page.evaluate((n) => { const l = [...document.querySelectorAll('.qc-cs-company .co-pie .pie-leg')].find((x) => (x.textContent || '').includes(n)); if (!l) throw new Error('pie leg missing ' + n); l.click(); }, nm);
  const drillPieSlice = (idx) => page.evaluate((i) => { const s = [...document.querySelectorAll('.qc-cs-company .co-pie .pie-slice')]; if (!s[i]) throw new Error('pie slice missing ' + i); s[i].dispatchEvent(new MouseEvent('click', { bubbles: true })); }, idx);
  const back = () => page.evaluate(() => { const b = document.querySelector('.qc-cs-company .qc-detail-back'); if (!b) throw new Error('back missing'); b.click(); });
  const setSearch = (v) => page.evaluate((val) => { const inp = document.querySelector('.qc-cs-company .co-search-input'); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(inp, val); inp.dispatchEvent(new Event('input', { bubbles: true })); }, v);

  const cardMetric = (c, field) => field === 'sessions' ? c.sessions : field === 'noNeed' ? c.noNeed : field === 'taggedNonSilent' ? c.tagged.count : field === 'untaggedNonSilent' ? c.untagged.count : c.silentCount;

  /* 复合卡闭合：未打标=分母−打标·率互补≈100·条宽=率·Σ公司各指标=横幅 */
  const cardClosure = (bd, tag) => {
    const cs = bd.cards;
    ok(cs.every((c) => c.cellN === 2 && c.tagged.hasBoth && c.untagged.hasBoth), tag + ' 每卡打标/未打标双格均「数·率」同格');
    ok(cs.every((c) => c.tagged.count + c.untagged.count === c.sessions - c.noNeed), tag + ' 打标数+未打标数=接待会话数−无需打标');
    ok(cs.every((c) => { const d = c.sessions - c.noNeed; return d === 0 ? (c.tagged.rate === 0 && c.untagged.rate === 0) : Math.abs(c.tagged.rate + c.untagged.rate - 100) < 0.2; }), tag + ' 打标率+未打标率≈100%(互补)');
    ok(cs.every((c) => { const d = c.sessions - c.noNeed; return Math.abs(c.tagged.rate - (d ? c.tagged.count / d * 100 : 0)) < 0.06 && Math.abs(c.untagged.rate - (d ? c.untagged.count / d * 100 : 0)) < 0.06; }), tag + ' 各率=数÷分母');
    ok(cs.every((c) => Math.abs(c.tagged.barW - c.tagged.rate) < 0.1 && Math.abs(c.untagged.barW - c.untagged.rate) < 0.1), tag + ' 双格条宽=各自率');
    ok(cs.every((c) => c.silentRate >= 0 && c.silentRate <= 100), tag + ' 静默打标率合法');
    ok(Math.abs(sum(cs, 'sessions') - bd.total.sessions) < 0.5, tag + ' Σ公司会话=横幅 (' + sum(cs, 'sessions') + '=' + bd.total.sessions + ')');
    ok(Math.abs(cs.reduce((s, c) => s + c.tagged.count, 0) - bd.total.taggedNonSilent) < 0.5, tag + ' Σ公司打标=横幅');
    ok(Math.abs(cs.reduce((s, c) => s + c.untagged.count, 0) - bd.total.untaggedNonSilent) < 0.5, tag + ' Σ公司未打标=横幅(会话−无需−打标)');
    ok(Math.abs(sum(cs, 'noNeed') - bd.total.noNeed) < 0.5, tag + ' Σ公司无需打标=横幅');
    ok(Math.abs(sum(cs, 'silentCount') - bd.total.taggedSilent) < 0.5, tag + ' Σ公司静默打标=横幅');
  };

  /* 饼图闭合：Σ值=横幅·Σ占比≈100·各扇区值=卡对应指标·占比=值÷合计·降序·环心=Σ */
  const pieClosure = (pie, bd, tag) => {
    const field = METRIC_FIELD[pie.metric];
    const legs = pie.legs; const tot = bd.total[field];
    ok(Math.abs(sum(legs, 'value') - tot) < 0.5, tag + ' Σ饼图值=横幅' + pie.metric + ' (' + sum(legs, 'value') + '=' + tot + ')');
    ok(Math.abs(sum(legs, 'pct') - 100) < 0.3, tag + ' Σ占比≈100% (' + sum(legs, 'pct').toFixed(2) + ')');
    ok(legs.every((l) => Math.abs(l.pct - (tot ? (l.value / tot) * 100 : 0)) < 0.06), tag + ' 各扇区占比=值÷合计');
    ok(legs.every((l, i) => i === 0 || legs[i - 1].value >= l.value), tag + ' 降序排列');
    ok(legs.every((l) => { const c = bd.cards.find((x) => x.name === l.name); return c && cardMetric(c, field) === l.value; }), tag + ' 饼图值=卡阵对应指标');
    ok(pie.centerTotal === sum(legs, 'value'), tag + ' 环心合计=Σ扇区值 (' + pie.centerTotal + ')');
    ok(pie.sliceN === legs.filter((l) => l.value > 0).length, tag + ' 扇区数=有值项数 (' + pie.sliceN + ')');
  };

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(1200);

  /* 1. 卡阵存在＋2列＋10公司＋复合卡结构 */
  ok(await page.evaluate(() => !!document.querySelector('.qc-cs-company .co-cards')), '左公司复合卡阵存在');
  const base = await cardState();
  ok(base.cols === 2, '卡阵每行两列 (实' + base.cols + ')');
  ok(base.cards.length === 10, '默认10公司卡 (实' + base.cards.length + ')');
  ok(base.cards.every((c) => c.level === 'company' && c.dot && c.name && c.meta), '10公司卡均色点+名称+副行+可下钻');
  ok(JSON.stringify(base.cards.map((c) => c.name)) === JSON.stringify(COMPANIES), '10公司名齐且顺序正确');
  ok(base.cards.every((c) => c.sessions > 0), '各公司接待会话数>0(细分非空)');
  cardClosure(base, '默认');

  /* 2. 饼图存在＋环形＋图例10直标＋默认指标 */
  ok(await page.evaluate(() => !!document.querySelector('.qc-cs-company .co-pie')), '右公司占比饼图栏存在');
  const pie0 = await pieState();
  ok(pie0.hasSvg && pie0.sliceN > 0, '饼图环形SVG渲染(扇区' + pie0.sliceN + ')');
  ok(pie0.title === '公司占比', '饼图标题=公司占比 (实' + pie0.title + ')');
  ok(pie0.metric === '接待会话数', '默认指标=接待会话数 (实' + pie0.metric + ')');
  ok(pie0.legs.length === 10 && pie0.legs.every((l) => l.name && l.dot && l.value > 0 && l.pct > 0), '图例10项直标名称·数值·占比');
  ok(pie0.centerLabel === '接待会话数', '环心标签=当前指标 (实' + pie0.centerLabel + ')');
  pieClosure(pie0, base, '默认会话');
  /* 指标选项齐五（打开核对） */
  await click('.co-pie-sel .bselect-trigger'); await wait(220);
  const optLabels = await page.evaluate(() => [...document.querySelectorAll('.bselect-menu .bselect-opt .bselect-label')].map((e) => e.textContent.trim()));
  ok(JSON.stringify(optLabels) === JSON.stringify(METRICS), '指标选项齐五且顺序正确 (' + optLabels.join('/') + ')');
  await page.evaluate(() => document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))); await wait(200);

  /* 3. 五指标切换重算＋闭合（精确匹配，含未打标） */
  for (const m of METRICS) {
    await pickPieMetric(m);
    const pie = await pieState(); const bd = await cardState();
    ok(pie.metric === m, '切换指标=' + m + ' (实' + pie.metric + ')');
    ok(pie.centerLabel === m, m + ' 环心标签随指标');
    pieClosure(pie, bd, '指标' + m);
  }
  await pickPieMetric('接待会话数');

  /* 4. 公司卡下钻→组别卡（叶子不可点）＋饼图同步组别＋返回 */
  for (const nm of ['宝妈接待有限公司', '天猫接待有限公司']) {
    await drillCard(nm); await wait(380);
    const bd = await cardState(); const pie = await pieState();
    ok(bd.view === 'groups' && bd.drilledName === nm, nm + ' 点公司卡下钻(标题=公司名)');
    ok(bd.cards.length === GROUP_N[nm], nm + ' 组别卡数=' + GROUP_N[nm] + ' (实' + bd.cards.length + ')');
    ok(bd.cards.every((c) => c.level === 'group' && c.dot), nm + ' 组别卡＝色点叶子(不可下钻)');
    ok(bd.cols === 2, nm + ' 组别卡阵仍2列');
    ok(Math.abs(sum(bd.cards, 'sessions') - bd.total.sessions) < 0.5, nm + ' Σ组别会话=公司合计横幅');
    ok(pie.title === '组别占比', nm + ' 饼图标题切组别占比 (实' + pie.title + ')');
    ok(pie.legs.length === GROUP_N[nm], nm + ' 饼图组别扇区=' + GROUP_N[nm] + ' (实' + pie.legs.length + ')');
    pieClosure(pie, bd, nm + '组别会话');
    /* 组别卡点击不改变视图（叶子） */
    await page.evaluate(() => { const c = document.querySelector('.qc-cs-company .co-card'); c && c.click(); }); await wait(200);
    ok((await cardState()).drilledName === nm, nm + ' 组别卡点击无下钻(叶子)');
    await back(); await wait(320);
    const b2 = await cardState(); const p2 = await pieState();
    ok(b2.view === 'companies' && b2.cards.length === 10 && p2.legs.length === 10 && p2.title === '公司占比', nm + ' 返回复位公司卡阵+饼图');
  }

  /* 5. 饼图图例/扇区下钻→同公司组别 */
  await drillPieLeg('星辰接待有限公司'); await wait(380);
  let bdL = await cardState();
  ok(bdL.view === 'groups' && bdL.drilledName === '星辰接待有限公司', '点饼图图例下钻星辰(左卡阵同步组别)');
  ok(bdL.cards.length === GROUP_N['星辰接待有限公司'], '星辰组别卡数=' + GROUP_N['星辰接待有限公司']);
  await back(); await wait(320);
  await drillPieSlice(0); await wait(380);
  const bdS = await cardState(); const pieS = await pieState();
  ok(bdS.view === 'groups' && bdS.drilledName === pie0.legs[0].name, '点饼图最大扇区下钻(' + bdS.drilledName + ')');
  ok(pieS.title === '组别占比', '扇区下钻后饼图切组别占比');
  await back(); await wait(320);
  ok((await cardState()).cards.length === 10, '扇区下钻返回复位10公司');

  /* 6. 搜索仅作用左卡阵·饼图恒全量 */
  await setSearch('宝妈'); await wait(300);
  const bdSearch = await cardState(); const pieSearch = await pieState();
  ok(bdSearch.cards.length === 1 && bdSearch.cards[0].name.includes('宝妈'), '搜索宝妈→左卡阵仅1公司');
  ok(pieSearch.legs.length === 10, '搜索不影响右饼图(恒全量10 实' + pieSearch.legs.length + ')');
  ok(Math.abs(sum(pieSearch.legs, 'value') - bdSearch.total.sessions) < 0.5, '搜索态饼图Σ值=横幅会话(恒全量)');
  ok(Math.abs(sum(pieSearch.legs, 'pct') - 100) < 0.3, '搜索态饼图Σ占比≈100%');
  await setSearch('zzz不存在'); await wait(250);
  const bdNone = await cardState();
  ok(bdNone.cards.length === 0 && bdNone.empty && (await pieState()).legs.length === 10, '无匹配→左空态·右饼图仍全量');
  await setSearch(''); await wait(250);
  ok((await cardState()).cards.length === 10, '清除搜索→卡阵10公司');

  /* 7. 平台筛选联动重算＋下钻复位 */
  await drillCard('宝妈接待有限公司'); await wait(300);
  ok((await cardState()).view === 'groups', '筛选前处于下钻态');
  await pickBubble('.qc-cs-plat-sel', '天猫');
  const bdP = await cardState(); const pieP = await pieState();
  ok(bdP.view === 'companies' && bdP.cards.length === 10, '平台筛选复位下钻态(10公司)');
  ok(sum(bdP.cards, 'sessions') > 0 && sum(bdP.cards, 'sessions') < sum(base.cards, 'sessions'), '平台=天猫 会话收敛 (' + sum(base.cards, 'sessions') + '→' + sum(bdP.cards, 'sessions') + ')');
  cardClosure(bdP, '平台天猫');
  pieClosure(pieP, bdP, '平台天猫');
  await pickBubble('.qc-cs-plat-sel', '全部'); await wait(300);
  ok(Math.abs(sum((await cardState()).cards, 'sessions') - sum(base.cards, 'sessions')) < 0.5, '平台恢复全部 会话复原');

  /* 8. 宽视口：卡左饼右·2列·无重叠·卡阵无横向溢出·白底描边语言 */
  const wide = await page.evaluate(() => {
    const body = document.querySelector('.qc-cs-company .co-body');
    const cards = document.querySelector('.qc-cs-company .co-cards');
    const pie = document.querySelector('.qc-cs-company .co-pie');
    const cr = cards.getBoundingClientRect(); const pr = pie.getBoundingClientRect();
    const blockW = document.querySelector('.qc-cs-company').getBoundingClientRect().width;
    const cardEl = document.querySelector('.qc-cs-company .co-card');
    const cs = cardEl ? getComputedStyle(cardEl) : null;
    const ps = getComputedStyle(pie);
    return {
      dir: getComputedStyle(body).flexDirection, blockW: Math.round(blockW), pieW: Math.round(pr.width),
      pieRightOf: pr.left >= cr.right - 2, sameRow: Math.abs(pr.top - cr.top) < 4,
      cardsOv: cards.scrollWidth - cards.clientWidth, cols: getComputedStyle(cards).gridTemplateColumns.trim().split(/\s+/).length,
      cardBg: cs?.backgroundColor, cardBorder: cs?.borderTopWidth, cardRadius: cs?.borderTopLeftRadius, cardShadow: cs?.boxShadow,
      pieBg: ps.backgroundColor, pieBorder: ps.borderTopWidth, pieRadius: ps.borderTopLeftRadius, pieShadow: ps.boxShadow,
      cardsClientH: cards.clientHeight, cardsScrollH: cards.scrollHeight, cardsMaxH: getComputedStyle(cards).maxHeight,
    };
  });
  console.log('  [wide1600] blockW=' + wide.blockW + ' dir=' + wide.dir + ' pieW=' + wide.pieW + ' cols=' + wide.cols + ' cardsOv=' + wide.cardsOv + ' clientH=' + wide.cardsClientH + ' scrollH=' + wide.cardsScrollH);
  ok(wide.dir === 'row', '1600 卡左饼右并排(flex row)');
  ok(wide.pieRightOf && wide.sameRow, '1600 饼图在卡阵右侧同行无重叠');
  ok(wide.cols === 2, '1600 卡阵2列');
  ok(wide.cardsOv <= 1, '1600 卡阵无横向溢出(ov=' + wide.cardsOv + ')');
  ok(wide.cardBg === 'rgb(255, 255, 255)' && wide.cardBorder === '1px' && wide.cardRadius === '12px' && wide.cardShadow !== 'none', '公司卡白底1px描边12圆角轻阴影');
  ok(wide.pieBg === 'rgb(255, 255, 255)' && wide.pieBorder === '1px' && wide.pieRadius === '12px' && wide.pieShadow !== 'none', '饼图栏白底1px描边12圆角轻阴影(同卡语言)');
  ok(wide.cardsScrollH > wide.cardsClientH && wide.cardsClientH <= 522, '10公司卡阵限高内滚动不撑长页面 (clientH=' + wide.cardsClientH + ',scrollH=' + wide.cardsScrollH + ',maxH=' + wide.cardsMaxH + ')');
  const reach = await page.evaluate(() => { const g = document.querySelector('.qc-cs-company .co-cards'); g.scrollTop = g.scrollHeight; const cs = [...g.querySelectorAll('.co-card')]; const last = cs[cs.length - 1].getBoundingClientRect(); const gr = g.getBoundingClientRect(); return { reached: last.bottom <= gr.bottom + 2 && last.top >= gr.top - 2, scrollTop: g.scrollTop, n: cs.length }; });
  ok(reach.reached && reach.scrollTop > 0 && reach.n === 10, '卡阵滚动到底末卡可见 (scrollTop=' + Math.round(reach.scrollTop) + ')');
  await page.evaluate(() => { document.querySelector('.qc-cs-company .co-cards').scrollTop = 0; }); await wait(150);

  /* 9. 截图（双列/指标切换/下钻/搜索） */
  const blockClip = () => page.evaluate(() => { const r = document.querySelector('.qc-cs-company').getBoundingClientRect(); return { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 40), width: Math.min(r.width + 32, 2560), height: r.height + 56 }; });
  await page.screenshot({ path: OUT + '/cs-pie-1600.png', fullPage: true });
  await page.screenshot({ path: OUT + '/cs-pie-block.png', clip: await blockClip() });
  await pickPieMetric('非静默未打标数');
  await page.screenshot({ path: OUT + '/cs-pie-untagged.png', clip: await blockClip() });
  await pickPieMetric('接待会话数');
  await drillCard('天猫接待有限公司'); await wait(380);
  await page.screenshot({ path: OUT + '/cs-pie-drill.png', clip: await blockClip() });
  await back(); await wait(320);

  /* 10. 多视口：窄容器堆叠（饼图在卡阵下方）＋无页面溢出 */
  const pageOv = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const stackState = () => page.evaluate(() => {
    const body = document.querySelector('.qc-cs-company .co-body');
    const cards = document.querySelector('.qc-cs-company .co-cards').getBoundingClientRect();
    const pie = document.querySelector('.qc-cs-company .co-pie').getBoundingClientRect();
    const grid = document.querySelector('.qc-cs-company .co-cards');
    return { dir: getComputedStyle(body).flexDirection, pieBelow: pie.top >= cards.bottom - 2, fullWidth: Math.abs(pie.width - cards.width) < 4, cols: getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length, blockW: Math.round(document.querySelector('.qc-cs-company').getBoundingClientRect().width), cardsOv: grid.scrollWidth - grid.clientWidth };
  });
  await page.setViewportSize({ width: 2048, height: 1200 }); await wait(500);
  const st2048 = await stackState();
  ok(st2048.dir === 'row' && st2048.cols === 2 && await pageOv() <= 1, '2048 卡左饼右2列+无页面溢出');
  await page.screenshot({ path: OUT + '/cs-pie-2048.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500);
  const st1280 = await stackState();
  console.log('  [1280] blockW=' + st1280.blockW + ' dir=' + st1280.dir + ' cols=' + st1280.cols + ' cardsOv=' + st1280.cardsOv);
  ok(st1280.dir === 'column' && st1280.pieBelow && st1280.fullWidth, '1280 窄容器堆叠饼图在卡阵下方全宽');
  ok(st1280.cardsOv <= 1 && await pageOv() <= 1, '1280 卡阵/页面无横向溢出');
  await page.screenshot({ path: OUT + '/cs-pie-1280.png', fullPage: true });
  await page.setViewportSize({ width: 900, height: 900 }); await wait(500);
  const st900 = await stackState();
  ok(st900.dir === 'column' && st900.pieBelow && await pageOv() <= 1, '900 堆叠饼图在下+无页面溢出');
  await page.screenshot({ path: OUT + '/cs-pie-900.png', fullPage: true });
  await page.setViewportSize({ width: 520, height: 900 }); await wait(500);
  const st520 = await stackState();
  console.log('  [520] blockW=' + st520.blockW + ' cols=' + st520.cols + ' cardsOv=' + st520.cardsOv);
  ok(st520.cols === 1 && st520.cardsOv <= 1 && await pageOv() <= 1, '520 极窄卡阵单列+无溢出');
  await page.screenshot({ path: OUT + '/cs-pie-520.png', fullPage: true });

  ok(errors.length === 0, '无控制台错误 (' + errors.length + ')' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  console.log('\n==== ' + pass + '/' + (pass + fail) + ' PASS ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();