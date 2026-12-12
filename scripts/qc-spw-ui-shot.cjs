/* 验证：两段权重卡视觉改版（白底子卡/合计胶囊/细横幅/全宽数值盒）＋交互语义不变 */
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

  /* ---- 商品分·权重配置（维度权重卡，淘宝三维） ---- */
  const dimSec = page.locator('.qc-au-sec:has(.qc-au-sec-t:text-is("权重配置"))');
  await dimSec.screenshot({ path: `${OUT}/qc-dim-ui-1-view.png` });
  await dimSec.locator('.qc-au-headops button:has-text("编辑")').click();
  await page.waitForTimeout(300);
  const dimBarH = (await dimSec.locator('.qc-au-editbar').boundingBox()).height;
  const dimBoxes = await dimSec.locator('.qc-au-valbox').count();
  console.log('dim bannerH=', dimBarH, 'valBoxes=', dimBoxes);
  await dimSec.screenshot({ path: `${OUT}/qc-dim-ui-2-edit.png` });
  const dimInputs = dimSec.locator('.qc-au-valbox input');
  const preset = [];
  for (let i = 0; i < 3; i++) preset.push(Number(await dimInputs.nth(i).inputValue()));
  await dimInputs.nth(0).fill('40');
  await dimSec.locator('.qc-au-headops button:has-text("保存配置")').click();
  await page.waitForTimeout(200);
  const dimErrBar = await dimSec.locator('.qc-au-sumerr').count();
  const dimErrBoxes = await dimSec.locator('.qc-au-valbox.err').count();
  await dimSec.screenshot({ path: `${OUT}/qc-dim-ui-3-err.png` });
  await dimSec.locator('.qc-au-headops button:has-text("取消")').click();
  await page.waitForTimeout(200);
  const dimBack = (await dimSec.locator('.qc-au-dimval').first().textContent()).trim();
  await dimSec.locator('.qc-au-headops button:has-text("编辑")').click();
  await page.waitForTimeout(200);
  await dimInputs.nth(0).fill('40');
  await dimInputs.nth(2).fill(String(100 - 40 - preset[1]));
  await dimSec.locator('.qc-au-headops button:has-text("保存配置")').click();
  await page.waitForTimeout(300);
  const dimSaved = await page.evaluate(() => {
    const raw = localStorage.getItem('funion:auditWeights');
    return raw ? JSON.parse(raw).dims : null;
  });
  console.log('dim preset=', JSON.stringify(preset), 'sumErr blocked=', dimErrBar === 1, 'errBoxes=', dimErrBoxes, '| cancel rollback=', dimBack, '| saved dims=', JSON.stringify(dimSaved));
  if (await dimSec.locator('.qc-au-headops button:has-text("取消")').count()) {
    await dimSec.locator('.qc-au-headops button:has-text("取消")').click();
    await page.waitForTimeout(200);
  }

  /* ---- 系列编码分·平台权重配置 ---- */
  await page.click('.qc-mc-scope-seg button:has-text("系列编码分配置")');
  await page.waitForTimeout(500);
  const sec = page.locator('.qc-au-sec:has(.qc-au-sec-t:text-is("平台权重配置"))');
  await sec.screenshot({ path: `${OUT}/qc-spw-ui-1-view.png` });
  await sec.locator('.qc-au-headops button:has-text("编辑")').click();
  await page.waitForTimeout(300);
  const barH = (await sec.locator('.qc-au-editbar').boundingBox()).height;
  const valBoxes = await sec.locator('.qc-au-valbox').count();
  const units = await sec.locator('.qc-au-valbox-u').allTextContents();
  const valW = (await sec.locator('.qc-au-valbox').first().boundingBox()).width;
  const dimW = (await sec.locator('.qc-au-dim').first().boundingBox()).width;
  console.log('pw bannerH=', barH, 'valBoxes=', valBoxes, 'units=', JSON.stringify(units), 'valW/dimW=', valW, '/', dimW);
  await sec.screenshot({ path: `${OUT}/qc-spw-ui-2-edit.png` });
  const inputs = sec.locator('.qc-au-valbox input');
  await inputs.nth(0).fill('30');
  await sec.locator('.qc-au-headops button:has-text("保存配置")').click();
  await page.waitForTimeout(200);
  const errBar = await sec.locator('.qc-au-sumerr').count();
  const errBoxes = await sec.locator('.qc-au-valbox.err').count();
  await sec.screenshot({ path: `${OUT}/qc-spw-ui-3-err.png` });
  await sec.locator('.qc-au-headops button:has-text("取消")').click();
  await page.waitForTimeout(200);
  const backVal = (await sec.locator('.qc-au-dimval').first().textContent()).trim();
  await sec.locator('.qc-au-headops button:has-text("编辑")').click();
  await page.waitForTimeout(200);
  await inputs.nth(0).fill('30');
  await inputs.nth(1).fill('10');
  await sec.locator('.qc-au-headops button:has-text("保存配置")').click();
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => localStorage.getItem('funion:auditWeights:series:platforms'));
  console.log('pw sumErr blocked=', errBar === 1, 'errBoxes=', errBoxes, '| cancel rollback=', backVal, '| saved=', saved);
  await sec.screenshot({ path: `${OUT}/qc-spw-ui-4-saved.png` });

  console.log('ERRORS:', errors.length ? errors.slice(0, 10) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });