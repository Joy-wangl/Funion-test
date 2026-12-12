/* 验证：指标配置页 商品分/系列编码分 切换（独立存档）＋ 权重与豁免路由删除 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto('http://127.0.0.1:5174/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(800);
  await page.click('.top-tabs-item:has-text("品控-线上")');
  await page.waitForTimeout(600);
  /* 配置中心分组默认展开；仅在收起时点父级展开 */
  const cfgVisible = await page.evaluate(() => {
    const leaf = [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === '指标配置');
    return !!leaf && !!leaf.offsetParent;
  });
  if (!cfgVisible) {
    await page.evaluate(() => [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === '配置中心').click());
    await page.waitForTimeout(400);
  }
  const auditNav = await page.locator('.qc-subnav:has-text("权重与豁免")').count();
  const confChildren = await page.evaluate(() => {
    const wrap = [...document.querySelectorAll('.qc-subnav-wrap')].find((w) => [...w.querySelectorAll('.qc-nav-text')].some((e) => e.textContent.trim() === '指标配置'));
    return wrap ? [...wrap.querySelectorAll('.qc-nav-text')].map((e) => e.textContent.trim()) : [];
  });
  console.log('auditNav=', auditNav, 'confChildren=', JSON.stringify(confChildren));
  await page.evaluate(() => [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === '指标配置').click());
  await page.waitForTimeout(500);

  /* 1) 切换存在、位于平台行上方、默认商品分 */
  const segBtns = await page.locator('.qc-mc-scope-seg button').allTextContents();
  const segOn = await page.locator('.qc-mc-scope-seg button.on').textContent();
  const yScope = (await page.locator('.qc-mc-scopebar').boundingBox()).y;
  const yPlat = (await page.locator('.qc-mc-platbar').boundingBox()).y;
  console.log('seg=', JSON.stringify(segBtns), 'on=', segOn, 'abovePlat=', yScope < yPlat);
  await page.screenshot({ path: `${OUT}/qc-scope-1-product.png` });

  /* 2) 拼多多四维 + 系列维度同构种子 */
  await page.click('.tc-typeitem:has-text("拼多多")');
  await page.waitForTimeout(400);
  const prodDims = await page.locator('.qc-au-dim-name').allTextContents();
  const prodVals = await page.locator('.qc-au-dimval').allTextContents();
  await page.click('.qc-mc-scope-seg button:has-text("系列编码分配置")');
  await page.waitForTimeout(500);
  const serDims = await page.locator('.qc-au-dim-name').allTextContents();
  const serVals = await page.locator('.qc-au-dimval').allTextContents();
  const serRows = await page.locator('.qc-cfg-dimcard:has-text("商品分") .qc-cfg-name').allTextContents();
  console.log('pdd prod dims=', JSON.stringify(prodDims), prodVals, '| series dims=', JSON.stringify(serDims), serVals, 'rows=', JSON.stringify(serRows));
  await page.screenshot({ path: `${OUT}/qc-scope-2-series.png` });

  /* 3) 系列指标行内编辑落 series 键，商品存档不受污染 */
  await page.click('.qc-cfg-dimcard:has-text("商品分") .qc-cfg-dimops button:has-text("编辑")');
  await page.waitForTimeout(300);
  const wInputs = page.locator('.qc-cfg-dimcard:has-text("商品分") tbody input[type=number]');
  await wInputs.nth(0).fill('30');
  await wInputs.nth(3).fill('35');
  await page.waitForTimeout(300);
  await page.click('.qc-cfg-dimcard:has-text("商品分") .qc-cfg-dimops button:has-text("完成")');
  await page.waitForTimeout(200);
  const serCfgRaw = await page.evaluate(() => localStorage.getItem('funion:metricCfgV3:series:拼多多'));
  const prodCfgRaw = await page.evaluate(() => localStorage.getItem('funion:metricCfgV3:拼多多'));
  const serW = serCfgRaw ? JSON.parse(serCfgRaw).find((m) => m.id === 'cfg-prod-badrate').weight : null;
  const prodW = prodCfgRaw ? JSON.parse(prodCfgRaw).find((m) => m.id === 'cfg-prod-badrate').weight : 'no-save(seed)';
  console.log('series badrate weight=', serW, '| product badrate weight=', prodW);

  /* 4) 系列权重编辑：合计校验＋保存落 series 键；切回商品值不变 */
  await page.click('.qc-au-sec:has(.qc-au-sec-t:text-is("权重配置")) .qc-au-headops button:has-text("编辑")');
  await page.waitForTimeout(300);
  const dimInputs = page.locator('.qc-au-dim-ctrl input');
  await dimInputs.nth(0).fill('40');
  await page.click('button:has-text("保存配置")');
  await page.waitForTimeout(300);
  const sumErrShown = await page.locator('.qc-au-sumerr').count();
  await dimInputs.nth(1).fill('10');
  await page.click('button:has-text("保存配置")');
  await page.waitForTimeout(400);
  const serWRaw = await page.evaluate(() => localStorage.getItem('funion:auditWeights:series:拼多多'));
  const prodWRaw = await page.evaluate(() => localStorage.getItem('funion:auditWeights:拼多多'));
  console.log('sumErr blocked=', sumErrShown === 1, '| series dims=', serWRaw && JSON.parse(serWRaw).dims, '| product save=', prodWRaw);
  await page.click('.qc-mc-scope-seg button:has-text("商品分配置")');
  await page.waitForTimeout(500);
  const backVals = await page.locator('.qc-au-dimval').allTextContents();
  const backFirstW = await page.locator('.qc-cfg-dimcard:has-text("商品分") tbody tr').first().locator('td').nth(3).textContent();
  console.log('back-to-product vals=', JSON.stringify(backVals), 'firstRowWeight=', backFirstW);

  /* 5) 系列稽查规则：周期独立存档＋主语适配 */
  await page.click('.qc-mc-scope-seg button:has-text("系列编码分配置")');
  await page.waitForTimeout(400);
  await page.click('.qc-mc-headops button:has-text("稽查规则")');
  await page.waitForTimeout(400);
  const banner = await page.locator('.qc-au-banner').textContent();
  await page.locator('.qc-au-gate-row input').fill('45');
  await page.click('.qc-au-foot button:has-text("保存配置")');
  await page.waitForTimeout(300);
  const serCycle = await page.evaluate(() => localStorage.getItem('funion:auditCycle:series:拼多多'));
  const prodCycle = await page.evaluate(() => localStorage.getItem('funion:auditCycle:拼多多'));
  console.log('series banner has 系列编码=', banner.includes('该系列编码'), '| cycle series=', serCycle, 'product=', prodCycle);
  await page.screenshot({ path: `${OUT}/qc-scope-3-exempt.png` });
  await page.click('.qc-detail-back');
  await page.waitForTimeout(300);

  /* 6) 系列计算说明： legend 本系列＋演算渲染 */
  await page.click('.qc-mc-headops button:has-text("计算说明")');
  await page.waitForTimeout(400);
  const legend = await page.locator('.qc-au-legend').textContent();
  const calcRows = await page.locator('.qc-au-totalrow').count();
  console.log('calc legend has 本系列=', legend.includes('本系列'), 'totalrow=', calcRows);
  await page.screenshot({ path: `${OUT}/qc-scope-4-calc.png` });
  await page.click('.qc-detail-back');
  await page.waitForTimeout(300);

  /* 7) 编辑中切换维度守卫：取消阻断／确认放弃 */
  await page.click('.qc-au-sec:has(.qc-au-sec-t:text-is("权重配置")) .qc-au-headops button:has-text("编辑")');
  await page.waitForTimeout(200);
  page.once('dialog', (d) => d.dismiss());
  await page.click('.qc-mc-scope-seg button:has-text("商品分配置")');
  await page.waitForTimeout(300);
  const stillSeries = await page.locator('.qc-mc-scope-seg button.on').textContent();
  page.once('dialog', (d) => d.accept());
  await page.click('.qc-mc-scope-seg button:has-text("商品分配置")');
  await page.waitForTimeout(400);
  const nowProduct = await page.locator('.qc-mc-scope-seg button.on').textContent();
  console.log('guard dismiss stays=', stillSeries, '| accept switches=', nowProduct);

  /* 8) 淘宝系列三维种子＝商品预设 */
  await page.click('.qc-mc-scope-seg button:has-text("系列编码分配置")');
  await page.waitForTimeout(300);
  await page.click('.tc-typeitem:has-text("淘宝")');
  await page.waitForTimeout(400);
  const tbVals = await page.locator('.qc-au-dimval').allTextContents();
  console.log('taobao series vals=', JSON.stringify(tbVals));
  await page.screenshot({ path: `${OUT}/qc-scope-5-taobao-series.png` });

  console.log('ERRORS:', errors.length ? errors.slice(0, 10) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });