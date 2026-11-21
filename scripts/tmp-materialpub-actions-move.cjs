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
  await page.waitForTimeout(800);

  // 1) 操作行顺序与位置：重置 → 查询 → 创建素材发布任务（最右）
  const actions = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('.mp-page .sg-actions button'));
    return btns.map((b) => ({ text: b.textContent?.trim(), x: Math.round(b.getBoundingClientRect().x), primary: b.classList.contains('primary') }));
  });
  console.log('ACTIONS', JSON.stringify(actions));

  // 2) 卡头标题已删、任务批次列已无、表头现状
  const structure = await page.evaluate(() => ({
    headGone: !document.querySelector('.mp-page .mp-card-head'),
    titleGone: !document.querySelector('.mp-page')?.textContent.includes('素材上传历史'),
    batchGone: !Array.from(document.querySelectorAll('.mp-page .mp-table thead th')).some((th) => th.textContent.includes('任务批次')),
    thead: Array.from(document.querySelectorAll('.mp-page .mp-table thead th')).map((th) => th.textContent?.trim()),
    createCount: document.querySelectorAll('.mp-page button').length && Array.from(document.querySelectorAll('.mp-page button')).filter((b) => b.textContent.includes('创建素材发布任务')).length,
  }));
  console.log('STRUCTURE', JSON.stringify(structure));
  await page.screenshot({ path: path.join(OUT, 'materialpub-actions-final.png') });

  // 3) 平台页签回归：切淘宝后查询生效
  await page.click('.mp-page .mp-platview:has-text("淘宝")');
  await page.waitForTimeout(400);
  const platState = await page.evaluate(() => ({
    on: document.querySelector('.mp-page .mp-platview.on')?.textContent?.trim(),
    rows: Array.from(document.querySelectorAll('.mp-page .mp-table tbody tr')).length,
  }));
  console.log('PLAT_TAB', JSON.stringify(platState));
  await page.click('.mp-page .mp-platview:has-text("全部")');
  await page.waitForTimeout(300);

  // 4) 新位置创建按钮：空白起单
  await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
  await page.waitForTimeout(500);
  const blank = await page.evaluate(() => ({
    drawerOpen: !!document.querySelector('.mp-cdr'),
    onCount: document.querySelectorAll('.mp-cdr .mp-seriesitem.on').length,
    seriesCount: document.querySelectorAll('.mp-cdr .mp-seriesitem').length,
    pickPh: document.querySelector('.mp-cdr .mp-pickbox')?.classList.contains('ph'),
  }));
  console.log('BLANK_CREATE', JSON.stringify(blank));
  await page.screenshot({ path: path.join(OUT, 'materialpub-actions-create.png') });
  await page.click('.mp-cdr .mp-drawer-close');
  await page.waitForTimeout(300);

  // 5) 重置/查询仍工作：输入关键字查询后重置清空
  await page.fill('.mp-page .sg-input', 'XL');
  await page.click('.mp-page .sg-actions button:has-text("查询")');
  await page.waitForTimeout(300);
  const afterSearch = await page.evaluate(() => document.querySelector('.mp-page .ib-pageinfo')?.textContent?.trim());
  await page.click('.mp-page .sg-actions button:has-text("重置")');
  await page.waitForTimeout(300);
  const afterReset = await page.evaluate(() => ({
    kw: document.querySelector('.mp-page .sg-input')?.value,
    info: document.querySelector('.mp-page .ib-pageinfo')?.textContent?.trim(),
  }));
  console.log('SEARCH_RESET', JSON.stringify({ afterSearch, afterReset }));

  // 6) 素材库「发布到」入口回归：仍打开同一创建抽屉并预选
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
    drawerOpen: !!document.querySelector('.mp-cdr'),
    seriesOn: document.querySelector('.mp-cdr .mp-seriesitem.on .mp-seriescode')?.textContent,
    aboveCb: !!document.elementFromPoint(1100, 450)?.closest('.mp-cdr'),
  }));
  console.log('PUBTO_REGRESSION', JSON.stringify(preset));
  await page.screenshot({ path: path.join(OUT, 'materialpub-actions-pubto.png') });

  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})();