const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
  page.setDefaultTimeout(45000);
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);

  await page.getByText('系列编码知识库', { exact: true }).first().click();
  await page.waitForTimeout(600);
  await page.getByText('智能作图', { exact: true }).first().click();
  await page.waitForTimeout(1500);

  // 选择商品主图（简单场景）
  await page.locator('.si-skill-card:has-text("商品主图")').first().click();
  await page.waitForTimeout(400);

  // 选择店铺商品
  await page.locator('.si-upload-row button:has-text("选择店铺商品")').first().click();
  await page.waitForTimeout(800);
  await page.locator('.as-pick-card').first().click();
  await page.waitForTimeout(300);
  await page.locator('.as-btn.primary').first().click();
  await page.waitForTimeout(800);

  // 展开风格
  await page.locator('.si-prop-title.collapse:has-text("出图风格")').first().click();
  await page.waitForTimeout(200);
  await page.locator('.si-style-card').first().click();

  await page.screenshot({ path: `${OUT}/smart-image-before-gen.png` });

  await page.locator('.si-gen-btn').first().click();
  await page.waitForTimeout(2500);

  await page.waitForFunction(() => document.querySelectorAll('.si-history-cell').length >= 2, { timeout: 15000 });
  await page.screenshot({ path: `${OUT}/smart-image-after-gen.png` });

  const cells = await page.locator('.si-history-cell').count();
  const tasks = await page.locator('.si-history-task').count();
  console.log('TASKS:', tasks, 'CELLS:', cells);

  await browser.close();
})();
