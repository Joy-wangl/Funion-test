/* 接待明细：真实静默接待统计。
   ① 数据层逻辑闭合（动态 import 同一 cs 实例）——客服Σ=公司Σ=趋势逐日Σ（静默会话/静默打标/非静默会话/非静默打标），
      趋势全部=非静默+静默、静默口径=静默桶、非静默口径=非静默桶；每公司与客服行逐一对账；静默率=静默打标/静默、静默打标≤静默。
   ② 渲染闭合（APP 实例 DOM）——接待明细全 36 行 Σ静默/Σ静默打标/Σ非静默/Σ非静默打标 = 接待看板合计横幅对应指标；
      逐行 合计=静默+非静默；静默非0；打标统计四行含静默打标(数+率%)；排序气泡含静默打标/静默打标率且降序生效。
   ③ 1600/1280 截图；④ 无控制台错误。 */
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

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);

  /* ---------- ① 数据层逻辑闭合（同一 cs 实例内部互核） ---------- */
  const C = await page.evaluate(async () => {
    const cs = await import('/src/pages/quality/qcCsData.ts');
    const f = cs.CS_FILTER_ALL;
    const rows = cs.csRowsOf(f);
    const rank = cs.csCompanyRank(f);
    const sum = (arr, k) => arr.reduce((s, r) => s + r[k], 0);
    const tAll = cs.csRecvTrend(f, 'all'), tSil = cs.csRecvTrend(f, 'silent'), tNon = cs.csRecvTrend(f, 'non');
    const sp = (t, i) => t.series[i].points.reduce((a, b) => a + b, 0);
    const byCo = {};
    for (const r of rows) {
      byCo[r.company] = byCo[r.company] || { silent: 0, silentTagged: 0, sessions: 0, tagged: 0 };
      byCo[r.company].silent += r.silent; byCo[r.company].silentTagged += r.silentTagged; byCo[r.company].sessions += r.sessions; byCo[r.company].tagged += r.tagged;
    }
    const coMismatch = rank.filter((c) => (byCo[c.company]?.silent || 0) !== c.silentTotal || (byCo[c.company]?.silentTagged || 0) !== c.taggedSilent || (byCo[c.company]?.sessions || 0) !== c.sessions || (byCo[c.company]?.tagged || 0) !== c.taggedNonSilent).map((c) => c.company);
    const badRate = rows.filter((r) => r.silent > 0 && Math.abs(r.silentRate - Math.round((r.silentTagged / r.silent) * 1000) / 10) > 0.001).length;
    const badTagged = rows.filter((r) => r.silentTagged > r.silent).length;
    return {
      rowCount: rows.length, silentNonZeroRows: rows.filter((r) => r.silent > 0).length,
      rowsSilent: sum(rows, 'silent'), rowsSilentTagged: sum(rows, 'silentTagged'), rowsSessions: sum(rows, 'sessions'), rowsTagged: sum(rows, 'tagged'),
      rankSilent: sum(rank, 'silentTotal'), rankSilentTagged: sum(rank, 'taggedSilent'), rankSessions: sum(rank, 'sessions'), rankTagged: sum(rank, 'taggedNonSilent'),
      tAllTotal: sp(tAll, 0), tAllTagged: sp(tAll, 1), tSilTotal: sp(tSil, 0), tSilTagged: sp(tSil, 1), tNonTotal: sp(tNon, 0), tNonTagged: sp(tNon, 1),
      coMismatch, badRate, badTagged,
    };
  });
  console.log('CS-INTERNAL ' + JSON.stringify(C));
  ok(C.rowCount === 36, '客服行=36(聚合接待名单)');
  ok(C.rowsSilent > 0 && C.silentNonZeroRows === 36, `静默非0(Σ${C.rowsSilent}, ${C.silentNonZeroRows}客服有静默)`);
  ok(C.rowsSilent === C.rankSilent, `静默会话 客服Σ=公司Σ (${C.rowsSilent})`);
  ok(C.rowsSilentTagged === C.rankSilentTagged, `静默打标 客服Σ=公司Σ (${C.rowsSilentTagged})`);
  ok(C.rowsSessions === C.rankSessions, `非静默会话 客服Σ=公司Σ (${C.rowsSessions})`);
  ok(C.rowsTagged === C.rankTagged, `非静默打标 客服Σ=公司Σ (${C.rowsTagged})`);
  ok(C.tAllTotal === C.rowsSessions + C.rowsSilent, `趋势全部会话=非静默+静默 (${C.tAllTotal})`);
  ok(C.tAllTagged === C.rowsTagged + C.rowsSilentTagged, `趋势全部打标=非静默打标+静默打标 (${C.tAllTagged})`);
  ok(C.tSilTotal === C.rowsSilent && C.tSilTagged === C.rowsSilentTagged, `趋势静默口径=静默桶 (${C.tSilTotal}/${C.tSilTagged})`);
  ok(C.tNonTotal === C.rowsSessions && C.tNonTagged === C.rowsTagged, `趋势非静默口径=非静默桶 (${C.tNonTotal}/${C.tNonTagged})`);
  ok(C.coMismatch.length === 0, '每公司静默/打标/会话与客服行逐一对账' + (C.coMismatch.length ? ': ' + C.coMismatch.join(',') : ''));
  ok(C.badRate === 0 && C.badTagged === 0, '静默率=静默打标/静默 且 静默打标≤静默');

  /* ---------- ② 渲染闭合（APP 实例）：先读看板合计横幅，再读明细全行 Σ ---------- */
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(1000);
  await click('.qc-nav.qc-subnav', '接待看板'); await wait(1200);
  const board = await page.evaluate(() => {
    const n = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const get = (label) => [...document.querySelectorAll('.co-sum .co-m')].find((x) => (x.querySelector('i')?.textContent || '').trim() === label);
    const silEl = get('静默打标数');
    const silTitle = silEl?.getAttribute('title') || '';
    const m = silTitle.match(/静默售后单量\s*([\d,]+)/);
    return {
      sessions: n(get('接待会话数')?.querySelector('b')?.textContent),
      noNeed: n(get('无需打标会话数')?.querySelector('b')?.textContent),
      taggedNon: n(get('非静默打标数')?.querySelector('b')?.textContent),
      taggedSil: n(silEl?.querySelector('b')?.textContent),
      silentTotal: m ? n(m[1]) : null,
    };
  });
  console.log('BOARD ' + JSON.stringify(board));
  ok(board.silentTotal > 0 && board.taggedSil > 0, `看板合计静默非0(单量${board.silentTotal}/打标${board.taggedSil})`);

  await click('.qc-nav.qc-subnav', '接待明细'); await wait(1200);
  /* 切 100 条/页（BubbleSelect 菜单 Teleport 到 body）：36 客服单页全显 */
  await page.evaluate(() => document.querySelector('.ib-page-size .bselect-trigger')?.click());
  await wait(350);
  await page.evaluate(() => { const o = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === '100条/页'); if (o) o.click(); });
  await wait(500);

  const listDom = () => page.evaluate(() => {
    const trs = [...document.querySelectorAll('.qc-cs-table tbody tr')].filter((tr) => tr.querySelector('.qc-cs-name'));
    const readCell = (cell) => {
      const o = {};
      if (!cell) return o;
      cell.querySelectorAll('div').forEach((d) => {
        const lb = d.querySelector('.lb')?.textContent.trim();
        const b = d.querySelector('b')?.textContent.trim();
        const em = d.querySelector('em')?.textContent.trim();
        if (lb) o[lb] = { v: b, rate: em };
      });
      return o;
    };
    return trs.map((tr) => ({
      name: tr.querySelector('.qc-cs-name')?.textContent.trim(),
      sess: readCell(tr.querySelector('td.qc-cs-sess')),
      tag: readCell(tr.querySelector('td.qc-cs-info:not(.qc-cs-sess)')),
    }));
  });
  let dom = await listDom();
  ok(dom.length === 36, `列表渲染全部客服行(${dom.length}=36)`);
  ok(dom.every((r) => r.sess['合计'] && r.sess['静默'] && r.sess['非静默']), '售后会话数三行 合计/静默/非静默 齐');
  ok(dom.every((r) => num(r.sess['合计'].v) === num(r.sess['静默'].v) + num(r.sess['非静默'].v)), '逐行 合计=静默+非静默');
  ok(dom.filter((r) => num(r.sess['静默'].v) > 0).length === 36, '列表逐客服静默非0');
  ok(dom.every((r) => r.tag['静默打标'] && /%$/.test(r.tag['静默打标'].rate || '')), '打标统计含 静默打标(数+率%)');
  ok(dom.every((r) => r.tag['非静默打标'] && r.tag['非静默未打标'] && r.tag['无需打标'] && r.tag['静默打标']), '打标统计四行齐');
  const dSil = dom.reduce((s, r) => s + num(r.sess['静默'].v), 0);
  const dSilTag = dom.reduce((s, r) => s + num(r.tag['静默打标'].v), 0);
  const dNon = dom.reduce((s, r) => s + num(r.sess['非静默'].v), 0);
  const dNonTag = dom.reduce((s, r) => s + num(r.tag['非静默打标'].v), 0);
  const dNoNeed = dom.reduce((s, r) => s + num(r.tag['无需打标'].v), 0);
  ok(dSil === board.silentTotal, `渲染闭合 列表Σ静默(${dSil})=看板(${board.silentTotal})`);
  ok(dSilTag === board.taggedSil, `渲染闭合 列表Σ静默打标(${dSilTag})=看板(${board.taggedSil})`);
  ok(dNon === board.sessions, `渲染闭合 列表Σ非静默(${dNon})=看板接待会话(${board.sessions})`);
  ok(dNonTag === board.taggedNon, `渲染闭合 列表Σ非静默打标(${dNonTag})=看板(${board.taggedNon})`);
  ok(dNoNeed === board.noNeed, `渲染闭合 列表Σ无需打标(${dNoNeed})=看板(${board.noNeed})`);

  /* 排序气泡：含静默打标/静默打标率，按静默打标降序生效 */
  await page.evaluate(() => { const th = [...document.querySelectorAll('.qc-cs-table th.qc-pick-th')].find((t) => t.textContent.includes('打标统计')); if (th) { th.scrollIntoView({ block: 'start' }); th.click(); } });
  await wait(400);
  const pickOpts = await page.evaluate(() => [...document.querySelectorAll('.qc-sort-pick-opt')].map((o) => (o.textContent || '').replace(/升序|降序/g, '').trim()));
  ok(pickOpts.some((t) => t === '静默打标') && pickOpts.some((t) => t === '静默打标率'), '排序气泡含 静默打标/静默打标率');
  await page.evaluate(() => { const o = [...document.querySelectorAll('.qc-sort-pick-opt')].find((x) => (x.textContent || '').replace(/升序|降序/g, '').trim() === '静默打标'); if (o) o.id = '__silopt'; });
  const optInfo = await page.evaluate(() => { const o = document.querySelector('#__silopt'); if (!o) return null; const r = o.getBoundingClientRect(); return { text: o.textContent.trim(), x: r.x, y: r.y, w: r.width, h: r.height }; });
  console.log('OPT-INFO ' + JSON.stringify(optInfo));
  await page.locator('#__silopt').click({ position: { x: 16, y: 7 } });
  await wait(600);
  dom = await listDom();
  const vals = dom.map((r) => num(r.tag['静默打标'].v));
  ok(vals.every((v, i) => i === 0 || vals[i - 1] >= v) && vals[0] === Math.max(...vals), `按静默打标降序生效(首行${vals[0]}=max)`);

  /* ---------- ③ 截图（接待明细 1600/1280） ---------- */
  await page.evaluate(() => { const t = document.querySelector('.qc-cs-table'); if (t) t.scrollIntoView({ block: 'start' }); });
  await wait(400);
  await page.mouse.move(10, 10); await wait(150);
  const tbl1600 = await page.$('.qc-cs-table');
  if (tbl1600) await tbl1600.screenshot({ path: OUT + '/cs-silent-list-1600.png' });
  await page.setViewportSize({ width: 1280, height: 950 }); await wait(500);
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)), '1280·无横向溢出');
  const tbl1280 = await page.$('.qc-cs-table');
  if (tbl1280) await tbl1280.screenshot({ path: OUT + '/cs-silent-list-1280.png' });

  ok(errors.length === 0, '无控制台错误' + (errors.length ? ': ' + errors.slice(0, 3).join(' || ') : ''));
  console.log(`\n==== ${pass}/${pass + fail} PASS ====`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();