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
  const vis = await page.locator('.subnav:has-text("素材发布")').isVisible().catch(() => false);
  if (!vis) { await page.click('.nav-parent:has-text("系列编码知识库")'); await page.waitForTimeout(500); }
  await page.click('.subnav:has-text("素材发布")');
  await page.waitForTimeout(600);
  await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
  await page.waitForTimeout(500);

  const gridState = () => page.evaluate(() => {
    const grid = document.querySelector('.mp-cdr .mp-pick-grid');
    const body = document.querySelector('.mp-cdr .mp-drawer-body');
    if (!grid) return { grid: false };
    const cards = Array.from(grid.querySelectorAll('.mp-pick-card'));
    const firstTop = cards[0]?.offsetTop;
    const meta = grid.querySelector('.mp-pick-meta');
    return {
      tracks: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      cardW: Math.round(cards[0]?.getBoundingClientRect().width ?? 0),
      tiles: cards.length,
      firstRowCount: cards.filter((c) => c.offsetTop === firstTop).length,
      uploadRow2: (grid.querySelector('.mp-pick-upload')?.offsetTop ?? 0) > firstTop,
      metaNowrap: meta ? getComputedStyle(meta).whiteSpace === 'nowrap' : null,
      metaTitle: meta?.getAttribute('title'),
      bodyNoHOverflow: body.scrollWidth <= body.clientWidth,
    };
  });

  // A) 单视频场景（用户截图口径）：XL-A100＋猜你喜欢 → 1 视频＋上传槽，网格仍 4 轨
  await page.click('.mp-cdr .mp-serinput');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-serpanel .mp-seropt:has-text("XL-A100")');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-dh-title');
  await page.waitForTimeout(200);
  const single = await gridState();
  console.log('GRID_SINGLE', JSON.stringify(single));
  await page.evaluate(() => { const b = document.querySelector('.mp-cdr .mp-drawer-body'); if (b) b.scrollTop = b.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'materialpub-grid4-single.png') });

  // B) 多系列并集 4 视频：首排满 4 卡，上传槽落第二排
  await page.click('.mp-cdr .mp-serinput');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-serpanel .mp-seropt:has-text("XL-B200")');
  await page.waitForTimeout(150);
  await page.click('.mp-cdr .mp-serpanel .mp-seropt:has-text("XL-C300")');
  await page.waitForTimeout(150);
  await page.click('.mp-cdr .mp-dh-title');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .sg-field:has(> label:has-text("素材类型")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("搜推素材")');
  await page.waitForTimeout(300);
  const full = await gridState();
  console.log('GRID_FULL', JSON.stringify(full));
  await page.screenshot({ path: path.join(OUT, 'materialpub-grid4-full.png') });

  // C) 交互回归：点卡勾选、上传槽开上传弹窗（取消丢弃）、勾选2个走发布闭环
  await page.click('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)');
  await page.waitForTimeout(200);
  const selOn = await page.evaluate(() => document.querySelectorAll('.mp-cdr .mp-pick-card.on').length);
  await page.click('.mp-cdr .mp-pick-upload');
  await page.waitForTimeout(400);
  const upOpen = await page.evaluate(() => !!document.querySelector('.mp-uphost'));
  await page.click('.mp-uphost .sg-btn:not(.primary)');
  await page.waitForTimeout(300);
  const upClosed = await page.evaluate(() => !document.querySelector('.mp-uphost'));
  await page.click('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload):not(.on)');
  await page.waitForTimeout(200);
  const inputs = page.locator('.mp-cdr .mp-cfg-row .mp-cfg-field input');
  const n = await inputs.count();
  for (let i = 0; i < n; i++) await inputs.nth(i).fill(`6600771${i}`);
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForTimeout(300);
  await page.click('.mv-srcmodal .mv-shopall');
  await page.click('.mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(600);
  const published = await page.evaluate(() => ({
    createGone: !document.querySelector('.mp-cdr'),
    firstRowGoods: Array.from(document.querySelectorAll('.mp-page .mp-table tbody tr:first-child .mp-goodsid')).map((d) => d.textContent?.trim()),
  }));
  console.log('INTERACT', JSON.stringify({ selOn, upOpen, upClosed, cfgInputs: n, published }));

  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})();