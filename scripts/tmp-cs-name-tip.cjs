/* 名称溢出气泡验证：商品卡/SKU卡名称截断时自定义气泡（替代原生title），未截断不弹；翻转/夹取/滚动隐藏 */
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
  const hover = (sel, idx) => page.evaluate(([s, i]) => {
    const el = document.querySelectorAll(s)[i];
    if (!el) throw new Error('hover target missing ' + s);
    el.dispatchEvent(new MouseEvent('mouseenter'));
  }, [sel, idx ?? 0]);
  const leave = (sel, idx) => page.evaluate(([s, i]) => {
    document.querySelectorAll(s)[i]?.dispatchEvent(new MouseEvent('mouseleave'));
  }, [sel, idx ?? 0]);

  await page.goto('http://127.0.0.1:5174/#cs-workbench', { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
  await wait(2000);
  await page.evaluate(() => [...document.querySelectorAll('.cwb-entry-wrap')].find((e) => e.textContent.includes('商品·标记')).click());
  await wait(800);

  ok(await page.evaluate(() => [...document.querySelectorAll('.cwb-prod-card, .cwb-sku-card')].every((c) => !c.hasAttribute('title'))), '原生title已移除');

  const truncIdx = await page.evaluate(() => [...document.querySelectorAll('.cwb-prod-card-name')].findIndex((e) => e.scrollWidth > e.clientWidth));
  ok(truncIdx >= 0, '存在截断的商品名称');
  const fullName = await page.evaluate((i) => document.querySelectorAll('.cwb-prod-card-name')[i].textContent.trim(), truncIdx);
  await hover('.cwb-prod-card-name', truncIdx);
  await wait(300);
  const tipInfo = await page.evaluate(() => {
    const t = document.querySelector('.cwb-tip');
    if (!t) return null;
    const r = t.getBoundingClientRect();
    return { text: t.textContent.trim(), rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right }, below: t.classList.contains('below'), arrow: getComputedStyle(t, '::after').borderTopColor, bg: getComputedStyle(t).backgroundColor };
  });
  ok(!!tipInfo, '截断名称悬浮出气泡');
  ok(tipInfo && tipInfo.text === fullName, '气泡文案=完整名称');
  const nameRect = await page.evaluate((i) => { const r = document.querySelectorAll('.cwb-prod-card-name')[i].getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }, truncIdx);
  ok(tipInfo && !tipInfo.below && Math.abs(tipInfo.rect.bottom - (nameRect.top - 8)) < 2, '默认气泡在名称上方8px');
  ok(tipInfo && tipInfo.rect.left >= 8 && tipInfo.rect.right <= 1432, '气泡视口内夹取');
  ok(tipInfo && tipInfo.arrow === 'rgb(43, 52, 70)' && tipInfo.bg === 'rgb(43, 52, 70)', '深墨泡+同色箭头');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-name-tip-prod.png' });
  await leave('.cwb-prod-card-name', truncIdx);
  await wait(300);
  ok(await page.locator('.cwb-tip').count() === 0, '移出发泡消失');

  // 未截断的SKU名称（32码）不弹
  ok(await page.evaluate(() => document.querySelectorAll('.cwb-sku-card-name')[0].scrollWidth <= document.querySelectorAll('.cwb-sku-card-name')[0].clientWidth), '默认宽度32码未截断');
  await hover('.cwb-sku-card-name', 0);
  await wait(200);
  ok(await page.locator('.cwb-tip').count() === 0, '未截断名称不弹气泡');
  await leave('.cwb-sku-card-name', 0);

  // 顶部空间不足 → 翻转到下方
  await page.evaluate(() => { document.querySelector('.cwb-panel').style.top = '-240px'; });
  await wait(300);
  const nearTop = await page.evaluate((i) => document.querySelectorAll('.cwb-prod-card-name')[i].getBoundingClientRect().top, truncIdx);
  ok(nearTop < 56, '构造顶部不足场景');
  await hover('.cwb-prod-card-name', truncIdx);
  await wait(300);
  const flip = await page.evaluate(() => {
    const t = document.querySelector('.cwb-tip');
    if (!t) return null;
    return { below: t.classList.contains('below'), top: t.getBoundingClientRect().top, arrow: getComputedStyle(t, '::after').borderBottomColor };
  });
  const flipNameBottom = await page.evaluate((i) => document.querySelectorAll('.cwb-prod-card-name')[i].getBoundingClientRect().bottom, truncIdx);
  ok(flip && flip.below && flip.arrow === 'rgb(43, 52, 70)', '顶部不足气泡翻转到下方');
  ok(flip && Math.abs(flip.top - (flipNameBottom + 8)) < 2, '下方气泡距名称8px');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-name-tip-flip.png' });
  await leave('.cwb-prod-card-name', truncIdx);
  await wait(200);
  await page.evaluate(() => { document.querySelector('.cwb-panel').style.top = '84px'; });
  await wait(300);

  // 滚动隐藏
  await hover('.cwb-prod-card-name', truncIdx);
  await wait(250);
  ok(await page.locator('.cwb-tip').count() === 1, '复位后气泡恢复');
  await page.evaluate(() => { document.querySelector('.cwb-panel .cwb-body').scrollTop += 60; });
  await wait(250);
  ok(await page.locator('.cwb-tip').count() === 0, '面板滚动隐藏气泡');
  await page.evaluate(() => { document.querySelector('.cwb-panel .cwb-body').scrollTop = 0; });

  // 长SKU名称（会话4·两支礼盒装）＋收窄面板 → 截断出气泡（红框位置同机制）
  await page.evaluate(() => document.querySelectorAll('.csw-sess-card')[3].click());
  await wait(500);
  await page.evaluate(() => { document.querySelector('.cwb-panel').style.width = '300px'; });
  await wait(400);
  const skuIdx = await page.evaluate(() => [...document.querySelectorAll('.cwb-sku-card-name')].findIndex((e) => e.scrollWidth > e.clientWidth));
  ok(skuIdx >= 0, '收窄后长SKU名称截断');
  const skuName = await page.evaluate((i) => document.querySelectorAll('.cwb-sku-card-name')[i].textContent.trim(), skuIdx);
  await hover('.cwb-sku-card-name', skuIdx);
  await wait(300);
  ok(await page.evaluate(() => document.querySelector('.cwb-tip')?.textContent.trim()) === skuName, 'SKU名称截断出气泡（红框位置）');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-name-tip-sku.png' });
  await leave('.cwb-sku-card-name', skuIdx);
  await wait(200);
  ok(await page.locator('.cwb-tip').count() === 0, 'SKU气泡移出消失');

  ok(errors.length === 0, '零控制台错误' + (errors.length ? '：' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });