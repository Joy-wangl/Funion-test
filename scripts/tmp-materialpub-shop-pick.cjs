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

  // 1) 空态：仅虚线加号瓷砖，无下拉触发器
  const empty = await page.evaluate(() => ({
    addTile: !!document.querySelector('.mp-cdr .mv-chip-add'),
    chips: document.querySelectorAll('.mp-cdr .mv-chip').length,
    mselGone: !document.querySelector('.mp-cdr .msel-trigger'),
  }));
  console.log('EMPTY', JSON.stringify(empty));

  // 2) 加号开弹窗：盖在创建抽屉之上，搜索＋全选行＋4 淘宝店铺（logo）
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForTimeout(400);
  const modal = await page.evaluate(() => ({
    above: !!document.elementFromPoint(720, 450)?.closest('.mv-srcmodal'),
    title: document.querySelector('.mv-src-head span')?.textContent,
    rows: Array.from(document.querySelectorAll('.mv-srcmodal .mv-shopitem:not(.mv-shopall) span:last-child')).map((s) => s.textContent),
    logos: Array.from(document.querySelectorAll('.mv-srcmodal .mv-shopitem:not(.mv-shopall) .store-logo img')).map((i) => i.getAttribute('src')),
    allRow: !!document.querySelector('.mv-srcmodal .mv-shopall'),
    searchPh: document.querySelector('.mv-src-search input')?.placeholder,
  }));
  console.log('MODAL', JSON.stringify(modal));
  await page.screenshot({ path: path.join(OUT, 'materialpub-shop-modal.png') });

  // 3) 搜索过滤＋无匹配空态
  await page.fill('.mv-src-search input', '云朵');
  await page.waitForTimeout(200);
  const searched = await page.evaluate(() => Array.from(document.querySelectorAll('.mv-srcmodal .mv-shopitem:not(.mv-shopall) span:last-child')).map((s) => s.textContent));
  await page.fill('.mv-src-search input', 'zzz');
  await page.waitForTimeout(200);
  const noMatch = await page.evaluate(() => ({
    rows: document.querySelectorAll('.mv-srcmodal .mv-shopitem').length,
    empty: document.querySelector('.mv-src-empty')?.textContent,
  }));
  await page.fill('.mv-src-search input', '');
  await page.waitForTimeout(200);
  console.log('SEARCH', JSON.stringify({ searched, noMatch }));

  // 4) 全选行勾满 → 确认 → 4 芯片（logo+×）＋加号仍在
  await page.click('.mv-srcmodal .mv-shopall');
  await page.waitForTimeout(200);
  const allOn = await page.evaluate(() => ({
    checked: document.querySelectorAll('.mv-srcmodal .mv-shopitem input:checked').length,
    allCls: document.querySelector('.mv-srcmodal .mv-shopall')?.classList.contains('on'),
  }));
  await page.screenshot({ path: path.join(OUT, 'materialpub-shop-allon.png') });
  await page.click('.mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  const chips = await page.evaluate(() => ({
    names: Array.from(document.querySelectorAll('.mp-cdr .mv-chip')).map((c) => c.textContent?.trim()),
    logos: Array.from(document.querySelectorAll('.mp-cdr .mv-chip .store-logo img')).map((i) => i.getAttribute('src')),
    xs: document.querySelectorAll('.mp-cdr .mv-chip-x').length,
    addStill: !!document.querySelector('.mp-cdr .mv-chip-add'),
    modalGone: !document.querySelector('.mv-srcmask'),
  }));
  console.log('ALL_CONFIRM', JSON.stringify({ allOn, chips }));
  await page.screenshot({ path: path.join(OUT, 'materialpub-shop-chips.png') });

  // 5) 芯片×移除一枚；重开弹窗草稿=当前3，改勾后取消丢弃
  await page.click('.mp-cdr .mv-chip:first-child .mv-chip-x');
  await page.waitForTimeout(200);
  const afterRemove = await page.evaluate(() => document.querySelectorAll('.mp-cdr .mv-chip').length);
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForTimeout(300);
  const draft = await page.evaluate(() => document.querySelectorAll('.mv-srcmodal .mv-shopitem:not(.mv-shopall) input:checked').length);
  await page.click('.mv-srcmodal .mv-shoplist .mv-shopitem:not(.mv-shopall)');
  await page.waitForTimeout(200);
  await page.click('.mv-src-foot .sg-btn:not(.primary)');
  await page.waitForTimeout(300);
  const afterCancel = await page.evaluate(() => document.querySelectorAll('.mp-cdr .mv-chip').length);
  console.log('REMOVE_CANCEL', JSON.stringify({ afterRemove, draft, afterCancel }));

  // 6) 全选确认 4 店铺 → 走完发布闭环 → 列表店铺列 2 芯片＋N
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForTimeout(300);
  await page.click('.mv-srcmodal .mv-shopall');
  await page.click('.mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-A100")');
  await page.click('.mp-cdr .sg-field:has(> label:has-text("素材类型")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("搜推素材")');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-pickbox');
  await page.waitForTimeout(400);
  await page.click('.mp-pickhost .mp-pick-card:not(.mp-pick-upload)');
  await page.click('.mp-pickhost .modal-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  await page.fill('.mp-cdr .mp-cfg-row .mp-cfg-field input', '66003333');
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(600);
  const published = await page.evaluate(() => {
    const tr = document.querySelector('.mp-page .mp-table tbody tr');
    return {
      shopCell: tr?.children[2]?.textContent?.trim(),
      moreTitle: tr?.children[2]?.querySelector('.mp-shopchip.more')?.getAttribute('title'),
      createGone: !document.querySelector('.mp-cdr'),
    };
  });
  console.log('PUBLISHED', JSON.stringify(published));

  // 7) 换平台清空芯片；天猫弹窗仅天猫店铺＋天猫 logo
  await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
  await page.waitForTimeout(400);
  await page.click('.mp-cdr .sg-field:has(> label:has-text("发布平台")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("天猫")');
  await page.waitForTimeout(300);
  const tmall = await page.evaluate(() => ({
    chips: document.querySelectorAll('.mp-cdr .mv-chip').length,
    addTile: !!document.querySelector('.mp-cdr .mv-chip-add'),
  }));
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForTimeout(300);
  const tmallModal = await page.evaluate(() => ({
    rows: Array.from(document.querySelectorAll('.mv-srcmodal .mv-shopitem:not(.mv-shopall) span:last-child')).map((s) => s.textContent),
    logo: document.querySelector('.mv-srcmodal .mv-shopitem:not(.mv-shopall) .store-logo img')?.getAttribute('src'),
  }));
  console.log('PLATFORM_SWITCH', JSON.stringify({ tmall, tmallModal }));
  await page.screenshot({ path: path.join(OUT, 'materialpub-shop-tmall.png') });

  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})();