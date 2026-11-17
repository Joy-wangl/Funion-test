const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
  page.setDefaultTimeout(30000);
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
  await page.waitForTimeout(4000);

  if (await page.locator('.top-tabs-item:has-text("品控-线上")').count()) {
    await page.click('.top-tabs-item:has-text("品控-线上")');
  } else {
    await page.click('.top-tabs-more');
    await page.waitForTimeout(300);
    await page.click('.top-tabs-pop-row:has-text("品控-线上")');
  }
  await page.waitForTimeout(1000);
  await page.getByText('售后数据', { exact: true }).first().click();
  await page.waitForTimeout(1500);
  // 售后概览 → 点「售后单量」卡下钻到二级列表
  await page.locator('.qc-flat-grid .flat-card').first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/qc-as-filter-after.png` });

  const filters = await page.locator('.qc-as-filter .sg-field label').allInnerTexts();
  console.log('FILTERS:', filters.join(' | '));
  console.log('HAS_SESS_FIELD:', filters.includes('是否有会话'));
  console.log('HAS_SILENT_FIELD:', filters.includes('是否静默售后'));

  await browser.close();
})();
