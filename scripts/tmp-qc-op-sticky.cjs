/* 监控列表横滚＋操作列右固定验证：1440 溢出滚动时操作列贴右/投影/悬浮底色/展开行不受影响；2560 无溢出无投影；运维壳静态 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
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
  const geo = () => page.evaluate(() => {
    const wrap = document.querySelector('.qc-body');
    const tb = wrap.querySelector('table');
    const wr = wrap.getBoundingClientRect();
    const th = [...tb.querySelectorAll('thead th')].find((t) => t.textContent.includes('操作'));
    const tr = th.getBoundingClientRect();
    const td = tb.querySelector('tbody tr td.qc-op-sticky');
    const dr = td.getBoundingClientRect();
    const code = [...tb.querySelectorAll('thead th')].find((t) => t.textContent.includes('系列编码')).getBoundingClientRect();
    return {
      cw: wrap.clientWidth, sw: wrap.scrollWidth, sl: wrap.scrollLeft,
      float: tb.classList.contains('qc-op-float'),
      thRight: Math.round(tr.right), tdRight: Math.round(dr.right), wrapRight: Math.round(wr.right),
      tbRight: Math.round(tb.getBoundingClientRect().right),
      thPos: getComputedStyle(th).position, tdPos: getComputedStyle(td).position,
      tdBg: getComputedStyle(td).backgroundColor, tdShadow: getComputedStyle(td).boxShadow,
      codeX: Math.round(code.x), wrapX: Math.round(wr.x),
    };
  });

  await page.goto('http://127.0.0.1:5174/#qc-online', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await wait(1800);
  await click('.qc-nav.qc-subnav', '编码列表');
  await wait(1200);

  let g = await geo();
  ok(g.sw > g.cw, '1440 内容超出产生横滚 ' + JSON.stringify({ sw: g.sw, cw: g.cw }));
  ok(g.thPos === 'sticky' && g.tdPos === 'sticky', '操作列表头/单元格 sticky');
  ok(Math.abs(g.thRight - g.wrapRight) <= 2 && Math.abs(g.tdRight - g.wrapRight) <= 2, '未滚动时操作列已贴右缘 ' + JSON.stringify({ thRight: g.thRight, tdRight: g.tdRight, wrapRight: g.wrapRight }));
  ok(g.float && g.tdShadow !== 'none', '可横滚时左投影亮起');

  await page.evaluate(() => { document.querySelector('.qc-body').scrollLeft = 500; });
  await wait(400);
  g = await geo();
  ok(g.sl >= 490, '横滚生效 scrollLeft=500');
  ok(Math.abs(g.thRight - g.wrapRight) <= 2 && Math.abs(g.tdRight - g.wrapRight) <= 2, '滚动中操作列仍固定右缘');
  ok(g.codeX < g.wrapX, '其余列随滚动左移（系列编码已移出左缘）');
  ok(g.float, '滚动中投影保持');
  await page.screenshot({ path: OUT + '/qc-op-sticky-1-1440-scroll.png' });

  await page.hover('.qc-online-wide tbody tr td:nth-child(2)');
  await wait(200);
  g = await geo();
  ok(g.tdBg === 'rgb(252, 253, 255)', '行悬浮时固定列底色随行 ' + g.tdBg);

  await page.evaluate(() => { const el = document.querySelector('.qc-body'); el.scrollLeft = el.scrollWidth; });
  await wait(400);
  g = await geo();
  ok(!g.float && g.tdShadow === 'none', '滚到右端投影熄灭');
  ok(Math.abs(g.thRight - g.tbRight) <= 2, '右端操作列回归表格自然右缘 ' + JSON.stringify({ thRight: g.thRight, tbRight: g.tbRight }));

  await page.evaluate(() => { document.querySelector('.qc-body').scrollLeft = 0; });
  await wait(400);
  await click('.qc-online-wide tbody tr .arrow');
  await wait(500);
  const exp = await page.evaluate(() => {
    const td = document.querySelector('.qc-online-wide tbody tr.expand-row td');
    return { pos: getComputedStyle(td).position, colspan: td.getAttribute('colspan') };
  });
  ok(exp.pos === 'static' && exp.colspan === '11', '展开行整行不受固定列影响 ' + JSON.stringify(exp));
  g = await geo();
  ok(Math.abs(g.tdRight - g.wrapRight) <= 2, '展开态操作列仍贴右');
  await page.screenshot({ path: OUT + '/qc-op-sticky-2-expand.png' });
  await click('.qc-online-wide tbody tr .arrow');
  await wait(300);

  await page.setViewportSize({ width: 2560, height: 1260 });
  await wait(600);
  g = await geo();
  ok(g.sw <= g.cw + 1 && !g.float && g.tdShadow === 'none', '2560 无溢出＝不滚动无投影 ' + JSON.stringify({ sw: g.sw, cw: g.cw }));
  const wide = await page.evaluate(() => {
    const ths = [...document.querySelectorAll('.qc-online-wide thead th')];
    const hit = ths.find((t) => t.textContent.includes('命中问题类型')).getBoundingClientRect();
    const dept = ths.find((t) => t.textContent.includes('问题涉及部门')).getBoundingClientRect();
    const op = ths.find((t) => t.textContent.includes('操作')).getBoundingClientRect();
    const tb = document.querySelector('.qc-online-wide').getBoundingClientRect();
    return { hitEnd: Math.round(hit.right), deptX: Math.round(dept.x), opRight: Math.round(op.right), tbRight: Math.round(tb.right) };
  });
  ok(wide.hitEnd <= wide.deptX + 1, '宽视口命中/部门两列不重叠 ' + JSON.stringify(wide));
  ok(Math.abs(wide.opRight - wide.tbRight) <= 2, '宽视口操作列自然贴表格右缘');
  await page.screenshot({ path: OUT + '/qc-op-sticky-3-2560.png' });

  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('http://127.0.0.1:5174/#qc-center', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await page.reload({ waitUntil: 'networkidle' });
  await wait(1500);
  await click('.qc-nav', '编码列表');
  await wait(1200);
  const ops = await page.evaluate(() => {
    const tb = document.querySelector('.qc-body table');
    const th = [...tb.querySelectorAll('thead th')].find((t) => t.textContent.includes('操作'));
    const td = tb.querySelector('tbody tr td:last-child');
    return { cls: tb.className, thPos: getComputedStyle(th).position, tdPos: getComputedStyle(td).position };
  });
  ok(!ops.cls.includes('qc-online-wide') && !ops.cls.includes('qc-op-float') && ops.thPos === 'static' && ops.tdPos === 'static', '运维壳操作列不固定 ' + JSON.stringify(ops));
  await page.screenshot({ path: OUT + '/qc-op-sticky-4-ops.png' });

  ok(errors.length === 0, '零控制台错误 ' + JSON.stringify(errors.slice(0, 3)));
  console.log('RESULT pass=' + pass + ' fail=' + fail);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();