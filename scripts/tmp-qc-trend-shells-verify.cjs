const { chromium } = require('D:/PM.funion/.playwright/package/index.js');

const openTab = async (page, name) => {
  if (await page.locator(`.top-tabs-item:has-text("${name}")`).count()) {
    await page.click(`.top-tabs-item:has-text("${name}")`);
  } else {
    await page.click('.top-tabs-more');
    await page.waitForTimeout(300);
    await page.click(`.top-tabs-pop-row:has-text("${name}")`);
  }
  await page.waitForTimeout(1500);
};

const measure = async (page, tag) => {
  const r = await page.evaluate(() => {
    const svg = document.querySelector('.trend-svg');
    if (!svg) return null;
    const b = svg.getBoundingClientRect();
    return { w: Math.round(b.width), h: Math.round(b.height), ratio: +(b.height / b.width).toFixed(4) };
  });
  console.log(tag, JSON.stringify(r));
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 950 } });
  page.setDefaultTimeout(45000);
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);

  await openTab(page, '运维管理后台');
  await page.getByText('数据概览', { exact: true }).first().click();
  await page.waitForTimeout(1800);
  await measure(page, 'OFFLINE 数据概览');

  await openTab(page, '品控-线上');
  await page.getByText('评价数据', { exact: true }).first().click();
  await page.waitForTimeout(1800);
  await measure(page, 'ONLINE 评价数据');

  await browser.close();
})();
