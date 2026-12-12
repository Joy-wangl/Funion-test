/* 接待明细 售后会话数复合三行（合计/静默/非静默，静默恒0）＋与打标统计三行逐行对齐。
   覆盖：会话数三行标签/数·合计=静默+非静默·静默=0·非静默=会话·打标统计三行不变·
        两列第i行顶边逐行对齐·标签定宽(会话40/打标76)·列内值左缘对齐·Σ非静默=看板组别卡·会话数排序生效·1280无溢出·无控制台错误 */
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
  const click = (sel, text) => page.evaluate(([s, t]) => {
    const els = [...document.querySelectorAll(s)];
    const el = t ? els.find((e) => (e.textContent || '').includes(t)) : els[0];
    if (!el) throw new Error('click target missing: ' + s + ' / ' + t);
    el.click();
  }, [sel, text ?? null]);
  const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };

  const boardGroups = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    return [...document.querySelectorAll('.qc-cs-company .co-card')].map((c) => ({
      name: c.querySelector('.co-card-name')?.textContent.trim(),
      sessions: num(c.querySelector('.co-card-base .co-m-sess b')?.textContent),
    }));
  });
  const drillCard = (nm) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card.co-card-drill')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').includes(n)); if (!c) throw new Error('card missing ' + n); c.click(); }, nm);
  const clickDetail = (n) => page.evaluate((g) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').trim() === g); const d = c.querySelector('.co-card-detail'); if (!d) throw new Error('detail missing ' + g); d.click(); }, n);
  const ensureAllRows = async () => {
    const has = await page.evaluate(() => !!document.querySelector('.ib-page-size'));
    if (has) {
      await page.evaluate(() => document.querySelector('.ib-page-size .bselect-trigger').click());
      await wait(200);
      await page.evaluate(() => { const el = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === '100条/页'); if (el) el.click(); });
      await wait(360);
    }
  };

  const listState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const tbl = document.querySelector('.qc-cs-table');
    if (!tbl) return { present: false };
    const rows = [...tbl.querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('.qc-cs-name')).map((tr) => {
      const td = [...tr.querySelectorAll('td')];
      const sessDivs = [...td[2].querySelectorAll(':scope > div')];
      const infoDivs = [...td[3].querySelectorAll(':scope > div')];
      const read = (d) => ({ lb: d.querySelector('.lb')?.textContent.trim(), n: num(d.querySelector('b')?.textContent), rate: d.querySelector('em') ? num(d.querySelector('em').textContent) : null });
      const tops = (divs) => divs.map((d) => Math.round(d.getBoundingClientRect().top * 10) / 10);
      const bLeft = (divs) => divs.map((d) => Math.round(d.querySelector('b').getBoundingClientRect().left * 10) / 10);
      const lbWidth = (divs) => divs.length ? Math.round(divs[0].querySelector('.lb').getBoundingClientRect().width) : 0;
      return {
        name: td[0].querySelector('.qc-cs-name')?.textContent.trim(),
        sess: sessDivs.map(read), info: infoDivs.map(read),
        sessTops: tops(sessDivs), infoTops: tops(infoDivs),
        sessBLeft: bLeft(sessDivs), infoBLeft: bLeft(infoDivs),
        sessLbW: lbWidth(sessDivs), infoLbW: lbWidth(infoDivs),
      };
    });
    return { present: true, rows };
  });

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(1200);
  await drillCard('天猫接待有限公司'); await wait(400);
  const bg = await boardGroups();
  await clickDetail(bg[0].name); await wait(500); await ensureAllRows();
  const L = await listState();
  ok(L.present && L.rows.length > 0, '接待明细列表可见');

  /* 会话数三行结构 */
  ok(L.rows.every((r) => r.sess.length === 3 && r.sess[0].lb === '合计' && r.sess[1].lb === '静默' && r.sess[2].lb === '非静默'), '会话数三行=合计/静默/非静默');
  ok(L.rows.every((r) => r.sess[1].n === 0), '静默恒0(按客服无静默单)');
  ok(L.rows.every((r) => r.sess[0].n === r.sess[1].n + r.sess[2].n), '合计=静默+非静默');
  ok(L.rows.every((r) => r.sess[2].n === r.sess[0].n), '非静默=合计(静默0)');
  /* 打标统计三行不变 */
  ok(L.rows.every((r) => r.info.length === 3 && r.info[0].lb === '非静默打标' && r.info[1].lb === '非静默未打标' && r.info[2].lb === '无需打标'), '打标统计三行保持');
  /* 逐行对齐：两列第i行顶边相等 */
  ok(L.rows.every((r) => r.sessTops.length === 3 && r.infoTops.length === 3 && r.sessTops.every((t, i) => Math.abs(t - r.infoTops[i]) <= 0.5)), '两列三行逐行顶边对齐');
  /* 标签定宽＋列内值左缘对齐 */
  ok(L.rows.every((r) => r.sessLbW === 40 && r.infoLbW === 76), '标签定宽 会话40/打标76 (实' + L.rows[0].sessLbW + '/' + L.rows[0].infoLbW + ')');
  ok(L.rows.every((r) => new Set(r.sessBLeft).size === 1 && new Set(r.infoBLeft).size === 1), '列内数值左缘对齐');
  /* 闭合：Σ非静默=看板组别卡 */
  const sumS = L.rows.reduce((s, r) => s + r.sess[2].n, 0);
  ok(sumS === bg[0].sessions, 'Σ非静默会话=看板组别卡 (' + sumS + '=' + bg[0].sessions + ')');
  await page.screenshot({ path: OUT + '/cs-sess-composite-1600.png', fullPage: true });

  /* 会话数排序：默认降序；点列头翻升序 */
  const d0 = L.rows.map((r) => r.sess[0].n);
  ok(d0.every((v, i) => i === 0 || d0[i - 1] >= v), '会话数默认降序 (' + d0.slice(0, 5).join(',') + ')');
  await page.evaluate(() => { const th = [...document.querySelectorAll('.qc-cs-table thead th')].find((t) => t.textContent.includes('售后会话数')); th.click(); });
  await wait(360);
  const Ls = await listState();
  const sv = Ls.rows.map((r) => r.sess[0].n);
  ok(sv.every((v, i) => i === 0 || sv[i - 1] <= v), '点列头翻升序生效 (' + sv.slice(0, 5).join(',') + ')');

  /* 1280 无溢出 */
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(ov <= 1, '1280 无横向溢出 (ov=' + ov + ')');
  const L8 = await listState();
  ok(L8.rows.every((r) => r.sessTops.every((t, i) => Math.abs(t - r.infoTops[i]) <= 0.5)), '1280 两列仍逐行对齐');
  await page.screenshot({ path: OUT + '/cs-sess-composite-1280.png', fullPage: true });

  const mine = errors.filter((e) => !/QcPermMember|POST_TYPES/.test(e));
  ok(mine.length === 0, '本次模块无控制台错误 (' + mine.length + ')' + (mine.length ? ': ' + mine.slice(0, 3).join(' | ') : ''));
  console.log('\n==== ' + pass + '/' + (pass + fail) + ' PASS ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();