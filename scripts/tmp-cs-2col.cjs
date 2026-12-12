/* 接待明细按导图重构验证：售后数据(静默/非静默/无需打标) + 标签数据(静默·非静默 各 打标数/打标率)。
   覆盖：5列·售后数据三行·标签数据两行(scope+打标数+率)·逐行率闭合(静默率=静默打标/静默会话；非静默率=非静默打标/(非静默会话−无需打标))·
        边界(打标≤分母、无需打标≤非静默)·cs内部闭合(rowsΣ=companyRankΣ)·两列排序气泡·1600/1280截图无溢出·看板回归·无控制台错误 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n); } };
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
    if (!el) throw new Error('missing ' + s + ' / ' + t);
    el.click();
  }, [sel, text ?? null]);
  const num = (s) => { const m = (s || '').replace(/[,%]/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1500);
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(900);
  await click('.qc-nav.qc-subnav', '接待明细'); await wait(900);

  /* 1. 五列 */
  const heads = await page.evaluate(() => [...document.querySelectorAll('.qc-cs-table thead th')].map((t) => t.textContent.replace(/升序|降序/g, '').trim()));
  ok(heads.length === 5 && heads[2].includes('售后数据') && heads[3].includes('标签数据'), '五列：名称/组别/售后数据/标签数据/操作 → ' + heads.join('|'));

  /* 切 100条/页 拿全 36 客服 */
  await click('.ib-page-size .bselect-trigger'); await wait(250);
  await page.evaluate(() => { const o = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label') || x).textContent.trim() === '100条/页'); o.click(); });
  await wait(500);

  /* 2. 逐行 DOM 结构 + 率闭合 */
  const rows = await page.evaluate(() => {
    const trs = [...document.querySelectorAll('.qc-cs-table tbody tr')].filter((tr) => tr.querySelectorAll('td').length >= 5);
    return trs.map((tr) => {
      const td = tr.querySelectorAll('td');
      const data = [...td[2].querySelectorAll('div')].map((d) => ({ lb: (d.querySelector('.lb') || {}).textContent || '', v: (d.querySelector('b') || {}).textContent || '' }));
      const tag = [...td[3].querySelectorAll('.qc-cs-tag-row')].map((d) => ({ scope: (d.querySelector('.scope') || {}).textContent || '', cnt: (d.querySelector('.cnt') || {}).textContent || '', rt: (d.querySelector('.rt') || {}).textContent || '' }));
      return { data, tag };
    });
  });
  ok(rows.length >= 30, '行数≥30（全客服）→ ' + rows.length);
  let badStruct = 0, badSilRate = 0, badNonRate = 0, badBound = 0;
  for (const r of rows) {
    const dSil = r.data.find((x) => x.lb.trim() === '静默'), dNon = r.data.find((x) => x.lb.trim() === '非静默'), dNN = r.data.find((x) => x.lb.trim() === '无需打标');
    const tSil = r.tag.find((x) => x.scope.trim() === '静默'), tNon = r.tag.find((x) => x.scope.trim() === '非静默');
    if (r.data.length !== 3 || r.tag.length !== 2 || !dSil || !dNon || !dNN || !tSil || !tNon) { badStruct++; continue; }
    const silent = num(dSil.v), sessions = num(dNon.v), noNeed = num(dNN.v);
    const silTag = num(tSil.cnt), silRate = num(tSil.rt), nonTag = num(tNon.cnt), nonRate = num(tNon.rt);
    const denom = sessions - noNeed;
    if (silent > 0 ? Math.abs(silRate - (silTag / silent) * 100) > 0.15 : silRate !== 0) badSilRate++;
    if (denom > 0 ? Math.abs(nonRate - (nonTag / denom) * 100) > 0.15 : nonRate !== 0) badNonRate++;
    if (silTag > silent || nonTag > denom || noNeed > sessions || nonTag < 0 || silTag < 0) badBound++;
  }
  ok(badStruct === 0, `逐行结构：售后数据3行(静默/非静默/无需打标)+标签数据2行(静默/非静默 打标数/率)（bad=${badStruct}）`);
  ok(badSilRate === 0, `静默打标率=静默打标数÷静默会话数（bad=${badSilRate}）`);
  ok(badNonRate === 0, `非静默打标率=非静默打标数÷(非静默会话−无需打标)（bad=${badNonRate}）`);
  ok(badBound === 0, `边界：打标≤分母、无需打标≤非静默会话（bad=${badBound}）`);

  /* 3. cs 内部闭合：rowsΣ = companyRankΣ（同源） */
  const closure = await page.evaluate(async () => {
    const m = await import('/src/pages/quality/qcCsData.ts');
    const f = m.CS_FILTER_ALL;
    let rows;
    try { rows = m.csRowsOf(f); } catch (e) { return { err: String(e) }; }
    const sum = (k) => rows.reduce((x, r) => x + r[k], 0);
    const rank = m.csCompanyRank(f);
    const rsum = (k) => rank.reduce((x, c) => x + c[k], 0);
    return {
      rowsNonTag: sum('tagged'), rankNonTag: rsum('taggedNonSilent'),
      rowsSilTag: sum('silentTagged'), rankSilTag: rsum('taggedSilent'),
      rowsSil: sum('silent'), rankSil: rsum('silentTotal'),
      rowsNon: sum('sessions'), rankNon: rsum('sessions'),
      rowsNoNeed: sum('noNeed'), rankNoNeed: rsum('noNeed'),
      hasRateAll: 'rateAll' in rows[0],
      n: rows.length,
    };
  });
  if (closure.err) { ok(false, 'cs内部闭合 import 失败: ' + closure.err); }
  else {
    ok(closure.n >= 30, 'csRowsOf 全客服 → ' + closure.n);
    ok(closure.rowsNonTag === closure.rankNonTag, `非静默打标 rowsΣ=rankΣ (${closure.rowsNonTag})`);
    ok(closure.rowsSilTag === closure.rankSilTag, `静默打标 rowsΣ=rankΣ (${closure.rowsSilTag})`);
    ok(closure.rowsSil === closure.rankSil, `静默会话 rowsΣ=rankΣ (${closure.rowsSil})`);
    ok(closure.rowsNon === closure.rankNon, `非静默会话 rowsΣ=rankΣ (${closure.rowsNon})`);
    ok(closure.rowsNoNeed === closure.rankNoNeed, `无需打标 rowsΣ=rankΣ (${closure.rowsNoNeed})`);
    ok(closure.hasRateAll === false, 'rateAll 字段已删除（未残留）');
  }

  /* 4. 两列排序气泡 */
  const pickSort = async (colLabel, metricLabel, dir) => {
    await page.evaluate((cl) => { const th = [...document.querySelectorAll('.qc-cs-table thead th.qc-pick-th')].find((t) => t.textContent.includes(cl)); th.click(); }, colLabel);
    await wait(250);
    const found = await page.evaluate(([ml, d]) => {
      const opt = [...document.querySelectorAll('.qc-cs-table .qc-sort-pick-opt')].find((o) => o.textContent.replace(/升序|降序/g, '').trim() === ml);
      if (!opt) return false;
      const ds = [...opt.querySelectorAll('.qc-dir-txt')].find((s) => s.textContent.trim() === d);
      ds.click(); return true;
    }, [metricLabel, dir]);
    await wait(350);
    return found;
  };
  /* 售后数据列 td[2]：div b 值序 静默0/非静默1/无需打标2 */
  const readData = (ri, vi) => page.evaluate(([ri, vi]) => {
    const trs = [...document.querySelectorAll('.qc-cs-table tbody tr')].filter((tr) => tr.querySelectorAll('td').length >= 5);
    return trs[ri].querySelectorAll('td')[2].querySelectorAll('div b')[vi].textContent.trim();
  }, [ri, vi]);
  const descData = async (vi) => { const a = num(await readData(0, vi)), b = num(await readData(1, vi)), c = num(await readData(2, vi)); return a >= b && b >= c; };
  /* 标签数据列 td[3]：按 scope 取 .cnt 或 .rt */
  const readTag = (ri, scope, field) => page.evaluate(([ri, scope, field]) => {
    const trs = [...document.querySelectorAll('.qc-cs-table tbody tr')].filter((tr) => tr.querySelectorAll('td').length >= 5);
    const row = [...trs[ri].querySelectorAll('td')[3].querySelectorAll('.qc-cs-tag-row')].find((d) => d.querySelector('.scope').textContent.trim() === scope);
    return row.querySelector(field).textContent.trim();
  }, [ri, scope, field]);
  const descTag = async (scope, field) => { const a = num(await readTag(0, scope, field)), b = num(await readTag(1, scope, field)), c = num(await readTag(2, scope, field)); return a >= b && b >= c; };

  ok((await pickSort('售后数据', '静默', '降序')) && await descData(0), '售后数据·按静默降序生效');
  ok((await pickSort('售后数据', '无需打标', '降序')) && await descData(2), '售后数据·按无需打标降序生效');
  ok((await pickSort('售后数据', '非静默', '降序')) && await descData(1), '售后数据·按非静默降序生效');
  ok((await pickSort('标签数据', '非静默打标率', '降序')) && await descTag('非静默', '.rt'), '标签数据·按非静默打标率降序生效');
  ok((await pickSort('标签数据', '静默打标数', '降序')) && await descTag('静默', '.cnt'), '标签数据·按静默打标数降序生效');
  /* 回默认：售后数据·非静默 降序（sessions），气泡随选择关闭 */
  await pickSort('售后数据', '非静默', '降序');
  await page.evaluate(() => document.querySelector('.qc-cs-list-head')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
  await wait(200);

  /* 5. 截图 1600 */
  await page.mouse.move(10, 10); await wait(150);
  const menuOpen = await page.evaluate(() => !!document.querySelector('.qc-cs-table .qc-sort-pick-menu'));
  ok(!menuOpen, '截图前排序浮层已收起');
  const tbl1600 = await page.$('.qc-cs-table');
  if (tbl1600) await tbl1600.screenshot({ path: OUT + '/cs-2col-1600.png' });
  const ov1600 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  ok(!ov1600, '1600·无横向溢出');

  /* 6. 1280 布局 */
  await page.setViewportSize({ width: 1280, height: 950 }); await wait(500);
  const heads1280 = await page.evaluate(() => [...document.querySelectorAll('.qc-cs-table thead th')].length);
  ok(heads1280 === 5, '1280·五列仍在');
  const ov1280 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  ok(!ov1280, '1280·无横向溢出');
  const tbl1280 = await page.$('.qc-cs-table');
  if (tbl1280) await tbl1280.screenshot({ path: OUT + '/cs-2col-1280.png' });

  /* 7. 看板回归（同源未破坏） */
  await page.setViewportSize({ width: 1600, height: 1000 }); await wait(300);
  await click('.qc-nav.qc-subnav', '接待看板'); await wait(1000);
  const board = await page.evaluate(() => ({
    banner: !!document.querySelector('.qc-cs-company'),
    trend: !!document.querySelector('.qc-cs-trend'),
  }));
  ok(board.banner && board.trend, '看板回归·公司块＋趋势仍在');

  ok(errors.length === 0, '无控制台错误' + (errors.length ? ': ' + errors.slice(0, 3).join(' || ') : ''));
  console.log(`\n==== ${pass}/${pass + fail} PASS ====`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();