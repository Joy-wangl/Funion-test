/* K001 种子扩为6个SKU后的跨模块 sanity：知识库V2 ID详情SKU导轨 / 客服工作台图片对比SKU条 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const wait = (ms) => page.waitForTimeout(ms);

  // 知识库V2：ID 详情 SKU 导轨 6 卡、可纵向滚动、点选联动
  await page.goto('http://127.0.0.1:5174/#knowledge', { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
  await wait(2000);
  await page.evaluate(() => {
    const srow = [...document.querySelectorAll('.kb-table tbody tr')].find((r) => r.textContent.includes('儿童轻便运动鞋系列'));
    if (!srow) throw new Error('K001 series row missing');
    [...srow.querySelectorAll('.kb-link')].find((a) => a.textContent.includes('关联ID')).click();
  });
  await wait(600);
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('.kb-table tbody tr')].find((r) => r.textContent.includes('7261558803412'));
    if (!row) throw new Error('K001 item row missing');
    row.querySelector('.kb-link').click();
  });
  await wait(600);
  const rail = await page.evaluate(() => {
    const r = document.querySelector('.kb-d-skurail');
    if (!r) return null;
    const cards = [...r.querySelectorAll('.kb-sku-card')];
    const rr = r.getBoundingClientRect();
    return {
      n: cards.length,
      names: cards.map((c) => c.textContent.replace(/\s+/g, ' ').trim().slice(0, 12)),
      reachable: cards[cards.length - 1].getBoundingClientRect().bottom <= rr.bottom + 1 || r.scrollHeight > r.clientHeight,
      hOverflow: r.scrollWidth - r.clientWidth,
    };
  });
  ok(!!rail && rail.n === 6, '知识库V2 SKU导轨6卡（实际' + (rail ? rail.n : 0) + '）');
  ok(!!rail && rail.reachable && rail.hOverflow <= 1, '导轨6卡全可达无横向溢出');
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.kb-d-skurail .kb-sku-card')];
    cards[cards.length - 1].click();
  });
  await wait(400);
  ok(await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.kb-d-skurail .kb-sku-card')];
    return cards[cards.length - 1].classList.contains('active');
  }), '导轨末卡（37码）点选生效');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-sku-seed-kb.png' });

  // 客服工作台·图片对比：SKU 条 6 枚换行不溢出，点选联动主图标题（hash 直跳需新页加载）
  const page2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page2.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page2.on('pageerror', (e) => errors.push(String(e)));
  await page2.goto('http://127.0.0.1:5174/#cs-workbench', { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
  await page2.waitForTimeout(2000);
  await page2.evaluate(() => [...document.querySelectorAll('.cwb-entry-wrap')].find((e) => e.textContent.includes('图片对比')).click());
  await page2.waitForTimeout(800);
  const strip = await page2.evaluate(() => {
    const bar = document.querySelector('.cwb-imgcmp-skus');
    if (!bar) return null;
    const bs = [...bar.querySelectorAll('.cwb-imgcmp-sku')];
    const panel = bar.closest('.cwb-panel');
    return { n: bs.length, hOverflow: panel.scrollWidth - panel.clientWidth, names: bs.map((b) => b.textContent.trim()) };
  });
  ok(!!strip && strip.n === 6, '图片对比SKU条6枚（实际' + (strip ? strip.n : 0) + '）');
  ok(!!strip && strip.hOverflow <= 1, '图片对比面板无横向溢出');
  await page2.evaluate(() => {
    const bs = [...document.querySelectorAll('.cwb-imgcmp-sku')];
    bs[bs.length - 1].click();
  });
  await page2.waitForTimeout(400);
  ok(await page2.evaluate(() => [...document.querySelectorAll('.cwb-imgcmp-l .cwb-sec-t')].some((e) => e.textContent.includes('37码'))), '点末枚SKU主图标题联动37码');
  await page2.screenshot({ path: 'D:/PM.funion/screenshots/cs-sku-seed-imgcmp.png' });

  ok(errors.length === 0, '零控制台错误' + (errors.length ? '：' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });