/* 商品选择跨场景验证：视频号无商品段直发／目录选择发布闭环／跨平台1V1拒绝／店铺商品「发布商品素材」锁定入口 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const path = require('path');
const OUT = 'd:/PM.funion/screenshots';

const results = [];
const ok = (name, cond, extra) => { results.push({ name, pass: !!cond }); console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); };

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  const gotoPub = async () => {
    const vis = await page.locator('.subnav:has-text("素材发布")').isVisible().catch(() => false);
    if (!vis) { await page.click('.nav-parent:has-text("系列编码知识库")'); await page.waitForTimeout(500); }
    await page.click('.subnav:has-text("素材发布")');
    await page.waitForTimeout(600);
  };
  const openCreate = async () => {
    await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
    await page.waitForSelector('.mp-cdr', { timeout: 8000 });
    await page.waitForTimeout(400);
  };
  const pickSeries = async (code) => {
    await page.click('.mp-cdr .mp-serinput');
    await page.waitForTimeout(300);
    await page.click(`.mp-cdr .mp-serpanel .mp-seropt:has-text("${code}")`);
    await page.waitForTimeout(200);
    await page.click('.mp-cdr .mp-dh-title');
    await page.waitForTimeout(200);
  };
  const pickType = async (t) => {
    await page.click('.mp-cdr .sg-field:has(> label:has-text("素材类型")) .bselect-trigger');
    await page.waitForTimeout(300);
    await page.click(`.bselect-menu .bselect-opt:has-text("${t}")`);
    await page.waitForTimeout(300);
  };
  const pickShop = async (name) => {
    await page.click('.mp-cdr .mv-chip-add');
    await page.waitForSelector('.mp-shopmodal', { timeout: 5000 });
    await page.waitForTimeout(250);
    await page.click(`.mp-shopmodal .mv-shopitem:has-text("${name}")`);
    await page.waitForTimeout(150);
    await page.click('.mp-shopmodal .mv-src-foot .sg-btn.primary');
    await page.waitForTimeout(300);
  };

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'commit', timeout: 15000 });
  await page.waitForSelector('.nav-parent', { timeout: 30000 });
  await page.waitForTimeout(800);
  await gotoPub();

  /* ===== 1. 视频号：无素材类型/无商品段，选店后直接发布 ===== */
  await openCreate();
  await page.click('.mp-cdr .sg-field:has(> label:has-text("发布平台")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("视频号")');
  await page.waitForTimeout(300);
  const sphLabels = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-cdr label')).map((l) => l.textContent.replace(/\*/g, '').trim()));
  ok('视频号无类型/无商品段', JSON.stringify(sphLabels) === JSON.stringify(['发布平台', '系列编码', '商品剪辑视频', '发布店铺']), sphLabels);
  await pickSeries('XL-A100');
  const sphCards = await page.evaluate(() => document.querySelectorAll('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)').length);
  ok('视频号候选池非空', sphCards >= 1, sphCards);
  await page.locator('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)').nth(0).click();
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForSelector('.mp-shopmodal', { timeout: 5000 });
  await page.waitForTimeout(250);
  const sphShops = await page.evaluate(() => document.querySelectorAll('.mp-shopmodal input[type=radio]').length);
  ok('视频号店铺3家', sphShops === 3, sphShops);
  await page.click('.mp-shopmodal .mv-shopitem:has-text("首礼茹额小店")');
  await page.waitForTimeout(150);
  await page.click('.mp-shopmodal .mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  await page.evaluate(() => { const b = document.querySelector('.mp-cdr .mp-drawer-body'); if (b) b.scrollTop = b.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'pub-goods-sph-form.png') });
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(400);
  const sphRow = await page.evaluate(() => {
    const tr = document.querySelector('.mp-page tbody tr');
    return { shop: tr?.querySelector('.mp-shopname')?.textContent.trim(), goods: tr?.querySelector('.mp-goodsid')?.textContent.trim() };
  });
  ok('视频号发布行无商品ID', sphRow.shop === '首礼茹额小店' && sphRow.goods === '—', sphRow);

  /* ===== 2. 目录选择发布闭环：全球好物严选PU × 6720510209 ===== */
  await openCreate();
  await pickSeries('XL-C300');
  await pickType('微详情');
  await page.locator('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)').nth(0).click();
  await page.waitForTimeout(200);
  await pickShop('全球好物严选PU');
  const cat = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-cdr .mp-goods-item .id')).map((x) => x.textContent.replace('商品ID', '').trim()).sort());
  ok('全球好物严选PU目录2件', cat.join(',') === '6720510209,6720510210', cat);
  await page.click('.mp-cdr .mp-goods-item:has-text("6720510209")');
  await page.waitForTimeout(200);
  await page.evaluate(() => { const b = document.querySelector('.mp-cdr .mp-drawer-body'); if (b) b.scrollTop = b.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'pub-goods-catalog-pick.png') });
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(400);
  const catRows = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-page tbody tr'))
    .map((tr) => ({ shop: tr.querySelector('.mp-shopname')?.textContent.trim(), goods: tr.querySelector('.mp-goodsid')?.textContent.trim(), status: tr.querySelector('.mp-state')?.textContent.trim() }))
    .filter((r) => r.goods === '6720510209'));
  ok('目录选择发布落新行', catRows.some((r) => r.shop === '全球好物严选PU' && r.status === '待执行'), catRows);
  await page.click('.mp-page .ib-page-size .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("20条/页")');
  await page.waitForTimeout(400);
  const catAll = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-page tbody tr'))
    .map((tr) => ({ shop: tr.querySelector('.mp-shopname')?.textContent.trim(), goods: tr.querySelector('.mp-goodsid')?.textContent.trim() }))
    .filter((r) => r.goods === '6720510209'));
  ok('该商品全部行同店（含种子）', catAll.length === 4 && catAll.every((r) => r.shop === '全球好物严选PU'), catAll.length);

  /* ===== 3. 跨平台1V1：视频号/天猫店铺的商品ID在淘宝店铺下拒绝 ===== */
  await openCreate();
  await pickSeries('XL-A100');
  await pickType('搜推素材');
  await page.locator('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)').nth(0).click();
  await page.waitForTimeout(200);
  await pickShop('云朵礼遇');
  await page.click('.mp-cdr .mp-gseg-btn:has-text("手动输入ID")');
  await page.waitForTimeout(200);
  await page.fill('.mp-cdr .mp-goods-manual .sg-input', '6720910104');
  await page.waitForTimeout(250);
  const errSph = await page.evaluate(() => document.querySelector('.mp-cdr .mp-goods-err')?.textContent.trim() ?? '');
  ok('视频号店铺商品跨平台拒绝', errSph.includes('臻子精品') && errSph.includes('1V1'), errSph);
  await page.fill('.mp-cdr .mp-goods-manual .sg-input', '6720880205');
  await page.waitForTimeout(250);
  const errTm = await page.evaluate(() => document.querySelector('.mp-cdr .mp-goods-err')?.textContent.trim() ?? '');
  ok('天猫店铺商品跨平台拒绝', errTm.includes('Funion旗舰店') && errTm.includes('1V1'), errTm);
  await page.screenshot({ path: path.join(OUT, 'pub-goods-1v1-err.png') });
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(350);
  const stillOpen = await page.evaluate(() => !!document.querySelector('.mp-cdr'));
  ok('无有效商品ID发布被拦截', stillOpen, stillOpen);
  await page.click('.mp-cdr-foot .sg-btn:not(.primary)');
  await page.waitForTimeout(300);

  /* ===== 4. 店铺商品「发布商品素材」入口：平台/店铺/商品锁定，仅补选素材 ===== */
  await page.click('.nav-text:has-text("店铺商品")');
  await page.waitForTimeout(700);
  await page.click('.page.show .sg-tab:has-text("淘宝")');
  await page.waitForTimeout(400);
  await page.fill('.page.show .sg-field:has(> label:has-text("商品ID")) input', '6720880109');
  await page.click('.page.show .sg-actions button:has-text("查询")');
  await page.waitForTimeout(500);
  const sgRow = page.locator('.page.show tbody tr', { hasText: '6720880109' }).first();
  ok('店铺商品命中6720880109', await sgRow.count() === 1);
  await sgRow.locator('a:has-text("发布商品素材")').click();
  await page.waitForSelector('.mp-cdr', { timeout: 8000 });
  await page.waitForTimeout(500);
  const lockState = await page.evaluate(() => {
    const d = document.querySelector('.mp-cdr');
    const labels = Array.from(d.querySelectorAll('label')).map((l) => l.textContent.replace(/\*/g, '').trim());
    return {
      labels,
      lockVals: Array.from(d.querySelectorAll('.mp-lockval')).map((x) => x.textContent.trim()),
      lockGoods: d.querySelector('.mp-lockgoods')?.textContent ?? '',
      chip: d.querySelector('.mv-chips .mv-chip')?.textContent.trim() ?? '',
      chipX: d.querySelectorAll('.mv-chip-x').length,
      chipAdd: d.querySelectorAll('.mv-chip-add').length,
      gseg: d.querySelectorAll('.mp-gseg').length,
      upload: d.querySelectorAll('.mp-pick-upload').length,
      cards: d.querySelectorAll('.mp-pick-grid .mp-pick-card:not(.mp-pick-upload)').length,
    };
  });
  ok('入口无系列字段且平台锁定', !lockState.labels.includes('系列编码') && lockState.lockVals.some((v) => v === '淘宝'), lockState);
  ok('店铺锁定云朵礼遇', lockState.chip.includes('云朵礼遇') && lockState.chipX === 0 && lockState.chipAdd === 0, lockState);
  ok('商品只读锁定6720880109', lockState.lockGoods.includes('6720880109') && lockState.gseg === 0, lockState.lockGoods);
  ok('商品入口不开放上传且有候选', lockState.upload === 0 && lockState.cards >= 1, lockState);
  await page.locator('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)').nth(0).click();
  await page.waitForTimeout(200);
  await page.evaluate(() => { const b = document.querySelector('.mp-cdr .mp-drawer-body'); if (b) b.scrollTop = b.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'pub-goods-lock-entry.png') });
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(400);
  await gotoPub();
  const lockRow = await page.evaluate(() => {
    const tr = document.querySelector('.mp-page tbody tr');
    return { shop: tr?.querySelector('.mp-shopname')?.textContent.trim(), goods: tr?.querySelector('.mp-goodsid')?.textContent.trim() };
  });
  ok('锁定入口发布落云朵礼遇×880109', lockRow.shop === '云朵礼遇' && lockRow.goods === '6720880109', lockRow);
  await page.screenshot({ path: path.join(OUT, 'pub-goods-lock-list.png') });

  ok('零控制台错误', errors.length === 0, errors.slice(0, 5));
  const failed = results.filter((r) => !r.pass);
  console.log('SUMMARY ' + (results.length - failed.length) + '/' + results.length + ' passed');
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });