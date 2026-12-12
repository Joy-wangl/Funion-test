/* 售后接待趋势升级：加打标率柱（右%轴）＋右上口径分段 全部/静默/非静默＋删未打标折线。
   覆盖：口径胶囊3段默认全部·图例含会话数/已打标/打标率(右轴)无未打标·柱渲染+%轴·
        口径切换折线/柱变化·全部=非静默+静默(会话/已打标闭合)·打标率∈[已打标/会话,100]·
        打标率图例可隐(柱消失%轴消失)·折线图例可隐·气泡含打标率%·
        其它壳隔离(看板orders无柱/违规series无柱)·1600/1280截图·无控制台错误 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const wait = (ms) => page.waitForTimeout(ms);
  const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
  const click = (sel, text) => page.evaluate(([s, t]) => {
    const els = [...document.querySelectorAll(s)];
    const el = t ? els.find((e) => (e.textContent || '').includes(t)) : els[0];
    if (!el) throw new Error('click target missing: ' + s + ' / ' + t);
    el.click();
  }, [sel, text ?? null]);

  /* 趋势面板状态（口径胶囊/图例/柱/%轴/折线签名） */
  const trendState = () => page.evaluate(() => {
    const panel = document.querySelector('.qc-cs-trend');
    if (!panel) return { present: false };
    const scopeBtns = [...panel.querySelectorAll('.qc-cs-scope button')].map((b) => ({ label: b.textContent.trim(), active: b.classList.contains('active') }));
    const legend = [...panel.querySelectorAll('.trend-legend-bottom .tl-item')].map((x) => ({ text: x.textContent.trim(), off: x.classList.contains('off') }));
    const svg = panel.querySelector('svg.trend-svg');
    const rects = [...svg.querySelectorAll('rect')];
    const barSig = rects.map((r) => r.getAttribute('height')).join(',');
    const linePaths = [...svg.querySelectorAll('path[fill="none"]')];
    const lineSig = linePaths.map((p) => p.getAttribute('d')).join('|');
    const pctAxis = [...svg.querySelectorAll('text')].map((t) => t.textContent.trim()).filter((t) => /%$/.test(t));
    return { present: true, scopeBtns, legend, barCount: rects.length, barSig, lineCount: linePaths.length, lineSig, pctAxis };
  });

  const tip = () => page.evaluate(() => {
    const t = document.querySelector('.qc-cs-trend .mt-tip');
    if (!t) return null;
    return [...t.querySelectorAll('.mt-tip-line')].map((l) => {
      const b = l.querySelector('b');
      const raw = b ? b.textContent.trim() : '';
      const name = l.textContent.replace(raw, '').trim();
      return { name, raw };
    });
  });
  const hoverMid = async () => {
    await page.evaluate(() => document.querySelector('.qc-cs-trend svg.trend-svg').scrollIntoView({ block: 'center' }));
    await wait(220);
    const box = await page.evaluate(() => { const s = document.querySelector('.qc-cs-trend svg.trend-svg'); const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.move(box.x - 6, box.y); await wait(60);
    await page.mouse.move(box.x, box.y); await wait(200);
    return tip();
  };
  const tipVal = (rows, key) => { const r = (rows || []).find((x) => x.name.includes(key)); return r ? num(r.raw) : null; };
  const setScope = async (label) => { await page.evaluate((lb) => { const b = [...document.querySelectorAll('.qc-cs-trend .qc-cs-scope button')].find((x) => x.textContent.trim() === lb); if (!b) throw new Error('scope missing ' + lb); b.click(); }, label); await wait(300); };
  const toggleLegend = async (key) => { await page.evaluate((k) => { const x = [...document.querySelectorAll('.qc-cs-trend .trend-legend-bottom .tl-item')].find((e) => e.textContent.includes(k)); if (!x) throw new Error('legend missing ' + k); x.click(); }, key); await wait(260); };

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);

  /* 0. 隔离：默认落地看板(QcDashboard)趋势含订单量右轴、无柱 */
  const dash = await page.evaluate(() => {
    const svgs = [...document.querySelectorAll('.trend-svg')];
    const rects = svgs.reduce((s, v) => s + v.querySelectorAll('rect').length, 0);
    const hasOrders = [...document.querySelectorAll('.trend-legend-bottom .tl-item')].some((x) => x.textContent.includes('订单量'));
    return { charts: svgs.length, rects, hasOrders };
  });
  ok(dash.charts > 0 && dash.rects === 0 && dash.hasOrders, '隔离·看板趋势orders右轴在且无柱(rect=0)');

  /* 进入客服监控·接待看板 */
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(1200);
  let st = await trendState();
  if (!st.present) { await click('.qc-nav.qc-subnav', '接待看板'); await wait(1000); st = await trendState(); }
  ok(st.present, '接待看板·售后接待趋势面板在');

  /* A. 口径胶囊3段默认全部 */
  ok(st.scopeBtns.length === 3 && st.scopeBtns.map((b) => b.label).join('/') === '全部/静默/非静默', '口径胶囊三段 全部/静默/非静默');
  ok(st.scopeBtns.find((b) => b.active)?.label === '全部', '默认口径=全部');

  /* B. 图例：会话数/已打标/打标率(右轴)，无未打标 */
  const legTexts = st.legend.map((l) => l.text);
  ok(legTexts.some((t) => t.includes('售后接待会话数')) && legTexts.some((t) => t.includes('已打标会话数')), '图例含 会话数/已打标 两折线');
  ok(legTexts.some((t) => t.includes('打标率') && t.includes('右轴')), '图例含 打标率（右轴）');
  ok(!legTexts.some((t) => t.includes('未打标')), '图例无 未打标会话数(已删)');

  /* C. 柱渲染 + %轴 + 两折线 */
  ok(st.barCount > 5, '打标率柱渲染(rect>5)');
  ok(st.pctAxis.includes('100%') && st.pctAxis.includes('0%'), '右侧百分比轴 0%~100%');
  ok(st.lineCount === 2, '折线仅2条(会话数/已打标)');

  /* D. 口径切换：全部/静默/非静默 会话数与已打标闭合，折线/柱随口径变化 */
  const tipAll = await hoverMid();
  const sAll = tipVal(tipAll, '售后接待会话数'), tAll = tipVal(tipAll, '已打标会话数');
  const rateRow = (tipAll || []).find((x) => x.name.includes('打标率'));
  const rateAll = rateRow ? num(rateRow.raw) : null;
  ok(rateRow && /%$/.test(rateRow.raw), '气泡含 打标率 且带%单位');
  const sigAll = st.lineSig, barAll = st.barSig;

  await setScope('静默');
  let stSil = await trendState();
  const tipSil = await hoverMid();
  const sSil = tipVal(tipSil, '售后接待会话数'), tSil = tipVal(tipSil, '已打标会话数');
  ok(stSil.scopeBtns.find((b) => b.active)?.label === '静默', '切静默·胶囊高亮静默');
  ok(!stSil.legend.some((l) => l.text.includes('未打标')), '静默态图例仍无未打标');

  await setScope('非静默');
  let stNon = await trendState();
  const tipNon = await hoverMid();
  const sNon = tipVal(tipNon, '售后接待会话数'), tNon = tipVal(tipNon, '已打标会话数');
  ok(stNon.scopeBtns.find((b) => b.active)?.label === '非静默', '切非静默·胶囊高亮非静默');

  ok(sAll != null && sSil != null && sNon != null && sAll === sNon + sSil, `会话数闭合 全部(${sAll})=非静默(${sNon})+静默(${sSil})`);
  ok(tAll != null && tSil != null && tNon != null && tAll === tNon + tSil, `已打标闭合 全部(${tAll})=非静默(${tNon})+静默(${tSil})`);
  ok(stNon.lineSig !== stSil.lineSig, '口径切换折线数据变化(非静默≠静默)');
  ok(stNon.barSig !== stSil.barSig || sigAll !== stSil.lineSig, '口径切换柱/线随之变化');
  ok(rateAll != null && sAll > 0 && rateAll >= (tAll / sAll) * 100 - 0.2 && rateAll <= 100, `打标率∈[已打标/会话,100] (${rateAll}%)`);

  /* E. 回全部，图例可隐：打标率柱隐/显、折线隐/显 */
  await setScope('全部'); await wait(200);
  await toggleLegend('打标率');
  const offBar = await trendState();
  ok(offBar.barCount === 0 && !offBar.pctAxis.includes('100%'), '隐打标率·柱消失且%轴消失');
  ok(offBar.legend.find((l) => l.text.includes('打标率'))?.off, '打标率图例置灰off');
  await toggleLegend('打标率');
  const onBar = await trendState();
  ok(onBar.barCount > 5 && onBar.pctAxis.includes('100%'), '再点打标率·柱与%轴恢复');

  await toggleLegend('售后接待会话数');
  const offLine = await trendState();
  ok(offLine.lineCount === 1, '隐会话数折线·仅余1条折线');
  await toggleLegend('售后接待会话数');
  const onLine = await trendState();
  ok(onLine.lineCount === 2, '再点会话数·折线恢复2条');

  /* 截图 1600：趋势+排行整行 */
  await page.mouse.move(10, 10); await wait(150);
  const row1600 = await page.$('.qc-cs-trendrow');
  if (row1600) await row1600.screenshot({ path: OUT + '/cs-trend-scope-1600.png' });

  /* F. 1280 布局：面板在、柱在、无横向溢出 */
  await page.setViewportSize({ width: 1280, height: 950 }); await wait(500);
  const st1280 = await trendState();
  ok(st1280.present && st1280.barCount > 5, '1280·趋势面板与柱仍在');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  ok(!overflow, '1280·无横向溢出');
  const row1280 = await page.$('.qc-cs-trendrow');
  if (row1280) await row1280.screenshot({ path: OUT + '/cs-trend-scope-1280.png' });

  /* G. 隔离：违规监控趋势(series-only)无柱 */
  await page.setViewportSize({ width: 1600, height: 1000 }); await wait(300);
  await click('.qc-nav.qc-nav-parent', '违规监控'); await wait(1200);
  const vio = await page.evaluate(() => {
    const svgs = [...document.querySelectorAll('.trend-svg')];
    const rects = svgs.reduce((s, v) => s + v.querySelectorAll('rect').length, 0);
    const paths = svgs.reduce((s, v) => s + v.querySelectorAll('path').length, 0);
    return { charts: svgs.length, rects, paths };
  });
  ok(vio.charts > 0 && vio.rects === 0 && vio.paths > 0, '隔离·违规趋势series在且无柱(rect=0)');

  ok(errors.length === 0, '无控制台错误' + (errors.length ? ': ' + errors.slice(0, 3).join(' || ') : ''));

  console.log(`\n==== ${pass}/${pass + fail} PASS ====`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();