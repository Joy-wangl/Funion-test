const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const path = require('path');
const OUT = 'd:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'commit', timeout: 15000 });
  await page.waitForTimeout(2500);
  const navParent = await page.$('.nav-parent:has-text("系列编码知识库")');
  if (navParent) await navParent.click();
  await page.waitForTimeout(400);
  const subnav = await page.$('.subnav:has-text("素材发布")');
  if (subnav) await subnav.click();
  await page.waitForTimeout(900);

  const state = () => page.evaluate(() => {
    const root = document.querySelector('.mp-page');
    const tabs = Array.from(root.querySelectorAll('.mp-plattabs .mp-platview'));
    const on = tabs.find((t) => t.classList.contains('on'));
    const onStyle = on ? getComputedStyle(on) : null;
    const onAfter = on ? getComputedStyle(on, '::after') : null;
    const off = tabs.find((t) => !t.classList.contains('on'));
    const grid = root.querySelector('.sg-grid.mp-grid');
    const fields = Array.from(root.querySelectorAll('.sg-grid.mp-grid .sg-field label')).map((l) => l.textContent);
    const rows = Array.from(root.querySelectorAll('.mp-table tbody tr')).map((tr) => tr.children[2]?.textContent?.trim());
    const info = root.querySelector('.ib-pageinfo')?.textContent?.trim() ?? '';
    return {
      tabTexts: tabs.map((t) => t.textContent),
      onText: on?.textContent ?? null,
      onColor: onStyle?.color, onWeight: onStyle?.fontWeight, onSize: onStyle?.fontSize,
      afterH: onAfter?.height, afterBg: onAfter?.backgroundImage,
      offColor: off ? getComputedStyle(off).color : null,
      gridCols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0,
      fieldLabels: fields,
      rowPlats: rows,
      total: info,
      kw: root.querySelector('.sg-grid.mp-grid .sg-input')?.value ?? '',
    };
  });

  const s0 = await state();
  console.log('INIT', JSON.stringify(s0));
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'materialpub-plattabs-all.png') });

  // 逐平台点击：即时过滤，行数与平台列一致
  const counts = {};
  for (const p of ['淘宝', '天猫', '视频号']) {
    await page.click(`.mp-page .mp-plattabs .mp-platview:has-text("${p}")`);
    await page.waitForTimeout(300);
    const s = await state();
    const m = s.total.match(/共 (\d+) 条/);
    counts[p] = m ? Number(m[1]) : -1;
    console.log(`TAB ${p}`, JSON.stringify({ on: s.onText, total: s.total, rowPlats: s.rowPlats, allMatch: s.rowPlats.every((x) => x === p) }));
    if (p === '淘宝') {
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT, 'materialpub-plattabs-taobao.png') });
    }
  }

  // 回到全部：总数＝各平台之和（无其它筛选时闭环）
  await page.click('.mp-page .mp-plattabs .mp-platview:has-text("全部")');
  await page.waitForTimeout(300);
  const sAll = await state();
  const mAll = sAll.total.match(/共 (\d+) 条/);
  const totalAll = mAll ? Number(mAll[1]) : -1;
  const sum = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log('ALL_RESTORE', JSON.stringify({ on: sAll.onText, totalAll, sum, closed: totalAll === sum }));

  // 与其它条件联动：输入关键词→查询→再切平台页签（页签即时生效并携带已查询条件）
  await page.fill('.mp-page .sg-grid.mp-grid .sg-input', 'XL');
  await page.click('.mp-page .sg-actions .sg-btn.primary');
  await page.waitForTimeout(300);
  const sKw = await state();
  await page.click('.mp-page .mp-plattabs .mp-platview:has-text("天猫")');
  await page.waitForTimeout(300);
  const sKwPlat = await state();
  console.log('KW_PLUS_TAB', JSON.stringify({ kw: sKw.kw, kwTotal: sKw.total, tabTotal: sKwPlat.total, on: sKwPlat.onText, rowPlats: sKwPlat.rowPlats }));

  // 重置：页签回全部、关键词清空、总数恢复
  await page.click('.mp-page .sg-actions .sg-btn:not(.primary)');
  await page.waitForTimeout(300);
  const sReset = await state();
  const mReset = sReset.total.match(/共 (\d+) 条/);
  console.log('RESET', JSON.stringify({ on: sReset.onText, kw: sReset.kw, total: sReset.total, restored: mReset && Number(mReset[1]) === totalAll }));

  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'materialpub-plattabs-final.png') });
  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})();