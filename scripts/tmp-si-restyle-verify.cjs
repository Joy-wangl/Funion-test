const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const fs = require('fs');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1000 } });
  page.setDefaultTimeout(45000);
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);

  await page.click('.top-tabs-item:has-text("智能运营中心")');
  await page.waitForTimeout(800);
  await page.locator('.nav-text:has-text("系列编码知识库")').first().click();
  await page.waitForTimeout(500);
  await page.locator('.subnav:has-text("智能作图")').first().click();
  await page.waitForTimeout(1200);

  // 1) Initial state: skills inside left panel
  const skillsInLeft = await page.locator('.si-config .si-skill-card').count();
  const headerGone = await page.locator('.si-skill-header').count();
  console.log('SKILLS_IN_LEFT:', skillsInLeft, 'HEADER_GONE:', headerGone === 0);
  const client = await page.context().newCDPSession(page);
  const shot = async (name) => {
    const { data } = await client.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(`${OUT}/${name}`, Buffer.from(data, 'base64'));
  };
  await shot('si-layout-initial.png');

  // 2) Pick a product and generate a batch task
  await page.locator('.si-upload-btn:has-text("选择店铺商品")').first().click();
  await page.waitForTimeout(800);
  await page.locator('.as-pick-card').first().click();
  await page.waitForTimeout(300);
  await page.locator('.as-btn.primary').first().click().catch(() => {});
  await page.waitForTimeout(700);
  console.log('PRODUCT_PICKED:', await page.locator('.si-prod-card').count());
  // Expand scene & style panels and pick first options (allMaterials requires both)
  await page.locator('.si-prop-title.collapse:has-text("场景选择")').click();
  await page.waitForTimeout(300);
  await page.locator('.si-scene-pill').first().click();
  await page.waitForTimeout(200);
  await page.locator('.si-prop-title.collapse:has-text("出图风格")').click();
  await page.waitForTimeout(300);
  await page.locator('.si-style-card').first().click();
  await page.waitForTimeout(300);
  console.log('GEN_HINT:', (await page.locator('.si-gen-hint').innerText().catch(() => 'none')).trim());
  await page.locator('.si-gen-btn').click();
  await page.waitForTimeout(6000); // wait for task completion

  const tasks = await page.locator('.si-history .vs-rec').count();
  const dayHeads = await page.locator('.si-history .vs-group-t.date').count();
  console.log('TASK_CARDS:', tasks, 'DAY_HEADS:', dayHeads);
  const st = await page.evaluate(() => {
    const b = document.querySelector('.si-history-body');
    return b ? { top: b.scrollTop, h: b.scrollHeight, ch: b.clientHeight } : null;
  });
  console.log('BODY_SCROLL:', JSON.stringify(st));
  await page.evaluate(() => { const b = document.querySelector('.si-history-body'); if (b) b.scrollTop = 0; });
  await page.waitForTimeout(400);
  await shot('si-task-history.png');

  await browser.close();
})();
