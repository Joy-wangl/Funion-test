/* 验证：系列编码分·平台权重层（高于维度权重一级）——配置/校验/存档/守卫/计算说明三层汇总/不出分平均分配 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(800);
  await page.click('.top-tabs-item:has-text("品控-线上")');
  await page.waitForTimeout(600);
  const cfgVisible = await page.evaluate(() => {
    const leaf = [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === '指标配置');
    return !!leaf && !!leaf.offsetParent;
  });
  if (!cfgVisible) {
    await page.evaluate(() => [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === '配置中心').click());
    await page.waitForTimeout(400);
  }
  await page.evaluate(() => [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === '指标配置').click());
  await page.waitForTimeout(500);

  const pwSec = page.locator('.qc-au-sec:has(.qc-au-sec-t:text("平台权重配置"))');

  /* 1) 商品分：无平台权重层 */
  console.log('product pwSec count=', await pwSec.count());
  await page.screenshot({ path: `${OUT}/qc-pw-1-product.png` });

  /* 2) 系列：平台权重层在维度权重上方，5 平台默认各 20% 合计 100 */
  await page.click('.qc-mc-scope-seg button:has-text("系列编码分配置")');
  await page.waitForTimeout(500);
  const yPw = (await pwSec.boundingBox()).y;
  const yDim = (await page.locator('.qc-au-sec:has(.qc-au-sec-t:text-is("权重配置"))').boundingBox()).y;
  const vals = await pwSec.locator('.qc-au-dimval').allTextContents();
  const names = await pwSec.locator('.qc-au-dim-name').allTextContents();
  console.log('series pwSec=', await pwSec.count(), 'aboveDim=', yPw < yDim, 'names=', JSON.stringify(names), 'vals=', JSON.stringify(vals), 'sum=', await pwSec.locator('.qc-au-sum').textContent());
  await page.screenshot({ path: `${OUT}/qc-pw-2-series.png` });

  /* 3) 编辑：合计≠100 拦截不落盘；=100 落 platforms 键 */
  await pwSec.locator('button:has-text("编辑")').click();
  await page.waitForTimeout(300);
  const pwInputs = pwSec.locator('input.qc-au-num');
  await pwInputs.nth(0).fill('30');
  await pwSec.locator('button:has-text("保存配置")').click();
  await page.waitForTimeout(300);
  const errBlocked = await pwSec.locator('.qc-au-sumerr').count();
  const keyBefore = await page.evaluate(() => localStorage.getItem('funion:auditWeights:series:platforms'));
  await page.screenshot({ path: `${OUT}/qc-pw-3-editerr.png` });
  await pwInputs.nth(1).fill('10');
  await pwSec.locator('button:has-text("保存配置")').click();
  await page.waitForTimeout(400);
  const saved = await page.evaluate(() => localStorage.getItem('funion:auditWeights:series:platforms'));
  console.log('sumErr blocked=', errBlocked === 1, 'keyBefore=', keyBefore, 'saved=', saved);

  /* 4) 守卫：编辑中切平台/切维度，取消阻断、确认放弃 */
  await pwSec.locator('button:has-text("编辑")').click();
  await page.waitForTimeout(200);
  await pwInputs.nth(0).fill('25');
  page.once('dialog', (d) => d.dismiss());
  await page.click('.qc-mc-platbar .tc-typeitem:has-text("视频号")');
  await page.waitForTimeout(300);
  const platStay = await page.locator('.qc-mc-platbar .tc-typeitem.active').textContent();
  const editStay = await pwSec.locator('.qc-au-editbar').count();
  page.once('dialog', (d) => d.dismiss());
  await page.click('.qc-mc-scope-seg button:has-text("商品分配置")');
  await page.waitForTimeout(300);
  const scopeStay = await page.locator('.qc-mc-scope-seg button.on').textContent();
  await pwSec.locator('button:has-text("取消")').click();
  await page.waitForTimeout(200);
  const rolledBack = await pwSec.locator('.qc-au-dimval').first().textContent();
  console.log('guard platStay=', platStay.trim(), 'editStay=', editStay === 1, 'scopeStay=', scopeStay, 'cancelRollback=', rolledBack);

  /* 5) 计算说明：三层汇总；出分开关演算平均分配（30/10/20/20/20 关拼多多→35/15/25/25） */
  await page.click('.qc-mc-headops button:has-text("计算说明")');
  await page.waitForTimeout(500);
  const agg = page.locator('.qc-au-card:has(.qc-au-card-t:text("系列总分汇总"))');
  console.log('agg card=', await agg.count());
  const effAll = [];
  for (let i = 0; i < 5; i++) effAll.push((await agg.locator('tbody tr').nth(i).locator('td').nth(4).textContent()).trim());
  const platTotalLabel = await page.locator('.qc-au-grid .qc-au-totalrow td').first().textContent();
  console.log('eff all-on=', JSON.stringify(effAll), 'platRowLabel has 平台分=', platTotalLabel.includes('平台分'));
  await agg.locator('.qc-au-switch').nth(4).click();
  await page.waitForTimeout(300);
  const effOff = [];
  for (let i = 0; i < 5; i++) effOff.push((await agg.locator('tbody tr').nth(i).locator('td').nth(4).textContent()).trim());
  const aggTotal = await agg.locator('.qc-au-totalrow').textContent();
  console.log('eff pdd-off=', JSON.stringify(effOff), 'totalRow=', aggTotal.replace(/\s+/g, ' ').slice(0, 120));
  await page.screenshot({ path: `${OUT}/qc-pw-4-calc-agg.png` });
  for (let i = 0; i < 4; i++) { await agg.locator('.qc-au-switch').nth(i).click(); await page.waitForTimeout(120); }
  const allOff = await agg.locator('.qc-au-totalrow').textContent();
  console.log('all-off=', allOff.includes('全平台不出分，系列不出分'));
  await page.screenshot({ path: `${OUT}/qc-pw-5-calc-alloff.png` });
  await page.click('.qc-detail-back');
  await page.waitForTimeout(300);

  /* 6) 商品分计算说明：无汇总卡、总分行仍叫稽查总分 */
  await page.click('.qc-mc-scope-seg button:has-text("商品分配置")');
  await page.waitForTimeout(400);
  await page.click('.qc-mc-headops button:has-text("计算说明")');
  await page.waitForTimeout(400);
  const prodAgg = await page.locator('.qc-au-card:has(.qc-au-card-t:text("系列总分汇总"))').count();
  const prodLabel = await page.locator('.qc-au-grid .qc-au-totalrow td').first().textContent();
  console.log('product agg=', prodAgg, 'label has 稽查总分=', prodLabel.includes('稽查总分'));

  console.log('ERRORS:', errors.length ? errors.slice(0, 10) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });