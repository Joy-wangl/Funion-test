/* 评分面板·优化阶段条双态验证：商品分补「达标后优化结束(绿)/周期内优化(琥珀)」阶段条（按商品事实展示），
   店铺维度补周期内优化态（TB-2063 种子）；开放式绿条口径不变；折叠/无任务态不露条；exp 指引不受影响 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const wait = (ms) => page.waitForTimeout(ms);
  const click = (sel, text) => page.evaluate(([s, t]) => {
    const els = [...document.querySelectorAll(s)];
    const el = t ? els.find((e) => (e.textContent || '').includes(t)) : els[0];
    if (!el) throw new Error('click target missing: ' + s + ' / ' + t);
    el.click();
  }, [sel, text ?? null]);
  const sess = (code) => click('.csw-sess-card', code);
  const fold = () => click('.cwb-opt-fold');
  const state = () => page.evaluate(() => {
    const panel = [...document.querySelectorAll('.cwb-panel')].find((p) => p.querySelector('.cwb-opt-metrics'));
    if (!panel) return null;
    const pr = panel.getBoundingClientRect();
    const looses = [...panel.querySelectorAll('.cwb-opt-loose')].map((l) => {
      const r = l.getBoundingClientRect();
      const cs = getComputedStyle(l);
      const goodsSec = l.closest('.cwb-sec');
      return {
        inGoods: !!goodsSec.querySelector('.cwb-opt-goods'),
        cycle: l.classList.contains('cycle'),
        bg: cs.backgroundColor,
        h: l.querySelector('.cwb-opt-loose-h').textContent.trim(),
        b: l.querySelector('.cwb-opt-loose-b').textContent.trim(),
        inPanel: r.left >= pr.left - 1 && r.right <= pr.right + 1,
      };
    });
    return {
      badge: panel.querySelector('.cwb-opt-badge')?.textContent.trim() ?? null,
      metrics: panel.querySelectorAll('.cwb-opt-metric').length,
      goodsVisible: !!panel.querySelector('.cwb-opt-goods'),
      looses,
      tip: panel.querySelector('.cwb-opt-goods-tip.solo')?.textContent.trim() ?? null,
      mines: panel.querySelectorAll('.cwb-opt-mine').length,
    };
  });
  const GREEN = 'rgb(242, 251, 245)', AMBER = 'rgb(255, 247, 232)';

  await page.goto('http://127.0.0.1:5174/#cs-workbench', { waitUntil: 'networkidle', timeout: 60000 });
  await wait(2000);
  await click('.cwb-entry-wrap', '商品·标记');
  await wait(800);

  // 会话1（PDD-6033/K001/shop）：折叠态不露任何阶段条
  let s = await state();
  ok(s && s.looses.length === 0 && s.metrics === 2 && !s.goodsVisible, '折叠态仅店铺分两卡、无阶段条');
  await fold();
  await wait(300);
  s = await state();
  ok(s.badge === '放宽售后中', '会话1店铺徽章放宽售后中');
  ok(s.looses.length === 2, '展开后店铺+商品两条阶段条（实际' + s.looses.length + '）');
  const shop1 = s.looses.find((l) => !l.inGoods), goods1 = s.looses.find((l) => l.inGoods);
  ok(shop1 && !shop1.cycle && shop1.bg === GREEN && shop1.h === '放宽售后阶段 · 达到指标后结束' && shop1.b === '目标 店铺体验分 ≥ 4.60 分 · 2026-05-06 起至今', '店铺开放式绿条口径不变');
  ok(goods1 && !goods1.cycle && goods1.bg === GREEN && goods1.h === '放宽售后阶段 · 达标后优化结束' && goods1.b === '目标 商品体验分 ≥ 4.60 分 · 2026-05-06 起至今', '商品·达标后优化结束绿条（目标分+起至今）');
  ok(s.looses.every((l) => l.inPanel), '阶段条不越面板边界');
  ok(!s.tip && s.mines === 0, 'shop 会话不露 exp 安抚指引（口径不变）');
  await page.screenshot({ path: OUT + '/cwb-opt-stage-s1.png' });
  await fold();
  await wait(250);
  s = await state();
  ok(s.looses.length === 0 && !s.goodsVisible, '收起后阶段条与商品分全隐藏');
  await fold();
  await wait(250);

  // 会话2（TB-2063/K002/shop）：店铺+商品均周期内优化琥珀条
  await sess('4069');
  await wait(400);
  s = await state();
  const shop2 = s.looses.find((l) => !l.inGoods), goods2 = s.looses.find((l) => l.inGoods);
  ok(shop2 && shop2.cycle && shop2.bg === AMBER && shop2.h === '放宽售后阶段 · 周期内优化' && shop2.b === '优化周期 2026-10-01 ~ 2026-11-30 · 共 61 天', '店铺·周期内优化琥珀条（起止+天数）');
  ok(goods2 && goods2.cycle && goods2.bg === AMBER && goods2.h === '商品优化阶段 · 周期内优化' && goods2.b === '优化周期 2026-10-12 ~ 2026-12-10 · 共 60 天', '商品·周期内优化琥珀条（起止+天数）');
  await page.screenshot({ path: OUT + '/cwb-opt-stage-s2.png' });

  // 会话3（DY-3039/K003/exp）：无店铺任务→无徽章无店铺条；商品周期条＋exp 指引共存
  await sess('4387');
  await wait(400);
  s = await state();
  ok(s.badge === null && s.looses.length === 1 && s.looses[0].inGoods, 'exp 会话无店铺徽章/店铺条，仅商品条');
  ok(s.looses[0].cycle && s.looses[0].h === '商品优化阶段 · 周期内优化' && s.looses[0].b === '优化周期 2026-10-01 ~ 2026-11-30 · 共 61 天', 'K003 商品周期内优化条');
  ok(!!s.tip && s.mines === 3, 'exp 安抚提示+雷点保留（K003 三雷点）');
  await page.screenshot({ path: OUT + '/cwb-opt-stage-s3.png' });

  // 会话10（PDD-6012/K004/exp）：无在途商品优化任务→不露商品条，指引仍在
  await sess('4127');
  await wait(400);
  s = await state();
  ok(s.looses.length === 0 && !!s.tip && s.mines === 1, '无优化任务商品不露阶段条、指引保留');

  // 会话6（SP-4033/K006/exp）：商品开放式绿条（目标 4.50）
  await sess('8464');
  await wait(400);
  s = await state();
  ok(s.looses.length === 1 && !s.looses[0].cycle && s.looses[0].h === '放宽售后阶段 · 达标后优化结束' && s.looses[0].b === '目标 商品体验分 ≥ 4.50 分 · 2026-09-15 起至今', 'K006 商品达标后优化结束绿条');

  // 会话4（KS-5036/K004/shop）：店铺开放式绿条（物流分口径不变）＋K004 无商品条
  await sess('4072');
  await wait(400);
  s = await state();
  const shop4 = s.looses.find((l) => !l.inGoods);
  ok(s.looses.length === 1 && shop4 && !shop4.cycle && shop4.b === '目标 物流分 ≥ 4.60 分 · 2026-09-01 起至今', 'KS 店铺物流分开放式绿条不变');

  // 回会话1 复核稳定（重复切换不重复堆条）
  await sess('5996');
  await wait(400);
  s = await state();
  ok(s.looses.length === 2, '回会话1 仍两条阶段条（无堆叠）');

  ok(errors.length === 0, '零控制台错误');
  console.log('----');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  if (errors.length) console.log(JSON.stringify(errors.slice(0, 6)));
  await browser.close();
  process.exit(fail ? 1 : 0);
})();