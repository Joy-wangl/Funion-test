/* 接待看板·组别卡「明细」跳接待明细验证（Phase3）
   覆盖：公司卡仍「各组」无明细/组别卡右上悬浮明细(默认隐·hover显·pointer-events门控)/
        点明细→接待明细列表(看板隐)·公司+组别两条件预填可见/
        列表行 公司=看板公司·组别=该组·姓名副行仅接待类型(无公司重复)·Σ售后会话数=卡片接待会话数(对账闭合)·行数=共N条/
        清组别→公司全组(Σ=公司合计)·组别选项随公司联动/换公司→组别复位全部·选项级联/清公司→全部(跨公司)/
        返回看板→复位10公司全量总览(残留条件清空)/重复钻取明细稳定/1280筛选两列回绕无溢出/无控制台错误 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
const COMPANIES = ['宝妈接待有限公司', '天猫接待有限公司', '星辰接待有限公司', '云锦接待有限公司', '启明接待有限公司', '澜庭接待有限公司', '悦达接待有限公司', '恒信接待有限公司', '嘉禾接待有限公司', '北辰接待有限公司'];
const GROUP_N = Object.fromEntries(COMPANIES.map((c, i) => [c, 2 + (i % 2)]));
const groupsOf = (c) => { const p = c.replace('接待有限公司', ''); return Array.from({ length: GROUP_N[c] }, (_, g) => p + ['一', '二', '三', '四'][g] + '组'); };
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

  /* 看板公司块态：合计横幅会话＋公司/组别卡(名/会话/是否可下钻/有无明细钮) */
  const boardState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const present = !!document.querySelector('.qc-cs-company');
    const sumEl = document.querySelector('.qc-cs-company .co-sum');
    const totalSessions = num(sumEl?.querySelector('.co-m b')?.textContent);
    const cards = [...document.querySelectorAll('.qc-cs-company .co-card')].map((c) => ({
      name: c.querySelector('.co-card-name')?.textContent.trim(),
      sessions: num(c.querySelector('.co-card-base .co-m b')?.textContent),
      drill: c.classList.contains('co-card-drill'),
      hasGo: !!c.querySelector('.co-card-go'),
      hasDetail: !!c.querySelector('.co-card-detail'),
    }));
    const drilledName = document.querySelector('.qc-cs-company .qc-detail-name')?.textContent.trim() || null;
    return { present, totalSessions, cards, drilledName, view: document.querySelector('.qc-cs-company .qc-detail-back') ? 'groups' : 'companies' };
  });

  /* 接待明细列表态：五筛选值＋行(名/副行/组别/公司/会话/打标)＋共N条＋是否可见 */
  const listState = () => page.evaluate(() => {
    const num = (s) => { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
    const sec = document.querySelector('.qc-cs-table');
    if (!sec) return { present: false };
    const fieldVal = (lb) => {
      const f = [...document.querySelectorAll('.sg-filter .sg-field')].find((x) => (x.querySelector('label')?.textContent || '').trim() === lb);
      if (!f) return null;
      const bt = f.querySelector('.bselect-text');
      if (bt) return bt.textContent.trim();
      return f.querySelector('input')?.value ?? null;
    };
    const rows = [...document.querySelectorAll('.qc-cs-table tbody tr')].filter((tr) => tr.querySelector('.qc-cs-name')).map((tr) => {
      const td = [...tr.querySelectorAll('td')];
      return {
        name: td[0]?.querySelector('.qc-cs-name')?.textContent.trim(),
        subs: [...td[0].querySelectorAll('.qc-cs-sub')].map((s) => s.textContent.trim()),
        group: td[1]?.textContent.trim(),
        company: td[2]?.textContent.trim(),
        sessions: num(td[3]?.textContent),
        tagged: num(td[4]?.querySelectorAll('div')[0]?.textContent),
      };
    });
    const info = document.querySelector('.ib-pageinfo')?.textContent || '';
    const declared = num(info);
    const filterLabels = [...document.querySelectorAll('.sg-filter .sg-field > label')].map((l) => l.textContent.trim());
    const gridCols = (() => { const g = document.querySelector('.sg-filter .sg-grid'); return g ? getComputedStyle(g).gridTemplateColumns.trim().split(/\s+/).length : 0; })();
    return { present: true, filters: { company: fieldVal('公司'), group: fieldVal('组别'), agent: fieldVal('客服'), plat: fieldVal('平台'), rtype: fieldVal('接待类型') }, rows, declared, filterLabels, gridCols };
  });

  const drillCard = (nm) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card.co-card-drill')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').includes(n)); if (!c) throw new Error('card drill missing ' + n); c.click(); }, nm);
  const back = () => page.evaluate(() => { const b = document.querySelector('.qc-cs-company .qc-detail-back'); if (!b) throw new Error('back missing'); b.click(); });
  const navSub = (t) => click('.qc-nav.qc-subnav', t);
  /* 列表筛选下拉：按 label 定位 .sg-field，开触发器→精确匹配 .bselect-label 选项 */
  const pickFilter = async (lb, opt) => {
    await page.evaluate((l) => { const f = [...document.querySelectorAll('.sg-filter .sg-field')].find((x) => (x.querySelector('label')?.textContent || '').trim() === l); if (!f) throw new Error('field missing ' + l); f.querySelector('.bselect-trigger').click(); }, lb);
    await wait(220);
    await page.evaluate((o) => { const el = [...document.querySelectorAll('.bselect-menu .bselect-opt')].find((x) => (x.querySelector('.bselect-label')?.textContent || '').trim() === o); if (!el) throw new Error('opt missing ' + o); el.click(); }, opt);
    await wait(420);
  };
  const filterOpts = (lb) => page.evaluate((l) => { const f = [...document.querySelectorAll('.sg-filter .sg-field')].find((x) => (x.querySelector('label')?.textContent || '').trim() === l); f.querySelector('.bselect-trigger').click(); return new Promise((res) => setTimeout(() => { const opts = [...document.querySelectorAll('.bselect-menu .bselect-opt .bselect-label')].map((e) => e.textContent.trim()); document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); res(opts); }, 240)); }, lb);
  const hoverDetail = (groupName) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').trim() === n); if (!c) throw new Error('group card missing ' + n); const d = c.querySelector('.co-card-detail'); const before = getComputedStyle(d); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, defOpacity: before.opacity, defPE: before.pointerEvents }; }, groupName);
  const clickDetail = (groupName) => page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').trim() === n); const d = c.querySelector('.co-card-detail'); if (!d) throw new Error('detail missing ' + n); d.click(); }, groupName);

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-nav-parent', '客服监控'); await wait(1200);

  /* 1. 公司卡仍「各组」·无明细钮 */
  const b0 = await boardState();
  ok(b0.present && b0.view === 'companies' && b0.cards.length === 10, '默认看板10公司卡');
  ok(b0.cards.every((c) => c.drill && c.hasGo && !c.hasDetail), '公司卡均「各组」入口·无明细钮');
  const baseTotal = b0.totalSessions;

  /* 2. 下钻天猫→组别卡：每卡有明细钮·默认隐·hover显·pointer-events门控 */
  const CO = '天猫接待有限公司';
  await drillCard(CO); await wait(400);
  const bg = await boardState();
  ok(bg.view === 'groups' && bg.drilledName === CO && bg.cards.length === GROUP_N[CO], CO + ' 下钻组别卡数=' + GROUP_N[CO]);
  ok(bg.cards.every((c) => !c.drill && c.hasDetail && !c.hasGo), '组别卡均明细钮·无各组入口·不可下钻');
  const g0 = bg.cards[0];
  const hov = await hoverDetail(g0.name);
  ok(hov.defOpacity === '0' && hov.defPE === 'none', '明细钮默认隐(opacity0/pointer-events none)');
  await page.mouse.move(hov.x, hov.y); await wait(260);
  const hovAfter = await page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').trim() === n); const d = c.querySelector('.co-card-detail'); const cs = getComputedStyle(d); return { opacity: cs.opacity, pe: cs.pointerEvents, color: cs.color }; }, g0.name);
  ok(hovAfter.opacity === '1' && hovAfter.pe === 'auto', 'hover组别卡→明细钮显现(opacity1/pointer-events auto)');
  const detailClip = await page.evaluate(() => { const r = document.querySelector('.qc-cs-company').getBoundingClientRect(); return { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 40), width: Math.min(r.width + 32, 2560), height: r.height + 56 }; });
  await page.screenshot({ path: OUT + '/cs-detail-hover.png', clip: detailClip });

  /* 3. 点明细→接待明细列表：公司+组别预填·看板隐 */
  await clickDetail(g0.name); await wait(500);
  ok(!(await boardState()).present, '点明细后看板公司块隐藏(切列表)');
  const L1 = await listState();
  ok(L1.present, '接待明细列表可见');
  ok(JSON.stringify(L1.filterLabels) === JSON.stringify(['公司', '组别', '客服', '平台', '接待类型']), '列表五条件齐(公司/组别/客服/平台/接待类型) 实' + L1.filterLabels.join('/'));
  ok(L1.filters.company === CO, '公司条件预填=' + CO + ' (实' + L1.filters.company + ')');
  ok(L1.filters.group === g0.name, '组别条件预填=' + g0.name + ' (实' + L1.filters.group + ')');
  ok(L1.rows.length > 0 && L1.rows.every((r) => r.company === CO), '列表行公司均=' + CO);
  ok(L1.rows.every((r) => r.group === g0.name), '列表行组别均=' + g0.name);
  ok(L1.rows.every((r) => r.subs.length === 1 && !r.subs.includes(CO)), '姓名副行仅接待类型·无公司重复');
  const sum1 = L1.rows.reduce((s, r) => s + r.sessions, 0);
  ok(Math.abs(sum1 - g0.sessions) < 0.5, 'Σ列表售后会话数=卡片接待会话数 (' + sum1 + '=' + g0.sessions + ') 对账闭合');
  ok(L1.declared === L1.rows.length || (L1.declared === 0 && L1.rows.length <= 20), '共N条=行数(单页时分页隐) (' + L1.declared + '/' + L1.rows.length + ')');
  ok(L1.gridCols === 5, '1600 筛选单行五等分 (实' + L1.gridCols + ')');
  await page.screenshot({ path: OUT + '/cs-detail-list-1600.png', fullPage: true });

  /* 4. 清组别→公司全组：Σ=公司合计·组别选项=该公司组 */
  const gOpts = await filterOpts('组别');
  ok(JSON.stringify(gOpts) === JSON.stringify(['全部', ...groupsOf(CO)]), '组别选项随公司联动=' + CO + '组 (' + gOpts.join('/') + ')');
  await pickFilter('组别', '全部'); await wait(300);
  const L2 = await listState();
  ok(L2.filters.company === CO && L2.filters.group === '全部', '清组别→公司保留·组别=全部');
  ok(L2.rows.every((r) => r.company === CO), '清组别后行公司仍=' + CO);
  const uniqGroups = [...new Set(L2.rows.map((r) => r.group))].sort();
  ok(JSON.stringify(uniqGroups) === JSON.stringify(groupsOf(CO).slice().sort()), '清组别后覆盖公司全部组 (' + uniqGroups.join('/') + ')');
  const sum2 = L2.rows.reduce((s, r) => s + r.sessions, 0);
  ok(Math.abs(sum2 - bg.totalSessions) < 0.5, 'Σ公司全组会话=下钻公司合计横幅 (' + sum2 + '=' + bg.totalSessions + ')');

  /* 5. 换公司→组别复位全部·选项级联 */
  const CO2 = '宝妈接待有限公司';
  await pickFilter('公司', CO2); await wait(300);
  const L3 = await listState();
  ok(L3.filters.company === CO2 && L3.filters.group === '全部', '换公司→组别复位全部');
  ok(L3.rows.length > 0 && L3.rows.every((r) => r.company === CO2), '换公司后行公司均=' + CO2);
  const gOpts2 = await filterOpts('组别');
  ok(JSON.stringify(gOpts2) === JSON.stringify(['全部', ...groupsOf(CO2)]), '组别选项级联到新公司 (' + gOpts2.join('/') + ')');

  /* 6. 清公司→全部：跨公司·组别选项=全部组平铺 */
  await pickFilter('公司', '全部'); await wait(300);
  const L4 = await listState();
  ok(L4.filters.company === '全部' && L4.filters.group === '全部', '清公司→公司/组别均全部');
  ok([...new Set(L4.rows.map((r) => r.company))].length > 1, '清公司后列表跨多公司');
  const allG = await filterOpts('组别');
  ok(allG.length === 1 + COMPANIES.reduce((s, c) => s + GROUP_N[c], 0), '公司=全部时组别选项=全部组平铺 (' + allG.length + ')');

  /* 7. 返回看板→复位10公司全量总览(残留条件清空) */
  await navSub('接待看板'); await wait(600);
  const bBack = await boardState();
  ok(bBack.present && bBack.view === 'companies' && bBack.cards.length === 10, '返回看板复位10公司卡阵');
  ok(Math.abs(bBack.totalSessions - baseTotal) < 0.5, '返回看板会话合计复原(残留公司/组别条件已清) (' + bBack.totalSessions + '=' + baseTotal + ')');
  ok(bBack.cards.every((c) => c.sessions > 0), '返回看板各公司会话>0(未被残留条件过滤成单公司)');

  /* 8. 重复钻取明细稳定(无重复监听/状态污染) */
  await drillCard(CO); await wait(380);
  const bg2 = await boardState();
  await clickDetail(bg2.cards[0].name); await wait(450);
  const L5 = await listState();
  ok(L5.present && L5.filters.company === CO && L5.filters.group === bg2.cards[0].name, '二次明细跳转条件正确');
  ok(Math.abs(L5.rows.reduce((s, r) => s + r.sessions, 0) - bg2.cards[0].sessions) < 0.5, '二次明细Σ会话=卡片(稳定)');

  /* 9. 1280 窄视口：筛选两列回绕·无页面溢出·明细跳转仍闭合 */
  await navSub('接待看板'); await wait(500);
  await page.setViewportSize({ width: 1280, height: 900 }); await wait(500);
  await drillCard('星辰接待有限公司'); await wait(380);
  const bg3 = await boardState();
  await page.evaluate((n) => { const c = [...document.querySelectorAll('.qc-cs-company .co-card')].find((x) => (x.querySelector('.co-card-name')?.textContent || '').trim() === n); c.querySelector('.co-card-detail').click(); }, bg3.cards[0].name); await wait(450);
  const L6 = await listState();
  const ov1280 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(L6.gridCols === 2, '1280 筛选两列回绕 (实' + L6.gridCols + ')');
  ok(ov1280 <= 1, '1280 页面无横向溢出 (ov=' + ov1280 + ')');
  ok(L6.filters.company === '星辰接待有限公司' && L6.filters.group === bg3.cards[0].name, '1280 明细跳转条件正确');
  ok(Math.abs(L6.rows.reduce((s, r) => s + r.sessions, 0) - bg3.cards[0].sessions) < 0.5, '1280 明细Σ会话=卡片');
  await page.screenshot({ path: OUT + '/cs-detail-list-1280.png', fullPage: true });

  /* 控制台错误：排除用户并行在制品 QcPermMember.vue（品控-权限，非本次范围）的无关报错，仅核本次模块洁净 */
  const unrelated = errors.filter((e) => /QcPermMember|POST_TYPES/.test(e));
  const mine = errors.filter((e) => !/QcPermMember|POST_TYPES/.test(e));
  if (unrelated.length) console.log('  [note] 排除无关在制品报错 ' + unrelated.length + ' 条(QcPermMember.vue 重复声明 POST_TYPES，用户并行WIP，非本次范围)');
  ok(mine.length === 0, '本次模块无控制台错误 (' + mine.length + ')' + (mine.length ? ': ' + mine.slice(0, 3).join(' | ') : ''));
  console.log('\n==== ' + pass + '/' + (pass + fail) + ' PASS ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();