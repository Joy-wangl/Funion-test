/* 顶部应用入口删除验证：主图外露标签/令牌管理/计算说明 三入口从顶栏+收纳气泡移除（15→12），
   其它应用图标色不变；品控-线上页内计算说明二级态保持；12应用逐 tab 冒烟；旧深链回退默认 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };
const REMOVED = ['主图外露标签', '令牌管理', '计算说明'];

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const wait = (ms) => page.waitForTimeout(ms);
  const clickText = (sel, text) => page.evaluate(([s, t]) => {
    const el = [...document.querySelectorAll(s)].find((e) => (e.textContent || '').trim().includes(t));
    if (!el) throw new Error('click target missing: ' + s + ' / ' + t);
    el.click();
  }, [sel, text]);

  await page.goto('http://127.0.0.1:5174/', { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
  await wait(2000);

  // 顶栏直显区不含被删应用
  const barLabels = await page.evaluate(() => [...document.querySelectorAll('.top-tabs-item .top-tabs-chip-label')].map((e) => e.textContent.trim()));
  ok(barLabels.length === 5, '顶栏直显5个（实际' + barLabels.length + '）');
  ok(REMOVED.every((t) => !barLabels.includes(t)), '顶栏无被删三应用');

  // 收纳气泡：12 行、无被删三应用、图标色保持
  await page.evaluate(() => document.querySelector('.top-tabs-more').click());
  await wait(400);
  const pop = await page.evaluate(() => ({
    header: document.querySelector('.top-tabs-pop-header')?.textContent ?? '',
    rows: [...document.querySelectorAll('.top-tabs-pop-row')].map((r) => ({
      label: r.querySelector('.top-tabs-pop-label')?.textContent.trim(),
      color: getComputedStyle(r.querySelector('.top-tabs-pop-badge')).backgroundColor,
    })),
  }));
  ok(pop.header.includes('顶部应用（12）'), '气泡计数12（实际' + pop.header.slice(0, 12) + '）');
  ok(pop.rows.length === 12, '气泡12行');
  ok(REMOVED.every((t) => !pop.rows.some((r) => r.label === t)), '气泡无被删三应用');
  const colorOf = (l) => pop.rows.find((r) => r.label === l)?.color;
  ok(colorOf('品控-线上') === 'rgb(224, 72, 154)', '品控-线上图标色保持品红');
  ok(colorOf('运维管理后台') === 'rgb(18, 184, 200)', '运维管理后台图标色保持青');
  ok(colorOf('客服工作台') === 'rgb(0, 168, 112)', '客服工作台图标色保持绿');
  ok(colorOf('蜜蜂智投') === 'rgb(247, 134, 26)', '蜜蜂智投图标色保持橙');
  ok(colorOf('素材中心') === 'rgb(18, 184, 200)', '素材中心图标色保持青');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-topapps-after.png' });

  // 品控-线上：页内计算说明二级态保持（入口按钮→标题→返回）
  await clickText('.top-tabs-pop-row', '品控-线上');
  await wait(800);
  const cfgVisible = await page.evaluate(() => {
    const leaf = [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === '指标配置');
    return !!leaf && !!leaf.offsetParent;
  });
  if (!cfgVisible) { await clickText('.qc-nav-text', '配置中心'); await wait(400); }
  await clickText('.qc-nav-text', '指标配置');
  await wait(600);
  ok(await page.evaluate(() => document.querySelector('.qc-title')?.textContent.trim()) === '指标配置', '落地指标配置主态');
  await clickText('.sg-btn', '计算说明');
  await wait(600);
  ok(await page.evaluate(() => document.querySelector('.qc-title')?.textContent.trim()) === '计算说明', '页内计算说明二级态进入');
  ok(await page.locator('.qc-detail-back').count() === 1, '计算说明返回钮在');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-qc-calc-inpage.png' });
  await page.evaluate(() => document.querySelector('.qc-detail-back').click());
  await wait(400);
  ok(await page.evaluate(() => document.querySelector('.qc-title')?.textContent.trim()) === '指标配置', '返回钮回指标配置');
  // 稽查规则入口同排保持
  await clickText('.sg-btn', '稽查规则');
  await wait(400);
  ok(await page.evaluate(() => document.querySelector('.qc-title')?.textContent.trim()) === '稽查规则', '稽查规则二级态保持');
  await page.evaluate(() => document.querySelector('.qc-detail-back').click());
  await wait(300);

  // 12 应用逐 tab 冒烟：内容区渲染、无控制台错误
  const labels = pop.rows.map((r) => r.label);
  for (const l of labels) {
    const open = await page.locator('.top-tabs-more-pop').count();
    if (!open) { await page.evaluate(() => document.querySelector('.top-tabs-more').click()); await wait(300); }
    await clickText('.top-tabs-pop-row', l);
    await wait(600);
    const rendered = await page.evaluate(() => {
      const m = document.querySelector('.app-content');
      return !!m && (m.textContent.trim().length > 0 || m.children.length > 0);
    });
    ok(rendered, '应用「' + l + '」内容渲染');
  }

  // 旧深链回退：被删 key 不再落地，回默认智能运营中心（hash 直跳需新页加载）
  const page2 = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page2.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page2.on('pageerror', (e) => errors.push(String(e)));
  await page2.goto('http://127.0.0.1:5174/#audit-calc', { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
  await page2.waitForTimeout(1500);
  ok(await page2.evaluate(() => document.querySelector('.top-tabs-item.is-active .top-tabs-chip-label')?.textContent.trim()) === '智能运营中心', '旧深链#audit-calc回退默认应用');

  ok(errors.length === 0, '零控制台错误' + (errors.length ? '：' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });