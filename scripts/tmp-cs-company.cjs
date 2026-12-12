/* 接待看板·各公司打标数据块（删客服指标总览；合计横幅承接聚合与钻取＋公司指标条板：搜索＋限高内滚动＋无需打标指标）验证
   覆盖：总览已删/块位置/页头条件保留/非表格(横幅+条板)/横幅六指标(含无需打标)+三公司条/
        无需打标率分母排除(率=非静默打标÷(会话−无需打标))/公司=Σ组别/合计=Σ公司/平台·接待类型筛选联动闭合+下钻复位/
        搜索过滤+空态+清除+下钻复位/非静默打标钻取计数对账/接待明细四条件保留/
        限高内滚动(24公司克隆可滚不撑长页面)/宽窄视口无页面溢出/无控制台错误 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
const COMPANIES = ['宝妈接待有限公司', '天猫接待有限公司', '星辰接待有限公司'];
const GROUP_N = { 宝妈接待有限公司: 4, 天猫接待有限公司: 2, 星辰接待有限公司: 2 };
const LABELS = ['接待会话数', '无需打标会话数', '非静默打标数', '非静默打标率', '静默打标数', '静默打标率'];
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };
const rateOf = (tagged, denom) => (denom ? Math.round((tagged / denom) * 1000) / 10 : 0);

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

  const boardState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const panel = document.querySelector('.qc-cs-page .qc-ov-panel');
    if (!panel) return null;
    const back = document.querySelector('.qc-cs-company .qc-detail-back');
    const drilledName = document.querySelector('.qc-cs-company .qc-detail-name')?.textContent.trim() || null;
    const searchVal = document.querySelector('.qc-cs-company .co-search-input')?.value ?? null;
    const readM = (root) => {
      const ms = [...root.querySelectorAll('.co-m')];
      const v = (i) => num(ms[i]?.querySelector('b')?.textContent);
      let silentTotal = 0;
      for (const m of ms) { const mm = (m.getAttribute('title') || '').match(/静默售后单量\s*([\d,]+)/); if (mm) { silentTotal = num(mm[1]); break; } }
      return { sessions: v(0), noNeed: v(1), taggedNonSilent: v(2), rateNonSilent: v(3), taggedSilent: v(4), rateSilent: v(5), silentTotal, labels: ms.map((m) => m.querySelector('i')?.textContent.trim()), bars: root.querySelectorAll('.co-bar').length };
    };
    const sum = document.querySelector('.qc-cs-company .co-sum');
    const total = sum ? { level: 'total', name: '合计', badge: !!sum.querySelector('.co-total-badge'), clickMetrics: sum.querySelectorAll('.co-m-click').length, ...readM(sum) } : null;
    const rows = [...document.querySelectorAll('.qc-cs-company .co-strip')].map((s) => ({
      level: s.classList.contains('co-strip-drill') ? 'company' : 'group',
      name: s.querySelector('.co-strip-name')?.textContent.trim(),
      dot: !!s.querySelector('.co-dot'), drill: s.classList.contains('co-strip-drill'), goHint: !!s.querySelector('.co-strip-go'),
      ...readM(s),
    }));
    const empty = !!document.querySelector('.qc-cs-company .co-strips-empty');
    return { view: back ? 'groups' : 'companies', drilledName, searchVal, total, rows, empty };
  });

  const pickBubble = async (sel, label) => {
    await click(sel + ' .bselect-trigger');
    await wait(220);
    await page.evaluate((lb) => {
      const opt = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((o) => (o.textContent || '').includes(lb));
      if (!opt) throw new Error('bubble option missing: ' + lb);
      opt.click();
    }, label);
    await wait(400);
  };
  const drillCompany = (nm) => page.evaluate((n) => {
    const strip = [...document.querySelectorAll('.qc-cs-company .co-strip-drill')].find((s) => (s.querySelector('.co-strip-name')?.textContent || '').includes(n));
    if (!strip) throw new Error('company strip missing: ' + n);
    strip.click();
  }, nm);
  const backToCompanies = () => page.evaluate(() => {
    const b = document.querySelector('.qc-cs-company .qc-detail-back');
    if (!b) throw new Error('back button missing');
    b.click();
  });
  const setSearch = (v) => page.evaluate((val) => {
    const inp = document.querySelector('.qc-cs-company .co-search-input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, val);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
  const sum = (arr, k) => arr.reduce((x, r) => x + (r[k] || 0), 0);

  /* 合计=Σ公司；无需打标率分母排除校验 */
  const closure = (s, tag) => {
    const t = s.total; const comps = s.rows.filter((r) => r.level === 'company');
    ok(t && sum(comps, 'sessions') === t.sessions, tag + ' 合计会话=Σ公司 (' + (t && t.sessions) + '=' + sum(comps, 'sessions') + ')');
    ok(t && sum(comps, 'noNeed') === t.noNeed, tag + ' 合计无需打标=Σ公司 (' + (t && t.noNeed) + '=' + sum(comps, 'noNeed') + ')');
    ok(t && sum(comps, 'taggedNonSilent') === t.taggedNonSilent, tag + ' 合计非静默打标=Σ公司');
    ok(t && sum(comps, 'taggedSilent') === t.taggedSilent, tag + ' 合计静默打标=Σ公司');
    ok(t && sum(comps, 'silentTotal') === t.silentTotal, tag + ' 合计静默单量=Σ公司');
    ok(t && Math.abs(t.rateNonSilent - rateOf(t.taggedNonSilent, t.sessions - t.noNeed)) < 0.05, tag + ' 合计非静默率=打标÷(会话−无需打标) (' + (t && t.rateNonSilent) + ')');
  };
  const rateExclusion = (m, tag) => {
    const untagged = m.sessions - m.taggedNonSilent;
    ok(m.noNeed >= 0 && m.noNeed <= untagged && m.noNeed < m.sessions, tag + ' 无需打标≤未打标且<会话 (' + m.noNeed + '≤' + untagged + ')');
    ok(Math.abs(m.rateNonSilent - rateOf(m.taggedNonSilent, m.sessions - m.noNeed)) < 0.05, tag + ' 率分母已排除无需打标 (' + m.rateNonSilent + '=' + rateOf(m.taggedNonSilent, m.sessions - m.noNeed) + ')');
    ok(m.rateNonSilent >= rateOf(m.taggedNonSilent, m.sessions), tag + ' 排除后率≥排除前 (' + m.rateNonSilent + '≥' + rateOf(m.taggedNonSilent, m.sessions) + ')');
  };
  const groupClosure = (d, compRow, nm, tag) => {
    const t = d.total; const gs = d.rows.filter((r) => r.level === 'group');
    ok(d.view === 'groups' && d.drilledName === nm, tag + ' ' + nm + ' 下钻态标题=公司名(返回钮)');
    ok(gs.length === GROUP_N[nm], tag + ' ' + nm + ' 组别条数=' + GROUP_N[nm] + ' (实' + gs.length + ')');
    ok(t && t.sessions === compRow.sessions && t.noNeed === compRow.noNeed, tag + ' ' + nm + ' 横幅会话/无需打标=公司条');
    ok(sum(gs, 'sessions') === compRow.sessions, tag + ' ' + nm + ' 会话=Σ组');
    ok(sum(gs, 'noNeed') === compRow.noNeed, tag + ' ' + nm + ' 无需打标=Σ组');
    ok(sum(gs, 'taggedNonSilent') === compRow.taggedNonSilent, tag + ' ' + nm + ' 非静默打标=Σ组');
    ok(sum(gs, 'taggedSilent') === compRow.taggedSilent, tag + ' ' + nm + ' 静默打标=Σ组');
    ok(sum(gs, 'silentTotal') === compRow.silentTotal, tag + ' ' + nm + ' 静默单量=Σ组');
    ok(gs.every((g) => g.dot && !g.drill), tag + ' ' + nm + ' 组别条＝色点叶子(无下钻)');
    ok(gs.every((g) => JSON.stringify(g.labels) === JSON.stringify(LABELS)), tag + ' ' + nm + ' 组别条六指标标签齐');
    ok(gs.every((g) => Math.abs(g.rateNonSilent - rateOf(g.taggedNonSilent, g.sessions - g.noNeed)) < 0.05), tag + ' ' + nm + ' 各组率分母排除无需打标');
  };

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-nav-parent', '客服监控');
  await wait(1200);

  /* 1. 总览已删 + 块存在与位置 */
  ok(await page.evaluate(() => !!document.querySelector('.qc-cs-page .qc-cs-company')), '各公司打标数据块存在');
  ok(await page.evaluate(() => ![...document.querySelectorAll('.qc-cs-page .qc-sec-title')].some((e) => (e.textContent || '').includes('客服指标总览'))), '客服指标总览标题已删除');
  ok(await page.evaluate(() => {
    const co = document.querySelector('.qc-cs-company');
    const band = document.querySelector('.qc-cs-typeband');
    if (!co || !band) return false;
    return (co.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING);
  }), '块位置＝客服标签数据之前(面板首块)');

  /* 2. 页头条件 */
  ok(await page.evaluate(() => !document.querySelector('.qc-cs-topbar .qc-cs-cos-sel')), '页头公司穿梭框已移除');
  ok(await page.evaluate(() => !document.querySelector('.qc-cs-topbar input[placeholder="输入客服姓名搜索"]')), '页头客服姓名搜索已移除');
  ok(await page.evaluate(() => document.querySelectorAll('.qc-cs-topbar .qc-cs-ov-tools .sg-select').length === 2), '页头保留平台/接待类型两条件');
  ok(await page.evaluate(() => !!document.querySelector('.qc-cs-topbar-right .qc-date-range, .qc-cs-topbar-right [class*="date"]')), '时间范围日历区间保留');

  /* 3. 结构：非表格，横幅+条板+搜索 */
  ok(await page.evaluate(() => !document.querySelector('.qc-cs-company-table') && !!document.querySelector('.qc-cs-company .co-sum') && !!document.querySelector('.qc-cs-company .co-strips') && !!document.querySelector('.qc-cs-company .co-search-input')), '合计横幅+指标条板+搜索入口(无表格)');
  const base = await boardState();
  ok(base.view === 'companies' && !base.drilledName, '默认态＝公司条板');
  ok(base.total && base.total.badge && JSON.stringify(base.total.labels) === JSON.stringify(LABELS), '合计横幅带全部徽+六指标(含无需打标)');
  ok(base.total && base.total.clickMetrics === 3, '合计横幅三非静默指标可点(承接总览钻取)');
  ok(base.rows.length === 3 && base.rows.every((r) => r.level === 'company' && r.dot && r.drill && r.goHint), '三公司条均色点+可下钻+悬浮提示');
  ok(base.rows.every((r) => JSON.stringify(r.labels) === JSON.stringify(LABELS) && r.bars === 2), '每公司条六指标+两率进度条');
  ok(base.rows.every((r) => r.sessions > 0 && r.taggedNonSilent > 0 && r.rateNonSilent > 0 && r.taggedSilent > 0 && r.rateSilent > 0 && r.rateSilent <= 100), '各指标有值且率≤100');
  ok(new Set(base.rows.map((r) => r.rateSilent)).size > 1, '各公司静默率有差异(非扁平)');
  rateExclusion(base.total, '合计');
  ok(base.total.noNeed > 0, '合计无需打标会话数>0 (指标已落数 ' + base.total.noNeed + ')');
  base.rows.forEach((r) => rateExclusion(r, r.name));

  /* 3b. 视觉：条白底描边轻阴影、横幅渐变 */
  const stripStyle = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.qc-cs-company .co-strip')); return { bg: s.backgroundColor, border: s.borderTopWidth, radius: s.borderTopLeftRadius, shadow: s.boxShadow }; });
  ok(stripStyle.bg === 'rgb(255, 255, 255)', '公司条白底 bg=' + stripStyle.bg);
  ok(stripStyle.border === '1px' && stripStyle.radius === '12px' && stripStyle.shadow !== 'none', '公司条1px描边+12圆角+轻阴影');
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.qc-cs-company .co-sum')).backgroundImage.includes('gradient')), '合计横幅边缘渐变');

  /* 3c. 条板纵向堆叠全宽 + 限高内滚动容器 */
  const layout = await page.evaluate(() => {
    const wrap = document.querySelector('.qc-cs-company .co-strips');
    const strips = [...wrap.querySelectorAll('.co-strip')];
    const tops = strips.map((s) => Math.round(s.getBoundingClientRect().top));
    const widths = strips.map((s) => Math.round(s.getBoundingClientRect().width));
    const cs = getComputedStyle(wrap);
    const contentW = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return { n: strips.length, distinctTops: new Set(tops).size, full: widths.every((w) => Math.abs(w - contentW) <= 2), ov: wrap.scrollWidth - wrap.clientWidth, maxH: cs.maxHeight, ovY: cs.overflowY, scrollable: wrap.scrollHeight > wrap.clientHeight };
  });
  ok(layout.n === 3 && layout.distinctTops === 3, '三公司条纵向堆叠(各占一行)');
  ok(layout.full && layout.ov <= 1, '公司条全宽无横向溢出');
  ok(layout.maxH === '460px' && layout.ovY === 'auto', '条板限高460+纵向内滚动');
  ok(!layout.scrollable, '三公司未超限高(无需滚动)');

  /* 3d. 悬浮下钻提示 */
  await page.mouse.move(0, 0); await wait(200);
  ok(Number(await page.evaluate(() => getComputedStyle(document.querySelector('.qc-cs-company .co-strip-drill .co-strip-go')).opacity)) === 0, '下钻提示默认隐藏');
  await page.hover('.qc-cs-company .co-strip-drill'); await wait(260);
  const hint = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.qc-cs-company .co-strip-drill .co-strip-go')); return { o: s.opacity, c: s.color }; });
  ok(Number(hint.o) === 1 && hint.c === 'rgb(79, 124, 255)', '悬浮显现各组提示着主色');
  await page.mouse.move(0, 0); await wait(150);

  /* 4. 默认闭合 */
  closure(base, '默认');

  /* 4b. 逐公司下钻+返回 */
  for (const nm of COMPANIES) {
    const compRow = base.rows.find((r) => r.name.includes(nm));
    await drillCompany(nm); await wait(360);
    groupClosure(await boardState(), compRow, nm, '下钻');
    await backToCompanies(); await wait(320);
    const b = await boardState();
    ok(b.view === 'companies' && b.rows.length === 3, nm + ' 返回复位公司条板');
  }

  /* 5. 平台筛选联动+复位+闭合 */
  await drillCompany('宝妈接待有限公司'); await wait(300);
  ok((await boardState()).view === 'groups', '筛选前处于下钻态');
  await pickBubble('.qc-cs-plat-sel', '天猫');
  const sPlat = await boardState();
  ok(sPlat.view === 'companies' && sPlat.rows.length === 3, '平台筛选复位下钻态');
  ok(sPlat.total.sessions > 0 && sPlat.total.sessions < base.total.sessions, '平台=天猫 会话收敛 (' + base.total.sessions + '→' + sPlat.total.sessions + ')');
  closure(sPlat, '平台天猫');
  await pickBubble('.qc-cs-plat-sel', '全部');
  ok((await boardState()).total.sessions === base.total.sessions, '平台恢复全部 会话复原');

  /* 6. 接待类型筛选+闭合 */
  await pickBubble('.qc-cs-rt-sel', '居家');
  const sRt = await boardState();
  ok(sRt.total.sessions > 0 && sRt.total.sessions < base.total.sessions, '接待类型=居家 会话收敛');
  closure(sRt, '接待类型居家');
  await pickBubble('.qc-cs-rt-sel', '全部');

  /* 7. 搜索过滤+空态+清除+下钻复位（横幅恒为全量聚合） */
  const totalBeforeSearch = (await boardState()).total.sessions;
  await setSearch('宝妈'); await wait(300);
  const sSearch = await boardState();
  ok(sSearch.rows.length === 1 && sSearch.rows[0].name.includes('宝妈'), '搜索宝妈→仅1公司条');
  ok(sSearch.total.sessions === totalBeforeSearch, '搜索不影响合计横幅(恒全量聚合)');
  await setSearch('zzz不存在'); await wait(300);
  const sEmpty = await boardState();
  ok(sEmpty.rows.length === 0 && sEmpty.empty, '无匹配→空态提示');
  await setSearch(''); await wait(300);
  ok((await boardState()).rows.length === 3, '清除搜索→恢复三公司条');
  await setSearch('宝妈'); await wait(250);
  await drillCompany('宝妈接待有限公司'); await wait(320);
  const sDrillSearch = await boardState();
  ok(sDrillSearch.searchVal === '' && sDrillSearch.rows.length === GROUP_N['宝妈接待有限公司'], '下钻复位搜索词(组别全显)');
  await backToCompanies(); await wait(300);

  /* 8. 非静默打标钻取对账（横幅可点指标承接原总览钻取） */
  const taggedBefore = (await boardState()).total.taggedNonSilent;
  await page.evaluate(() => { const m = [...document.querySelectorAll('.qc-cs-company .co-sum .co-m')].find((x) => (x.querySelector('i')?.textContent || '').includes('非静默打标数')); m.click(); });
  await wait(1500);
  const drillTotal = await page.evaluate(() => { const info = [...document.querySelectorAll('.ib-pageinfo')].map((e) => e.textContent).find((t) => /共\s*[\d,]+\s*单/.test(t)); const m = info && info.match(/共\s*([\d,]+)\s*单/); return m ? Number(m[1].replace(/,/g, '')) : null; });
  ok(drillTotal === taggedBefore, '非静默打标钻取计数=横幅 (' + drillTotal + '=' + taggedBefore + ')');
  ok(await page.evaluate(() => [...document.querySelectorAll('.sg-filter .bselect-text, .sg-filter .bselect-trigger')].some((e) => e.textContent.includes('非静默售后'))), '钻取带非静默售后筛选');

  /* 9. 返回看板+明细四条件 */
  await click('.qc-nav.qc-subnav', '接待看板'); await wait(900);
  ok(await page.evaluate(() => !!document.querySelector('.qc-cs-page .qc-cs-company')), '返回看板公司块仍在');
  await click('.qc-nav.qc-subnav', '接待明细'); await wait(900);
  ok(await page.evaluate(() => document.querySelectorAll('.qc-cs-page .sg-filter .sg-field').length === 4), '接待明细四条件保留');
  ok(await page.evaluate(() => !!document.querySelector('.qc-cs-page .sg-filter input[placeholder="输入客服姓名搜索"]')), '明细客服姓名搜索保留');

  /* 10. 截图 + 24公司克隆限高内滚动 */
  await click('.qc-nav.qc-subnav', '接待看板'); await wait(900);
  await page.screenshot({ path: OUT + '/cs-company-1600.png', fullPage: true });
  const blockClip = () => page.evaluate(() => { const r = document.querySelector('.qc-cs-company').getBoundingClientRect(); return { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 40), width: Math.min(r.width + 32, 2560), height: r.height + 56 }; });
  await page.screenshot({ path: OUT + '/cs-company-block.png', clip: await blockClip() });
  await drillCompany('宝妈接待有限公司'); await wait(400);
  await page.screenshot({ path: OUT + '/cs-company-drill.png', clip: await blockClip() });
  await backToCompanies(); await wait(320);
  const many = await page.evaluate(() => {
    const wrap = document.querySelector('.qc-cs-company .co-strips');
    const first = wrap.querySelector('.co-strip');
    for (let i = 0; i < 21; i++) { const c = first.cloneNode(true); c.classList.remove('co-strip-drill'); c.querySelector('.co-strip-go')?.remove(); wrap.appendChild(c); }
    const strips = [...wrap.querySelectorAll('.co-strip')];
    const r = { n: strips.length, tops: new Set(strips.map((s) => Math.round(s.getBoundingClientRect().top))).size, ov: wrap.scrollWidth - wrap.clientWidth, clientH: wrap.clientHeight, scrollH: wrap.scrollHeight, scrollable: wrap.scrollHeight > wrap.clientHeight };
    document.querySelector('.qc-cs-company').scrollIntoView({ block: 'center' });
    return r;
  });
  await wait(300);
  ok(many.n === 24 && many.tops === 24, '24公司纵向堆叠(各占一行 tops=' + many.tops + ')');
  ok(many.scrollable && many.clientH <= 462, '24公司限高内滚动不撑长页面 (clientH=' + many.clientH + ',scrollH=' + many.scrollH + ')');
  ok(many.ov <= 1, '24公司无横向溢出 (ov=' + many.ov + ')');
  await page.screenshot({ path: OUT + '/cs-company-many.png', clip: await blockClip() });
  /* 滚动到底验证末条可达 */
  const scrollBottom = await page.evaluate(() => { const w = document.querySelector('.qc-cs-company .co-strips'); w.scrollTop = w.scrollHeight; const strips = [...w.querySelectorAll('.co-strip')]; const last = strips[strips.length - 1].getBoundingClientRect(); const wr = w.getBoundingClientRect(); return { reached: last.bottom <= wr.bottom + 2 && last.top >= wr.top - 2, scrollTop: w.scrollTop }; });
  ok(scrollBottom.reached && scrollBottom.scrollTop > 0, '滚动到底末条可见 (scrollTop=' + Math.round(scrollBottom.scrollTop) + ')');
  await page.evaluate(() => { const wrap = document.querySelector('.qc-cs-company .co-strips'); [...wrap.querySelectorAll('.co-strip')].slice(3).forEach((s) => s.remove()); wrap.scrollTop = 0; });
  await wait(200);

  /* 11. 多视口无页面溢出 */
  const pageOv = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.setViewportSize({ width: 2048, height: 1200 }); await wait(500);
  await page.screenshot({ path: OUT + '/cs-company-2048.png', fullPage: true });
  await page.setViewportSize({ width: 2560, height: 1300 }); await wait(500);
  await page.screenshot({ path: OUT + '/cs-company-2560.png', fullPage: true });
  ok(await pageOv() <= 1, '2560 页面无横向溢出');
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500);
  await page.screenshot({ path: OUT + '/cs-company-1280.png', fullPage: true });
  ok(await pageOv() <= 1, '1280 页面无横向溢出');
  await page.setViewportSize({ width: 900, height: 900 }); await wait(500);
  await page.screenshot({ path: OUT + '/cs-company-900.png', fullPage: true });
  ok(await pageOv() <= 1, '900 页面无横向溢出(条板内部横滚不溢出页面)');

  ok(errors.length === 0, '无控制台错误 (' + errors.length + ')' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  console.log('\n==== ' + pass + '/' + (pass + fail) + ' PASS ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();