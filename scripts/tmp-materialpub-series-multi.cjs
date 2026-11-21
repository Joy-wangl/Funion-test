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
  await page.click('.subnav:has-text("素材发布")');
  await page.waitForTimeout(600);
  await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
  await page.waitForTimeout(500);

  // 1) 输入框存在、候选常驻、初始无选中
  const init = await page.evaluate(() => ({
    hasInput: !!document.querySelector('.mp-cdr .sg-inputwrap input'),
    items: document.querySelectorAll('.mp-cdr .mp-seriesitem').length,
    on: document.querySelectorAll('.mp-cdr .mp-seriesitem.on').length,
  }));
  console.log('INIT', JSON.stringify(init));

  // 2) 输入筛选：B200 命中 1 条；zzz 无匹配；清除恢复 6 条
  await page.fill('.mp-cdr .sg-inputwrap input', 'B200');
  await page.waitForTimeout(200);
  const filtered = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-cdr .mp-seriesitem .mp-seriescode')).map((s) => s.textContent));
  await page.screenshot({ path: path.join(OUT, 'materialpub-series-filter.png') });
  await page.fill('.mp-cdr .sg-inputwrap input', 'zzz');
  await page.waitForTimeout(200);
  const empty = await page.evaluate(() => ({
    items: document.querySelectorAll('.mp-cdr .mp-seriesitem').length,
    emptyText: document.querySelector('.mp-cdr .mp-series-empty')?.textContent,
  }));
  await page.click('.mp-cdr .sg-inputwrap .sg-clear');
  await page.waitForTimeout(200);
  const restored = await page.evaluate(() => document.querySelectorAll('.mp-cdr .mp-seriesitem').length);
  console.log('FILTER', JSON.stringify({ filtered, empty, restored }));

  // 3) 多选：A100＋B200 同时选中，标签计数 已选 2；类型切搜推素材
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-A100")');
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-B200")');
  await page.waitForTimeout(200);
  const multi = await page.evaluate(() => ({
    on: Array.from(document.querySelectorAll('.mp-cdr .mp-seriesitem.on .mp-seriescode')).map((s) => s.textContent),
    count: document.querySelector('.mp-cdr .mp-series-n')?.textContent,
  }));
  await page.click('.mp-cdr .sg-field:has(> label:has-text("素材类型")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("搜推素材")');
  await page.waitForTimeout(300);
  const poolN = await page.evaluate(() => document.querySelector('.mp-cdr .mp-pickbox-n')?.textContent);
  console.log('MULTI', JSON.stringify({ multi, poolN }));
  await page.screenshot({ path: path.join(OUT, 'materialpub-series-multi.png') });

  // 4) 选择弹窗＝两系列并集（3 个），跨系列各勾 1 个
  await page.click('.mp-cdr .mp-pickbox');
  await page.waitForTimeout(400);
  const pick = await page.evaluate(() => ({
    cards: Array.from(document.querySelectorAll('.mp-pickhost .mp-pick-card:not(.mp-pick-upload) .mp-pick-name')).map((n) => n.textContent),
    count: document.querySelector('.mp-pickhost .mp-pick-count')?.textContent,
  }));
  await page.click('.mp-pickhost .mp-pick-card:has-text("8801")');
  await page.click('.mp-pickhost .mp-pick-card:has-text("7201")');
  await page.waitForTimeout(200);
  await page.click('.mp-pickhost .modal-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  const cfg = await page.evaluate(() => ({
    rows: document.querySelectorAll('.mp-cdr .mp-cfg-row').length,
    pickT: document.querySelector('.mp-cdr .mp-pickbox-t')?.textContent,
  }));
  console.log('PICK_UNION', JSON.stringify({ pick, cfg }));

  // 5) 补商品ID＋店铺＋发布 → 列表首行多系列编码＋N  chip
  const goodsInputs = page.locator('.mp-cdr .mp-cfg-row .mp-cfg-field input');
  await goodsInputs.nth(0).fill('66001111');
  await goodsInputs.nth(2).fill('66002222');
  await page.click('.mp-cdr .msel-trigger');
  await page.waitForTimeout(300);
  await page.click('.msel-menu .msel-opt');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-drawer-head');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(600);
  const list = await page.evaluate(() => {
    const tr = document.querySelector('.mp-page .mp-table tbody tr');
    return {
      seriesCell: tr?.children[0]?.textContent?.trim(),
      chipTitle: tr?.children[0]?.querySelector('.mp-shopchip.more')?.getAttribute('title'),
      total: document.querySelector('.mp-page .ib-pageinfo')?.textContent?.trim(),
    };
  });
  console.log('CREATED', JSON.stringify(list));
  await page.screenshot({ path: path.join(OUT, 'materialpub-series-created.png') });

  // 6) 详情摘要多系列回显
  await page.click('.mp-page .mp-table tbody tr:first-child a:has-text("详情")');
  await page.waitForTimeout(400);
  const detailSum = await page.evaluate(() => document.querySelector('.mp-drawer-summary')?.textContent?.replace(/\s+/g, ' '));
  console.log('DETAIL', JSON.stringify(detailSum));
  await page.screenshot({ path: path.join(OUT, 'materialpub-series-detail.png') });
  await page.click('.mp-drawer-close');
  await page.waitForTimeout(300);

  // 7) 取消系列同步移除其下勾选：选 A100+B200 勾两个 → 取消 B200 → 已选 1
  await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
  await page.waitForTimeout(400);
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-A100")');
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-B200")');
  await page.click('.mp-cdr .sg-field:has(> label:has-text("素材类型")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("搜推素材")');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-pickbox');
  await page.waitForTimeout(400);
  await page.click('.mp-pickhost .mp-pick-card:has-text("8801")');
  await page.click('.mp-pickhost .mp-pick-card:has-text("7201")');
  await page.click('.mp-pickhost .modal-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-B200")');
  await page.waitForTimeout(300);
  const pruned = await page.evaluate(() => ({
    on: Array.from(document.querySelectorAll('.mp-cdr .mp-seriesitem.on .mp-seriescode')).map((s) => s.textContent),
    pickT: document.querySelector('.mp-cdr .mp-pickbox-t')?.textContent,
    rows: document.querySelectorAll('.mp-cdr .mp-cfg-row').length,
  }));
  console.log('PRUNE', JSON.stringify(pruned));

  // 8) 多选时上传归属系列可选（默认首个）；单系列时该行隐藏
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-B200")');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-pickbox');
  await page.waitForTimeout(400);
  await page.click('.mp-pickhost .mp-pick-upload');
  await page.waitForTimeout(400);
  const upMulti = await page.evaluate(() => ({
    label: Array.from(document.querySelectorAll('.mp-uphost .mp-up-label')).map((l) => l.textContent),
    val: document.querySelector('.mp-uphost .mp-up-field .bselect-text')?.textContent?.trim(),
  }));
  await page.click('.mp-uphost .mp-up-field .bselect-trigger');
  await page.waitForTimeout(300);
  const upOpts = await page.evaluate(() => Array.from(document.querySelectorAll('.bselect-menu .bselect-opt .bselect-label')).map((l) => l.textContent));
  await page.click('.bselect-menu .bselect-opt:has-text("XL-B200")');
  await page.waitForTimeout(200);
  await page.click('.mp-uphost .modal-foot .sg-btn:not(.primary)');
  await page.waitForTimeout(300);
  await page.click('.mp-pickhost .modal-foot .sg-btn.primary');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-B200")');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-pickbox');
  await page.waitForTimeout(400);
  await page.click('.mp-pickhost .mp-pick-upload');
  await page.waitForTimeout(400);
  const upSingle = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-uphost .mp-up-label')).map((l) => l.textContent));
  console.log('UPLOAD_SERIES', JSON.stringify({ upMulti, upOpts, upSingle }));
  await page.click('.mp-uphost .modal-foot .sg-btn:not(.primary)');
  await page.waitForTimeout(200);
  await page.click('.mp-pickhost .modal-foot .sg-btn.primary');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-drawer-close');
  await page.waitForTimeout(300);

  // 9) 素材库「发布到」回归：单系列预选＋计数 已选 1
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
  const preset = await page.evaluate(() => ({
    on: Array.from(document.querySelectorAll('.mp-cdr .mp-seriesitem.on .mp-seriescode')).map((s) => s.textContent),
    count: document.querySelector('.mp-cdr .mp-series-n')?.textContent,
    kw: document.querySelector('.mp-cdr .sg-inputwrap input')?.value,
  }));
  console.log('PUBTO', JSON.stringify(preset));

  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})();