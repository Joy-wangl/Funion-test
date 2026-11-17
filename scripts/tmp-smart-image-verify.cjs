const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
  page.setDefaultTimeout(45000);
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);

  // 系列编码知识库 -> 智能作图
  await page.getByText('系列编码知识库', { exact: true }).first().click();
  await page.waitForTimeout(600);
  await page.getByText('智能作图', { exact: true }).first().click();
  await page.waitForTimeout(1500);

  await page.screenshot({ path: `${OUT}/smart-image-layout.png` });

  // 统计技能卡数量与默认选中
  const cards = await page.locator('.si-skill-card').count();
  const onCards = await page.locator('.si-skill-card.on').count();
  console.log('SKILL CARDS:', cards, 'ON:', onCards);

  // 选择 换主体 卡片
  await page.locator('.si-skill-card:has-text("换主体")').first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/smart-image-change-subject.png` });

  // 选择 单图复刻 卡片（含参考图上传）
  await page.locator('.si-skill-card:has-text("单图复刻")').first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/smart-image-replicate.png` });

  await browser.close();
})();
