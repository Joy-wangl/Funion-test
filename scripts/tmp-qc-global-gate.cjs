/* 验证：出分门槛全局单份（指标配置段级门槛带＋权重页单行门槛卡＋旧档迁移＋两页同步） */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
const r = {};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  /* 旧档：按维 gates（商品维改过值）＋空 indicators（load 回补预设）→ 迁移取首维归一为全局 */
  await page.addInitScript(() => {
    localStorage.setItem('funion:auditWeights', JSON.stringify({
      dims: { 商品: 50, 物流: 20, 发货: 0, 服务: 30 },
      gates: { 商品: { cycleDays: 60, minOrders: 40, minReviews: 35, minChats: 120 }, 物流: { cycleDays: 90, minOrders: 99, minReviews: 99, minChats: 99 } },
      indicators: [],
    }));
  });
  const nav = (t) => page.evaluate((x) => [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === x).click(), t);
  const plat = (t) => page.evaluate((x) => [...document.querySelectorAll('.qc-au-platbar .tc-typeitem')].find((b) => b.textContent.includes(x)).click(), t);
  const bandVals = () => page.evaluate(() => [...document.querySelectorAll('.qc-cfg-gateband .qc-au-gval')].map((e) => e.textContent.trim()));
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('funion:auditWeights') || 'null'));

  await page.goto('http://127.0.0.1:5173/#qc-online', { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await nav('指标配置');
  await page.waitForSelector('.qc-cfg-tbl');
  /* 入口唯一：段头一个出分门槛按钮，维度卡头不再挂 */
  r.headGateBtns = await page.locator('.qc-cfg-gatebtn').count();
  r.dimGateBtns = await page.evaluate(() => [...document.querySelectorAll('.qc-cfg-dimops button')].filter((b) => b.textContent.includes('出分门槛')).length);
  /* 展开全局门槛带：旧档迁移值＝商品维 60/40/35/120 */
  await page.locator('.qc-cfg-gatebtn').click();
  await page.waitForSelector('.qc-cfg-gateband');
  r.bandCount = await page.locator('.qc-cfg-gateband').count();
  r.bandBeforeCards = await page.evaluate(() => {
    const band = document.querySelector('.qc-cfg-gateband');
    const card = document.querySelector('.qc-cfg-dimcard');
    return !!(band && card && band.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  r.migrated = await bandVals();
  await page.screenshot({ path: `${OUT}/global-gate-mcfg-view.png` });
  /* 编辑：90天＋最小订单数50 → 保存落 .gate、清旧 .gates */
  await page.locator('.qc-cfg-gateops button', { hasText: '编辑' }).click();
  await page.locator('.qc-cfg-gateband .qc-au-pill', { hasText: '90天' }).click();
  await page.locator('.qc-cfg-gateband .qc-au-num').first().fill('50');
  await page.screenshot({ path: `${OUT}/global-gate-mcfg-edit.png` });
  await page.locator('.qc-cfg-gateops button', { hasText: '保存' }).click();
  await page.waitForTimeout(300);
  r.afterSave = await bandVals();
  const s1 = await store();
  r.savedGate = s1.gate;
  r.oldGatesRemoved = s1.gates === undefined;
  r.indicatorsArrayKept = Array.isArray(s1.indicators);
  /* 取消不落盘 */
  await page.locator('.qc-cfg-gateops button', { hasText: '编辑' }).click();
  await page.locator('.qc-cfg-gateband .qc-au-num').nth(2).fill('999');
  await page.locator('.qc-cfg-gateops button', { hasText: '取消' }).click();
  r.afterCancel = await bandVals();
  /* 收起再展开：值保持；指标编辑态与门槛带互不相干 */
  await page.locator('.qc-cfg-gatebtn').click();
  r.bandClosed = (await page.locator('.qc-cfg-gateband').count()) === 0;
  await page.locator('.qc-cfg-dimcard').first().locator('.qc-cfg-dimops button', { hasText: '编辑' }).click();
  await page.locator('.qc-cfg-gatebtn').click();
  r.bandWhileMetricEdit = await page.locator('.qc-cfg-gateband').count();
  r.metricEditOps = await page.locator('.qc-cfg-dimcard').first().locator('.qc-au-ops a').count();
  await page.locator('.qc-cfg-dimcard').first().locator('.qc-cfg-dimops button', { hasText: '完成' }).click();
  /* 平台隔离：抖音无存档＝预设 90/30/30/100；切回淘宝保持已存 */
  await plat('抖音');
  await page.waitForTimeout(250);
  r.douyinBandClosed = (await page.locator('.qc-cfg-gateband').count()) === 0;
  await page.locator('.qc-cfg-gatebtn').click();
  r.douyin = await bandVals();
  await plat('淘宝');
  await page.waitForTimeout(250);
  await page.locator('.qc-cfg-gatebtn').click();
  r.taobaoKept = await bandVals();
  /* 门槛带改会话样本数150保存 → 权重页整份保存不得覆盖 */
  await page.locator('.qc-cfg-gateops button', { hasText: '编辑' }).click();
  await page.locator('.qc-cfg-gateband .qc-au-num').nth(2).fill('150');
  await page.locator('.qc-cfg-gateops button', { hasText: '保存' }).click();
  await page.waitForTimeout(200);
  await page.locator('.qc-au-sec').first().locator('.qc-au-headops button', { hasText: '编辑' }).click();
  await page.locator('.qc-au-sec').first().locator('.qc-au-headops button', { hasText: '保存配置' }).click();
  await page.waitForTimeout(200);
  r.gateAfterWeightSave = await bandVals();
  await page.screenshot({ path: `${OUT}/global-gate-mcfg-final.png` });
  /* 权重与豁免页：门槛卡单行全局、无维度归属标；值与门槛带同源（稽查规则周期带复用同类名，按段 scoped） */
  await nav('权重与豁免');
  await page.waitForSelector('.qc-au-gate-in');
  const weightSec = page.locator('.qc-au-sec').first();
  r.weightGateRows = await weightSec.locator('.qc-au-gate-in').count();
  r.weightGateDimTags = await weightSec.locator('.qc-au-gate-t').count();
  r.weightGateVals = await weightSec.locator('.qc-au-gate-in .qc-au-gval').allTextContents();
  r.readonlyTableGateBtn = await page.locator('.qc-cfg-gatebtn').count();
  await page.screenshot({ path: `${OUT}/global-gate-weight.png` });
  /* 权重页编辑门槛保存 → 指标配置门槛带同步 */
  await weightSec.locator('.qc-au-headops button', { hasText: '编辑' }).click();
  await weightSec.locator('.qc-au-gate-in .qc-au-num').first().fill('60');
  await weightSec.locator('.qc-au-headops button', { hasText: '保存配置' }).click();
  await page.waitForTimeout(200);
  /* 拼多多四维：门槛仍单行全局 */
  await plat('拼多多');
  await page.waitForTimeout(250);
  r.pddGateRows = await weightSec.locator('.qc-au-gate-in').count();
  r.pddDims = await page.locator('.qc-au-dim').count();
  /* 回指标配置（页内平台独立持有＝淘宝）：门槛带同步权重页刚存的全局值 */
  await nav('指标配置');
  await page.waitForSelector('.qc-cfg-tbl');
  await page.locator('.qc-cfg-gatebtn').click();
  r.syncBackToMcfg = await bandVals();
  /* 指标配置页内切拼多多：门槛带＝拼多多预设；切回淘宝保持已存 */
  await plat('拼多多');
  await page.waitForTimeout(250);
  await page.locator('.qc-cfg-gatebtn').click();
  r.pddBand = await bandVals();
  await plat('淘宝');
  await page.waitForTimeout(250);
  await page.locator('.qc-cfg-gatebtn').click();
  r.taobaoFinal = await bandVals();
  r.errors = errors;
  console.log(JSON.stringify(r, null, 1));
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });