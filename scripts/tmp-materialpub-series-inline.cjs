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

  const totalOf = () => page.evaluate(() => {
    const m = document.querySelector('.mp-page .ib-pageinfo')?.textContent?.match(/共 (\d+) 条/);
    return m ? Number(m[1]) : -1;
  });
  const before = await totalOf();

  // 打开创建抽屉：系列编码应为内联直选卡片，无下拉
  await page.click('.mp-page .mp-card-head .sg-btn.primary');
  await page.waitForTimeout(500);
  const init = await page.evaluate(() => {
    const field = Array.from(document.querySelectorAll('.mp-cdr .sg-field')).find((f) => f.querySelector('label')?.textContent?.startsWith('系列编码'));
    const items = Array.from(field.querySelectorAll('.mp-seriesitem'));
    return {
      hasList: !!field.querySelector('.mp-serieslist'),
      noDropdown: !field.querySelector('.sg-select'),
      codes: items.map((i) => i.querySelector('.mp-seriescode')?.textContent),
      onCount: items.filter((i) => i.classList.contains('on')).length,
      cols: getComputedStyle(field.querySelector('.mp-serieslist')).gridTemplateColumns.split(' ').length,
    };
  });
  console.log('SERIES_INIT', JSON.stringify(init));
  await page.screenshot({ path: path.join(OUT, 'materialpub-series-inline.png') });

  // 点选 XL-A100：选中态＋可发布数；再点 E500 单选互斥；回 A100
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-A100")');
  await page.waitForTimeout(300);
  const selA = await page.evaluate(() => {
    const on = document.querySelector('.mp-cdr .mp-seriesitem.on');
    return {
      onCode: on?.querySelector('.mp-seriescode')?.textContent,
      onColor: on ? getComputedStyle(on.querySelector('.mp-seriescode')).color : null,
      hasCheck: !!on?.querySelector('.mp-seriescheck'),
      pick: document.querySelector('.mp-cdr .mp-pickbox-n')?.textContent,
    };
  });
  console.log('SELECT_A100', JSON.stringify(selA));
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-E500")');
  await page.waitForTimeout(200);
  const selE = await page.evaluate(() => ({
    onCount: document.querySelectorAll('.mp-cdr .mp-seriesitem.on').length,
    onCode: document.querySelector('.mp-cdr .mp-seriesitem.on .mp-seriescode')?.textContent,
  }));
  console.log('SELECT_E500', JSON.stringify(selE));
  await page.click('.mp-cdr .mp-seriesitem:has-text("XL-A100")');
  await page.waitForTimeout(200);

  // 剪辑素材弹窗：勾选一个视频；重复点已选系列不清空勾选
  await page.click('.mp-cdr .mp-pickbox');
  await page.waitForTimeout(500);
  const pickCount = await page.evaluate(() => document.querySelectorAll('.mp-pickhost .mp-pick-card:not(.mp-pick-upload)').length);
  await page.click('.mp-pickhost .mp-pick-card:not(.mp-pick-upload)');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'materialpub-series-pick.png') });
  await page.click('.mp-pickhost .x');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-seriesitem.on');
  await page.waitForTimeout(200);
  const keep = await page.evaluate(() => document.querySelector('.mp-cdr .mp-pickbox-t')?.textContent);
  console.log('PICK', JSON.stringify({ pickCount, keepAfterReselect: keep }));

  // 补录商品ID（猜你喜欢需商品ID）＋选店铺＋发布
  await page.fill('.mp-cdr .mp-cfg-field input', '66001234');
  await page.click('.mp-cdr .msel-trigger');
  await page.waitForTimeout(300);
  await page.click('.msel-menu .msel-opt');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-drawer-head');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'materialpub-series-filled.png') });
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.mp-page .mp-table tbody tr')).map((tr) => Array.from(tr.children).slice(0, 4).map((td) => td.textContent?.trim()));
    const m = document.querySelector('.mp-page .ib-pageinfo')?.textContent?.match(/共 (\d+) 条/);
    return { total: m ? Number(m[1]) : -1, firstRow: rows[0], drawerGone: !document.querySelector('.mp-cdr') };
  });
  console.log('PUBLISHED', JSON.stringify({ before, after }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'materialpub-series-published.png') });

  // 回归：平台页签仍在且即时过滤
  await page.click('.mp-page .mp-plattabs .mp-platview:has-text("天猫")');
  await page.waitForTimeout(300);
  const tab = await page.evaluate(() => ({
    on: document.querySelector('.mp-page .mp-platview.on')?.textContent,
    total: document.querySelector('.mp-page .ib-pageinfo')?.textContent,
  }));
  console.log('TAB_REGRESSION', JSON.stringify(tab));
  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})();