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

  await page.click('.top-tabs-item:has-text("客服工作台")');
  await page.waitForTimeout(800);

  const openBoard = async () => {
    if (await page.locator('.cwb-board').count() === 0) {
      await page.locator('.cwb-fab').first().click();
      await page.waitForTimeout(400);
    }
  };

  const pickSessionByName = async (name) => {
    if (await page.locator('.cwb-board').count() > 0) {
      await page.locator('.cwb-fold').first().click();
      await page.waitForTimeout(300);
    }
    await page.locator(`.csw-sess-card:has-text("${name}")`).first().click();
    await page.waitForTimeout(400);
    await openBoard();
  };

  const state = async () => ({
    tabs: await page.locator('.cwb-prod-source-tabs button').count(),
    tabLabels: await page.locator('.cwb-prod-source-tabs button').allTextContents(),
    activeTab: await page.locator('.cwb-prod-source-tabs button.on').innerText().catch(() => ''),
    cards: await page.locator('.cwb-prod-card').count(),
    cardNames: await page.locator('.cwb-prod-card-name').allTextContents(),
  });

  await pickSessionByName('人***');
  const s1 = await state();
  console.log('S1(人***):', JSON.stringify(s1));

  if (s1.tabs) {
    await page.locator('.cwb-prod-source-tabs button:has-text("浏览足迹")').click();
    await page.waitForTimeout(300);
    const s1b = await state();
    console.log('S1 browse:', JSON.stringify(s1b));
  }

  await pickSessionByName('蔡*喵');
  const s2 = await state();
  console.log('S2(蔡*喵):', JSON.stringify(s2));

  await pickSessionByName('刘***');
  const s5 = await state();
  console.log('S5(刘***):', JSON.stringify(s5));

  await pickSessionByName('******');
  const s7 = await state();
  console.log('S7(******):', JSON.stringify(s7));

  // final screenshot session 1 with tabs visible
  await pickSessionByName('人***');
  if (await page.locator('.cwb-prod-source-tabs button.on').innerText().catch(() => '') !== '用户订单') {
    await page.locator('.cwb-prod-source-tabs button:has-text("用户订单")').click();
    await page.waitForTimeout(300);
  }
  const client = await page.context().newCDPSession(page);
  const { data } = await client.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${OUT}/cs-prod-source-tabs.png`, Buffer.from(data, 'base64'));

  await browser.close();
})();
