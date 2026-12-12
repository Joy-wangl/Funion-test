/* 接待明细 Phase4：删公司列＋名称副行补公司＋打标统计同步看板字段族（非静默打标/非静默未打标/无需打标）＋打标率分母改 sessions−noNeed
   覆盖：表头五列(无公司列)·td=5·名称副行=[公司,接待类型]·公司∈看板10公司·
        打标统计三行标签/数/率(无需打标无率)·逐行 denom=sessions−noNeed·非静默打标+未打标=denom·率=round(数/denom)·打标率+未打标率≈100·
        与看板组别卡对账(Σ会话/Σ非静默打标/Σ未打标/Σ无需打标=卡片)·排序气泡四指标(含无需打标)排序生效·
        公司筛选仍在(五条件)·明细跳转预填公司+组别·1280两列回绕无溢出·无控制台错误·截图1600/1280 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
const COMPANIES = ['宝妈接待有限公司', '天猫接待有限公司', '星辰接待有限公司', '云锦接待有限公司', '启明接待有限公司', '澜庭接待有限公司', '悦达接待有限公司', '恒信接待有限公司', '嘉禾接待有限公司', '北辰接待有限公司'];
const GROUP_N = Object.fromEntries(COMPANIES.map((c, i) => [c, 2 + (i % 2)]));
const groupsOf = (c) => { const p = c.replace('接待有限公司', ''); return Array.from({ length: GROUP_N[c] }, (_, g) => p + ['一', '二', '三', '四'][g] + '组'); };
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };
const r1 = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);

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

  /* 看板态：合计横幅会话＋公司/组别卡 */
  const boardState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const present = !!document.querySelector('.qc-cs-company');
    const cards = [...document.querySelectorAll('.qc-cs-company .co-card')].map((c) => ({
      name: c.querySelector('.co-card-name')?.textContent.trim(),
      sessions: num(c.querySelector('.co-card-base .co-m-sess b')?.textContent),
      noNeed: num(c.querySelector('.co-card-base .co-noneed')?.textContent),
      taggedNon: num(c.querySelector('.co-card-pair .co-cell:nth-child(1) .co-cell-v b')?.textContent),
      untaggedNon: num(c.querySelector('.co-card-pair .co-cell:nth-child(2) .co-cell-v b')?.textContent),
      rateNon: num(c.querySelector('.co-card-pair .co-cell:nth-child(1) em')?.textContent),
      drill: c.classList.contains('co-card-drill'),
      hasDetail: !!c.querySelector('.co-card-detail'),
    }));
    const drilledName = document.querySelector('.qc-cs-company .qc-detail-name')?.textContent.trim() || null;
    return { present, cards, drilledName, view: document.querySelector('.qc-cs-company .qc-detail-back') ? 'groups' : 'companies' };
  });

  /* 接待明细列表态（Phase4 五列）：表头/筛选/行(名称副行·组别·会话·打标统计三行) */
  const listState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const tbl = document.querySelector('.qc-cs-table');
    if (!tbl) return { present: false };
    const headers = [...tbl.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    const fieldVal = (lb) => {
      const f = [...document.querySelectorAll('.sg-filter .sg-field')].find((x) => (x.querySelector('label')?.textContent || '').trim() === lb);
      if (!f) return null;
      const bt = f.querySelector('.bselect-text');
      if (bt) return bt.textContent.trim();
      return f.querySelector('input')?.value ?? null;
    };
    const line = (d) => d ? { lb: d.querySelector('.lb')?.textContent.trim(), n: num(d.querySelector('b')?.textContent), rate: d.querySelector('em') ? num(d.querySelector('em').textContent) : null } : null;
    const rows = [...tbl.querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('.qc-cs-name')).map((tr) => {
      const td = [...tr.querySelectorAll('td')];
      const divs = [...td[3].querySelectorAll(':scope > div')];
      return {
        tdCount: td.length,
        name: td[0].querySelector('.qc-cs-name')?.textContent.trim(),
        subs: [...td[0].querySelectorAll('.qc-cs-sub')].map((s) => s.textContent.trim()),
        group: td[1]?.textContent.trim(),
        sessions: num(td[2]?.textContent),
        non: line(divs[0]), un: line(divs[1]), noNeed: line(divs[2]),
        ops: [...td[4].querySelectorAll('a')].map((a) => a.textContent.trim()),
      };
    });
    const declared = num(document.querySelector('.ib-pageinfo')?.textContent || '');
    const filterLabels = [...document.querySelectorAll('.sg-filter .sg-field > label')].map((l) => l.textContent.trim());
    const gridCols = (() => { const g = document.querySelector('.sg-filter .sg-grid'); return g ? getComputedStyle(g).gridTemplateColumns.trim().split(/\s+/).length : 0; })();
    return { present: true, headers, filters: { company: fieldVal('公司'), group: fieldVal('组别'), agent: fieldVal('客服'), plat: fieldVal('平台'), rtype: fieldVal('接待类型') }, rows, declared, filterLabels, gridCols };
  });

  const drillCard = (nm) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card.co-card-drill')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').includes(n)); if (!c) throw new Error('card drill missing ' + n); c.click(); }, nm);
  const navSub = (t) => click('.qc-nav.qc-subnav', t);
  const clickDetail = (groupName) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').trim() === n); const d = c.querySelector('.co-card-detail'); if (!d) throw new Error('detail missing ' + n); d.click(); }, groupName);
  const pickFilter = async (lb, opt) => {
    await page.evaluate((l) => { const f = [...document.querySelectorAll('.sg-filter .sg-field')].find((x) => (x.querySelector('label')?.textContent || '').trim() === l); if (!f) throw new Error('field missing ' + l); f.querySelector('.bselect-trigger').click(); }, lb);
    await wait(220);
    await page.evaluate((o) => { const el = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === o); if (!el) throw new Error('opt missing ' + o); el.click(); }, opt);
    await wait(420);
  };
  const ensureAllRows = async () => {
    const has = await page.evaluate(() => !!document.querySelector('.ib-page-size'));
    if (has) {
      await page.evaluate(() => document.querySelector('.ib-page-size .bselect-trigger').click());
      await wait(200);
      await page.evaluate(() => { const el = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === '100条/页'); if (el) el.click(); });
      await wait(360);
    }
  };
  /* 打标统计列头排序气泡：开→读指标标签 */
  const openPick = async () => { await page.evaluate(() => { const th = [...document.querySelectorAll('.qc-cs-table thead th')].find((t) => t.textContent.includes('打标统计')); th.click(); }); await wait(220); };
  const pickLabels = () => page.evaluate(() => [...document.querySelectorAll('.qc-sort-pick-menu .qc-sort-pick-opt')].map((o) => o.childNodes[0].textContent.trim()));
  const pickMetric = async (label) => { await page.evaluate((l) => { const o = [...document.querySelectorAll('.qc-sort-pick-menu .qc-sort-pick-opt')].find((x) => x.childNodes[0].textContent.trim() === l); if (!o) throw new Error('metric missing ' + l); o.click(); }, label); await wait(360); };

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(1200);

  /* 1. 看板回归：10公司卡·可下钻 */
  const b0 = await boardState();
  ok(b0.present && b0.view === 'companies' && b0.cards.length === 10, '看板10公司卡(回归)');
  ok(b0.cards.every((c) => c.drill), '公司卡均可下钻(回归)');

  /* 2. 下钻天猫→组别卡(有明细钮)→点明细入列表 */
  const CO = '天猫接待有限公司';
  await drillCard(CO); await wait(400);
  const bg = await boardState();
  ok(bg.view === 'groups' && bg.cards.length === GROUP_N[CO] && bg.cards.every((c) => c.hasDetail), CO + ' 组别卡有明细钮');
  const g0 = bg.cards[0];
  await clickDetail(g0.name); await wait(500);
  await ensureAllRows();
  const L = await listState();
  ok(L.present, '接待明细列表可见');

  /* 3. 表头五列·无公司列·td=5 */
  ok(JSON.stringify(L.headers) === JSON.stringify(['客服名称', '组别', '售后会话数', '打标统计', '操作']), '表头五列(无公司列) 实' + L.headers.join('/'));
  ok(!L.headers.includes('公司'), '公司列已删除');
  ok(L.rows.length > 0 && L.rows.every((r) => r.tdCount === 5), '每行td=5');

  /* 4. 名称副行=[公司,接待类型]·公司∈看板10公司·公司=预填CO */
  ok(L.rows.every((r) => r.subs.length === 2 && r.subs[0] === CO && ['坐班', '居家'].includes(r.subs[1])), '名称副行=[公司,接待类型] 实' + JSON.stringify(L.rows[0].subs));
  ok(L.rows.every((r) => COMPANIES.includes(r.subs[0])), '副行公司∈看板10公司');
  ok(L.filters.company === CO && L.filters.group === g0.name, '明细跳转预填公司+组别 (' + L.filters.company + '/' + L.filters.group + ')');
  ok(JSON.stringify(L.filterLabels) === JSON.stringify(['公司', '组别', '客服', '平台', '接待类型']), '公司筛选仍在·五条件齐');
  ok(L.rows.every((r) => r.group === g0.name), '行组别均=' + g0.name);

  /* 5. 打标统计三行标签/数/率结构 */
  ok(L.rows.every((r) => r.non.lb === '非静默打标' && r.un.lb === '非静默未打标' && r.noNeed.lb === '无需打标'), '打标统计三行标签=非静默打标/非静默未打标/无需打标');
  ok(L.rows.every((r) => r.non.rate !== null && r.un.rate !== null && r.noNeed.rate === null), '非静默打标/未打标带率·无需打标仅数');
  ok(L.rows.every((r) => JSON.stringify(r.ops) === JSON.stringify(['关联售后单', '查看会话'])), '操作列两入口保留');

  /* 6. 逐行算术：denom=sessions−noNeed·打标+未打标=denom·率=round(数/denom)·两率≈100 */
  let arithOk = true, rateOk = true, sum100Ok = true;
  for (const r of L.rows) {
    const denom = r.sessions - r.noNeed.n;
    if (r.non.n + r.un.n !== denom) arithOk = false;
    if (Math.abs(r.non.rate - r1(r.non.n, denom)) > 0.05 || Math.abs(r.un.rate - r1(r.un.n, denom)) > 0.05) rateOk = false;
    if (denom > 0 && Math.abs(r.non.rate + r.un.rate - 100) > 0.15) sum100Ok = false;
  }
  ok(arithOk, '逐行 非静默打标+未打标=接待会话数−无需打标');
  ok(rateOk, '逐行 打标率/未打标率=round(数÷(会话−无需打标))');
  ok(sum100Ok, '逐行 打标率+未打标率≈100%(denom>0)');

  /* 7. 与看板组别卡对账闭合 */
  const sumS = L.rows.reduce((s, r) => s + r.sessions, 0);
  const sumT = L.rows.reduce((s, r) => s + r.non.n, 0);
  const sumU = L.rows.reduce((s, r) => s + r.un.n, 0);
  const sumN = L.rows.reduce((s, r) => s + r.noNeed.n, 0);
  ok(sumS === g0.sessions, 'Σ列表会话=卡片接待会话数 (' + sumS + '=' + g0.sessions + ')');
  ok(sumT === g0.taggedNon, 'Σ列表非静默打标=卡片非静默打标数 (' + sumT + '=' + g0.taggedNon + ')');
  ok(sumU === g0.untaggedNon, 'Σ列表非静默未打标=卡片非静默未打标数 (' + sumU + '=' + g0.untaggedNon + ')');
  ok(sumN === g0.noNeed, 'Σ列表无需打标=卡片无需打标数 (' + sumN + '=' + g0.noNeed + ')');
  ok(L.declared === L.rows.length || (L.declared === 0 && L.rows.length <= 20), '共N条=行数 (' + L.declared + '/' + L.rows.length + ')');
  ok(L.gridCols === 5, '1600 筛选单行五等分 (实' + L.gridCols + ')');
  await page.screenshot({ path: OUT + '/cs-detail-fields-1600.png', fullPage: true });

  /* 8. 排序气泡四指标·无需打标/打标率排序生效 */
  await openPick();
  const labels = await pickLabels();
  ok(JSON.stringify(labels) === JSON.stringify(['非静默打标', '非静默未打标', '无需打标', '非静默打标率']), '排序气泡四指标 实' + labels.join('/'));
  await pickMetric('无需打标');
  const sN = (await listState()).rows.map((r) => r.noNeed.n);
  ok(sN.every((v, i) => i === 0 || sN[i - 1] >= v), '按无需打标降序生效 (' + sN.slice(0, 6).join(',') + ')');
  await openPick(); await pickMetric('非静默打标率');
  const sR = (await listState()).rows.map((r) => r.non.rate);
  ok(sR.every((v, i) => i === 0 || sR[i - 1] >= v), '按非静默打标率降序生效 (' + sR.slice(0, 6).join(',') + ')');
  await openPick(); await pickMetric('非静默打标');
  const sT = (await listState()).rows.map((r) => r.non.n);
  ok(sT.every((v, i) => i === 0 || sT[i - 1] >= v), '按非静默打标降序生效 (' + sT.slice(0, 6).join(',') + ')');

  /* 9. 清公司→全部：跨公司·副行公司多样·算术仍闭合 */
  await pickFilter('公司', '全部'); await wait(300); await ensureAllRows();
  const Lall = await listState();
  ok(Lall.filters.company === '全部' && [...new Set(Lall.rows.map((r) => r.subs[0]))].length > 1, '清公司→跨多公司(副行公司多样)');
  let allArith = true;
  for (const r of Lall.rows) { const d = r.sessions - r.noNeed.n; if (r.non.n + r.un.n !== d || Math.abs(r.non.rate - r1(r.non.n, d)) > 0.05) allArith = false; }
  ok(allArith, '全部公司逐行算术仍闭合');

  /* 10. 1280 窄视口：两列回绕·无溢出·明细跳转闭合 */
  await navSub('接待看板'); await wait(500);
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500);
  await drillCard('星辰接待有限公司'); await wait(380);
  const bg3 = await boardState();
  await clickDetail(bg3.cards[0].name); await wait(450); await ensureAllRows();
  const L6 = await listState();
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(L6.gridCols === 2, '1280 筛选两列回绕 (实' + L6.gridCols + ')');
  ok(ov <= 1, '1280 页面无横向溢出 (ov=' + ov + ')');
  ok(L6.headers.length === 5 && !L6.headers.includes('公司'), '1280 仍五列无公司列');
  ok(L6.rows.reduce((s, r) => s + r.sessions, 0) === bg3.cards[0].sessions, '1280 Σ会话=卡片(闭合)');
  await page.screenshot({ path: OUT + '/cs-detail-fields-1280.png', fullPage: true });

  const mine = errors.filter((e) => !/QcPermMember|POST_TYPES/.test(e));
  const unrelated = errors.filter((e) => /QcPermMember|POST_TYPES/.test(e));
  if (unrelated.length) console.log('  [note] 排除无关在制品报错 ' + unrelated.length + ' 条(QcPermMember.vue，用户并行WIP)');
  ok(mine.length === 0, '本次模块无控制台错误 (' + mine.length + ')' + (mine.length ? ': ' + mine.slice(0, 3).join(' | ') : ''));
  console.log('\n==== ' + pass + '/' + (pass + fail) + ' PASS ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();