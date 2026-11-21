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
  await page.waitForSelector('.nav-parent', { timeout: 30000 });
  await page.waitForTimeout(800);
  const ensureGroup = async () => {
    const vis = await page.locator('.subnav:has-text("素材发布")').isVisible().catch(() => false);
    if (!vis) {
      await page.click('.nav-parent:has-text("系列编码知识库")');
      await page.waitForTimeout(500);
    }
  };
  await ensureGroup();

  /* ---------- A) 素材库「发布到」预选流：发布录入仅商品ID，无素材标题 ---------- */
  await page.click('.subnav:has-text("系列编码素材库")');
  await page.waitForTimeout(600);
  await page.click('tr:has-text("XL-A100") a:has-text("查看详情")');
  await page.waitForTimeout(500);
  await page.click('.cb-gseg-btn:has-text("视频素材")');
  await page.waitForTimeout(300);
  await page.click('.cb-ttab:has-text("剪辑素材")');
  await page.waitForTimeout(300);
  const firstCard = page.locator('.cb-grid.is-edit .cb-card:not(.cb-upload)').first();
  await firstCard.hover();
  await firstCard.locator('.cb-more').click();
  await page.waitForTimeout(300);
  await page.click('.cb-morepop .add-pop-item:has-text("发布到")');
  await page.waitForTimeout(500);

  const preset = await page.evaluate(() => {
    const cdr = document.querySelector('.mp-cdr');
    const rows = Array.from(document.querySelectorAll('.mp-cdr .mp-cfg-row'));
    const typeField = Array.from(document.querySelectorAll('.mp-cdr .sg-field')).find((f) => f.querySelector(':scope > label')?.textContent?.includes('素材类型'));
    return {
      drawerOpen: !!cdr,
      seriesChips: Array.from(document.querySelectorAll('.mp-cdr .mp-serchip')).map((c) => c.textContent?.replace('×', '').trim()),
      typeText: typeField?.querySelector('.bselect-text')?.textContent?.trim(),
      preselected: document.querySelectorAll('.mp-cdr .mp-pick-card.on:not(.mp-pick-upload)').length,
      cfgRows: rows.length,
      inputsPerRow: rows.map((r) => r.querySelectorAll('input').length),
      rowLabels: rows.map((r) => Array.from(r.querySelectorAll('.mp-cfg-field > span')).map((s) => s.textContent)),
      titleGoneInDrawer: !cdr?.textContent?.includes('素材标题'),
    };
  });
  console.log('PRESET_ROW', JSON.stringify(preset));
  await page.evaluate(() => { const b = document.querySelector('.mp-cdr .mp-drawer-body'); if (b) b.scrollTop = b.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'materialpub-title-removed-preset.png') });

  // 填商品ID → 选店 → 发布闭环（标题自动带入，无需手填）
  await page.fill('.mp-cdr .mp-cfg-row .mp-cfg-field input', '66009911');
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForTimeout(300);
  await page.click('.mv-srcmodal .mv-shoplist .mv-shopitem:not(.mv-shopall)');
  await page.click('.mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(600);
  const pubA = await page.evaluate(() => ({
    createGone: !document.querySelector('.mp-cdr'),
    toast: document.body.textContent?.includes('已创建，可在任务中心查看执行进度') || false,
  }));
  console.log('PUBLISH_A', JSON.stringify(pubA));

  // 关掉底层素材库详情抽屉，再回素材发布页看新任务详情：素材标题回显=原素材名称
  await page.click('.cb-drawer-close');
  await page.waitForTimeout(300);
  await page.click('.subnav:has-text("素材发布")');
  await page.waitForTimeout(600);
  await page.click('.mp-page .mp-table tbody tr:first-child .mp-ops a:has-text("详情")');
  await page.waitForTimeout(500);
  const detailA = await page.evaluate(() => {
    const smalls = Array.from(document.querySelectorAll('.mp-drawer .mp-dg-name small')).map((s) => s.textContent?.trim());
    return {
      head: document.querySelector('.mp-drawer .mp-dh-title span')?.textContent?.trim(),
      type: document.querySelector('.mp-drawer .mp-drawer-summary')?.textContent?.includes('搜推素材'),
      inputLines: smalls.filter((t) => t?.includes('商品ID')),
    };
  });
  console.log('DETAIL_A', JSON.stringify(detailA));
  await page.screenshot({ path: path.join(OUT, 'materialpub-title-removed-detail.png') });
  await page.click('.mp-drawer .mp-drawer-close');
  await page.waitForTimeout(300);

  /* ---------- B) 空白起单流：系列tag-input＋内联勾选后，录入行同样仅商品ID ---------- */
  await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
  await page.waitForTimeout(500);
  await page.click('.mp-cdr .mp-serinput');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-serpanel .mp-seropt:has-text("XL-A100")');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-dh-title');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .sg-field:has(> label:has-text("素材类型")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("搜推素材")');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)');
  await page.waitForTimeout(300);
  const blankRow = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.mp-cdr .mp-cfg-row'));
    return {
      seriesChips: Array.from(document.querySelectorAll('.mp-cdr .mp-serchip')).map((c) => c.textContent?.replace('×', '').trim()),
      cfgRows: rows.length,
      inputsPerRow: rows.map((r) => r.querySelectorAll('input').length),
      titleGoneInDrawer: !document.querySelector('.mp-cdr')?.textContent?.includes('素材标题'),
    };
  });
  console.log('BLANK_ROW', JSON.stringify(blankRow));

  // 多选两个素材 → 每行各一个商品ID输入
  await page.click('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload):not(.on)');
  await page.waitForTimeout(300);
  const multiRow = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.mp-cdr .mp-cfg-row'));
    return { cfgRows: rows.length, inputsPerRow: rows.map((r) => r.querySelectorAll('input').length) };
  });
  console.log('MULTI_ROW', JSON.stringify(multiRow));
  await page.evaluate(() => { const b = document.querySelector('.mp-cdr .mp-drawer-body'); if (b) b.scrollTop = b.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'materialpub-title-removed-blank.png') });

  // 逐行填商品ID → 选店 → 发布
  const inputs = page.locator('.mp-cdr .mp-cfg-row .mp-cfg-field input');
  const n = await inputs.count();
  for (let i = 0; i < n; i++) await inputs.nth(i).fill(`6600992${i}`);
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForTimeout(300);
  await page.click('.mv-srcmodal .mv-shopall');
  await page.click('.mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(600);
  const pubB = await page.evaluate(() => ({
    createGone: !document.querySelector('.mp-cdr'),
    firstRowGoods: Array.from(document.querySelectorAll('.mp-page .mp-table tbody tr:first-child .mp-goodsid')).map((d) => d.textContent?.trim()),
    firstRowShops: document.querySelectorAll('.mp-page .mp-table tbody tr:first-child .mp-shoprow').length,
  }));
  console.log('PUBLISH_B', JSON.stringify(pubB));

  /* ---------- C) 回归：视频号无录入区；猜你喜欢行同样仅商品ID ---------- */
  await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
  await page.waitForTimeout(400);
  await page.click('.mp-cdr .mp-serinput');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-serpanel .mp-seropt:has-text("XL-A100")');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-dh-title');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)');
  await page.waitForTimeout(200);
  const caini = await page.evaluate(() => {
    const typeField = Array.from(document.querySelectorAll('.mp-cdr .sg-field')).find((f) => f.querySelector(':scope > label')?.textContent?.includes('素材类型'));
    return {
      type: typeField?.querySelector('.bselect-text')?.textContent?.trim(),
      inputsPerRow: Array.from(document.querySelectorAll('.mp-cdr .mp-cfg-row')).map((r) => r.querySelectorAll('input').length),
    };
  });
  await page.click('.mp-cdr .sg-field:has(> label:has-text("发布平台")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("视频号")');
  await page.waitForTimeout(300);
  const wx = await page.evaluate(() => ({
    typeFieldGone: !Array.from(document.querySelectorAll('.mp-cdr .sg-field > label')).some((l) => l.textContent?.includes('素材类型')),
    cfgGone: document.querySelectorAll('.mp-cdr .mp-cfg-row').length === 0,
  }));
  console.log('REGRESSION', JSON.stringify({ caini, wx }));
  await page.click('.mp-cdr .mp-drawer-close');
  await page.waitForTimeout(300);

  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})();