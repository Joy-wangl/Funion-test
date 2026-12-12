/* 监控列表·复合列查询条件浮层(图二样式)＋区间筛选贯通验证
   覆盖：列序/数据自核/浮层行与输入与升降序/应用区间/清除区间/徽章/筛选面板同键同步/重置/排序不收起/colspan/横滚固定列/运维壳不变 */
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
  const head = (label) => page.evaluate((lb) => {
    const th = [...document.querySelectorAll('.qc-online-wide thead th')].find((t) => t.textContent.includes(lb));
    return {
      color: getComputedStyle(th).color,
      open: th.classList.contains('open'),
      paths: th.querySelectorAll('.sort-th-ico path').length,
      badge: th.querySelector('.qc-cond-badge')?.textContent.trim() ?? null,
    };
  }, label);
  const menu = () => page.evaluate(() => {
    const m = document.querySelector('.qc-cond-menu');
    if (!m) return null;
    const cs = getComputedStyle(m);
    return {
      rows: [...m.querySelectorAll('.qc-cond-row')].map((r) => ({
        label: r.querySelector('.qc-cond-lb').textContent.trim(),
        ph: [...r.querySelectorAll('.qc-cond-input')].map((i) => i.placeholder),
        vals: [...r.querySelectorAll('.qc-cond-input')].map((i) => i.value),
        dirs: [...r.querySelectorAll('.qc-dir-txt')].map((d) => d.textContent.trim() + (d.classList.contains('on') ? '*' : '')),
      })),
      clear: m.querySelector('.qc-cond-clear')?.textContent.trim() ?? null,
      apply: m.querySelector('.qc-cond-apply')?.textContent.trim() ?? null,
      w: Math.round(m.getBoundingClientRect().width),
      bg: cs.backgroundColor, radius: cs.borderRadius, border: cs.borderTopWidth,
    };
  });
  const colNums = (idx, re) => page.evaluate(([i, src]) => {
    const rx = new RegExp(src);
    return [...document.querySelectorAll('.qc-online-wide tbody tr')]
      .filter((tr) => !tr.classList.contains('expand-row') && tr.children.length > 1)
      .map((tr) => {
        const m = (tr.children[i]?.textContent || '').replace(/\s+/g, ' ').match(rx);
        return m ? Number(m[1]) : NaN;
      });
  }, [idx, re.source]);
  const rowCount = () => page.evaluate(() => [...document.querySelectorAll('.qc-online-wide tbody tr')].filter((tr) => !tr.classList.contains('expand-row') && tr.children.length > 1).length);
  // 线上列表自身分页总数（从表格 .qc-body 向后找同级 .ib-pagination，避开隐藏子页常驻 DOM 的同类分页）；分页隐藏(≤1页)时回退渲染行数
  const total = () => page.evaluate(() => {
    const body = document.querySelector('.qc-online-wide')?.closest('.qc-body');
    if (!body) return null;
    let el = body.nextElementSibling;
    while (el) {
      if (el.classList.contains('ib-pagination')) {
        const m = (el.querySelector('.ib-pageinfo')?.textContent || '').match(/共\s*([\d,]+)\s*条/);
        return m ? Number(m[1].replace(/,/g, '')) : null;
      }
      el = el.nextElementSibling;
    }
    return [...document.querySelectorAll('.qc-online-wide tbody tr')].filter((tr) => !tr.classList.contains('expand-row') && tr.children.length > 1).length;
  });
  const fillRow = (row, which, val) => page.fill(`.qc-cond-menu .qc-cond-row:nth-child(${row}) .qc-cond-input:${which === 'min' ? 'first' : 'last'}-child`, val);
  const outClick = async () => {
    const pt = await page.evaluate(() => {
      const r = document.querySelector('.qc-title').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.click(pt.x, pt.y);
    await wait(250);
  };

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-subnav', '编码列表');
  await wait(1200);

  const heads = await page.evaluate(() => [...document.querySelectorAll('.qc-online-wide thead th')].map((t) => t.textContent.replace(/\s+/g, '').trim()));
  ok(JSON.stringify(heads) === JSON.stringify(['', '系列编码', '系列评分', '订单数据', '聊天数据', '评价数据', '上架平台', '命中问题类型', '问题涉及部门', '运维归属', '操作']), '列序不变 ' + JSON.stringify(heads));
  const baseCount = await rowCount();
  ok(baseCount > 0, '默认有数据 ' + baseCount);
  const baseTotal = await total();
  ok(baseTotal > baseCount, '分页总数大于单页渲染数 ' + baseTotal);

  // 聊天浮层结构（图二）
  await click('.qc-online-wide thead th', '聊天数据');
  await wait(250);
  let m = await menu();
  ok(m && m.rows.map((r) => r.label).join(',') === '会话总数,已分析会话,分析覆盖率,风险会话,风险率', '聊天浮层五行指标');
  ok(m && m.rows.every((r) => r.ph.join(',') === '最小,最大' && r.dirs.join(',') === '升序,降序'), '每行最小~最大输入＋升序/降序');
  ok(m && m.clear === null && m.apply === '应用区间', '空区间脚部仅应用区间');
  ok(m && m.w === 380 && m.bg === 'rgb(255, 255, 255)' && m.radius === '8px' && m.border === '0px', '白卡380宽圆角无边框(图二) ' + JSON.stringify({ w: m && m.w }));
  let h = await head('聊天数据');
  ok(h.open && h.color === 'rgb(79, 124, 255)' && h.paths === 2, '打开态列头蓝字灰双箭');
  await page.screenshot({ path: OUT + '/qc-cond-1-chat.png' });
  await outClick();
  ok((await menu()) === null, '点外部收起浮层');

  // 浮层内排序：不收起＋实时生效＋再点同方向清除
  await click('.qc-online-wide thead th', '聊天数据');
  await wait(250);
  await click('.qc-cond-menu .qc-cond-row:nth-child(5) .qc-dir-txt', '降序');
  await wait(600);
  const rates = await colNums(4, /风险率：?s*(\d+(?:\.\d+)?)%/);
  ok(rates.every((v, i) => i === 0 || rates[i - 1] >= v), '风险率降序实时生效 ' + JSON.stringify(rates));
  ok((await menu()) !== null, '条件浮层内点排序不收起');
  h = await head('聊天数据');
  ok(h.paths === 1, '排序中单三角');
  m = await menu();
  ok(m && m.rows[4].dirs.join(',') === '升序,降序*', '当前降序常亮');
  await click('.qc-cond-menu .qc-cond-row:nth-child(5) .qc-dir-txt', '降序');
  await wait(600);
  h = await head('聊天数据');
  ok(h.paths === 2, '再点同方向清除排序恢复双箭');
  await outClick();

  // 评分区间：应用→过滤＋徽章；重开保留；清除区间→恢复
  await click('.qc-online-wide thead th', '系列评分');
  await wait(250);
  m = await menu();
  ok(m && m.rows.map((r) => r.label).join(',') === '系列评分,品质,物流,售后,退款,差评', '评分浮层六行指标');
  await fillRow(1, 'min', '70');
  await fillRow(1, 'max', '75');
  await wait(200);
  m = await menu();
  ok(m && m.clear === '清除区间', '有区间草稿出现清除区间');
  await page.screenshot({ path: OUT + '/qc-cond-2-score-draft.png' });
  await click('.qc-cond-apply');
  await wait(700);
  ok((await menu()) === null, '应用区间后收起');
  const scores = await colNums(2, /^(\d+(?:\.\d+)?)/);
  const scoreTotal = await total();
  ok(scores.length > 0 && scoreTotal < baseTotal && scores.every((v) => v >= 70 && v <= 75), '总分区间过滤生效(总数 ' + baseTotal + '→' + scoreTotal + ') ' + JSON.stringify(scores));
  h = await head('系列评分');
  ok(h.badge === '1', '已生效区间列头徽章=1 ' + h.badge);
  await page.screenshot({ path: OUT + '/qc-cond-3-score-applied.png' });
  await click('.qc-online-wide thead th', '系列评分');
  await wait(250);
  m = await menu();
  ok(m && m.rows[0].vals.join(',') === '70,75', '重开浮层保留已生效区间');
  await click('.qc-cond-clear');
  await wait(700);
  ok((await total()) === baseTotal, '清除区间恢复全量 ' + (await total()));
  h = await head('系列评分');
  ok(h.badge === null, '清除后徽章消失');
  m = await menu();
  ok(m && m.rows[0].vals.join(',') === ',' && m.clear === null, '清除后输入清空且浮层保持');
  await outClick();

  // 订单区间：与筛选面板同键同步
  await click('.qc-online-wide thead th', '订单数据');
  await wait(250);
  m = await menu();
  ok(m && m.rows.map((r) => r.label).join(',') === '订单总数,退款订单,售后单,退款率,售后率', '订单浮层五行指标');
  await fillRow(4, 'min', '2');
  await fillRow(4, 'max', '3');
  await click('.qc-cond-apply');
  await wait(700);
  const rr = await colNums(3, /退款率：?s*(\d+(?:\.\d+)?)%/);
  ok(rr.length > 0 && rr.every((v) => v >= 2 && v <= 3), '退款率区间过滤生效 ' + JSON.stringify(rr));
  const panelVals = await page.evaluate(() => {
    const f = [...document.querySelectorAll('.sg-field')].find((x) => x.querySelector('label')?.textContent.includes('退款率'));
    return [...f.querySelectorAll('input')].map((i) => i.value);
  });
  ok(panelVals.join(',') === '2,3', '筛选面板退款率输入同键同步 ' + JSON.stringify(panelVals));
  await page.screenshot({ path: OUT + '/qc-cond-4-order-applied.png' });
  await click('.sg-btn', '重置');
  await wait(700);
  ok((await rowCount()) === baseCount && (await head('订单数据')).badge === null, '重置清空区间与徽章');

  // 聊天覆盖率 / 评价占比区间
  await click('.qc-online-wide thead th', '聊天数据');
  await wait(250);
  await fillRow(3, 'min', '10');
  await click('.qc-cond-apply');
  await wait(700);
  const cov = await colNums(4, /\((\d+(?:\.\d+)?)%\)/);
  ok(cov.length > 0 && cov.every((v) => v >= 10), '覆盖率区间过滤生效 ' + JSON.stringify(cov));
  await click('.qc-online-wide thead th', '聊天数据');
  await wait(250);
  await click('.qc-cond-clear');
  await wait(600);
  await outClick();
  await click('.qc-online-wide thead th', '评价数据');
  await wait(250);
  m = await menu();
  ok(m && m.rows.map((r) => r.label).join(',') === '评价数,差评数,差评占比', '评价浮层三行指标');
  await fillRow(3, 'max', '1.5');
  await click('.qc-cond-apply');
  await wait(700);
  const br = await colNums(5, /差评占比：?s*(\d+(?:\.\d+)?)%/);
  ok(br.length > 0 && br.every((v) => v <= 1.5), '差评占比区间过滤生效 ' + JSON.stringify(br));
  await click('.sg-btn', '重置');
  await wait(700);

  // 展开/空态 colspan＋横滚固定列仍在
  await click('.qc-online-wide tbody tr .arrow');
  await wait(400);
  ok(await page.evaluate(() => document.querySelector('.qc-online-wide tbody tr.expand-row td').getAttribute('colspan') === '11'), '展开行colspan=11');
  await click('.qc-online-wide tbody tr .arrow');
  await wait(300);
  await page.fill('.sg-input', 'zzz不存在');
  await click('.sg-btn', '查询');
  await wait(700);
  ok(await page.evaluate(() => {
    const td = document.querySelector('.qc-online-wide tbody tr td[colspan]');
    return td && td.getAttribute('colspan') === '11';
  }), '空态colspan=11');
  await click('.sg-btn', '重置');
  await wait(700);
  await page.setViewportSize({ width: 1440, height: 900 });
  await wait(500);
  const geo = await page.evaluate(() => {
    const wrap = document.querySelector('.qc-body');
    const th = [...wrap.querySelectorAll('thead th')].find((t) => t.textContent.includes('操作'));
    return { sw: wrap.scrollWidth, cw: wrap.clientWidth, opRight: Math.round(th.getBoundingClientRect().right), wrapRight: Math.round(wrap.getBoundingClientRect().right) };
  });
  ok(geo.sw > geo.cw && Math.abs(geo.opRight - geo.wrapRight) <= 2, '1440横滚＋操作列仍固定 ' + JSON.stringify(geo));
  await page.screenshot({ path: OUT + '/qc-cond-5-1440.png' });

  // 运维壳不变
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('http://127.0.0.1:5174/#qc-center', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await page.reload({ waitUntil: 'networkidle' });
  await wait(1500);
  await click('.qc-nav', '编码列表');
  await wait(1200);
  const opsHeads = await page.evaluate(() => [...document.querySelectorAll('.qc-body table thead th')].map((t) => t.textContent.replace(/\s+/g, '').trim()));
  ok(!opsHeads.includes('系列评分') && opsHeads.includes('订单量') && opsHeads.includes('健康等级'), '运维壳列结构不变');
  await click('.qc-body table thead th', '订单量');
  await wait(600);
  ok(await page.evaluate(() => !document.querySelector('.qc-cond-menu') && !document.querySelector('.qc-cond-badge')), '运维壳无条件浮层/徽章');
  ok(await page.evaluate(() => {
    const th = [...document.querySelectorAll('.qc-body table thead th')].find((t) => t.textContent.includes('订单量'));
    return th.querySelectorAll('.sort-th-ico path').length === 2;
  }), '运维壳排序仍双箭');

  ok(errors.length === 0, '零控制台错误 ' + JSON.stringify(errors.slice(0, 3)));
  console.log('RESULT pass=' + pass + ' fail=' + fail);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();