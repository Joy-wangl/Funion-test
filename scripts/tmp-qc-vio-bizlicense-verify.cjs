const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const fs = require('fs');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
  page.setDefaultTimeout(45000);
  await page.goto('http://127.0.0.1:5173/#/qc-online', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);

  if (await page.locator('.top-tabs-item:has-text("品控-线上")').count()) {
    await page.click('.top-tabs-item:has-text("品控-线上")');
  } else {
    await page.click('.top-tabs-more');
    await page.waitForTimeout(300);
    await page.click('.top-tabs-pop-row:has-text("品控-线上")');
  }
  await page.waitForTimeout(1000);

  // Click 违规监控 (默认展开数据看板)
  await page.locator('.qc-nav-text:has-text("违规监控")').first().click();
  await page.waitForTimeout(2000);

  // Screenshot via CDP to avoid page.screenshot hang
  const client = await page.context().newCDPSession(page);
  const { data } = await client.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${OUT}/qc-vio-bizlicense-board.png`, Buffer.from(data, 'base64'));

  // Verify 营业执照异常 category card exists
  const card = page.locator('.qc-share-cards .flat-card.type-card:has(.k:has-text("营业执照异常"))');
  const count = await card.count();
  console.log('BIZ_LICENSE_CARD:', count);
  if (count === 0) {
    console.error('FAIL: 营业执照异常 category card not found');
    await browser.close();
    process.exit(1);
  }
  const label = (await card.locator('.k').innerText()).trim();
  const value = (await card.locator('.v').innerText()).trim();
  console.log(`CARD: ${label} = ${value}`);

  // Drill down and verify sub-items
  await card.click();
  await page.waitForTimeout(800);

  const subs = page.locator('.qc-share-cards .flat-card.type-card');
  const subN = await subs.count();
  console.log('SUB_CARDS:', subN);
  const subLabels = [];
  for (let i = 0; i < subN; i++) {
    const txt = (await subs.nth(i).locator('.k').innerText()).trim();
    subLabels.push(txt);
  }
  console.log('SUB_LABELS:', subLabels.join(', '));

  const hasLegal = subLabels.includes('法人变更');
  const hasSubject = subLabels.includes('主体关联');
  if (!hasLegal || !hasSubject) {
    console.error('FAIL: missing sub-items', { hasLegal, hasSubject });
    await browser.close();
    process.exit(1);
  }

  const { data: data2 } = await client.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${OUT}/qc-vio-bizlicense-subs.png`, Buffer.from(data2, 'base64'));

  console.log('PASS');
  await browser.close();
})();
