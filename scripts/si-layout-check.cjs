/* 验证：智能作图 左会话右作品流布局 & 预览态尺寸 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.goto('http://127.0.0.1:5175', { waitUntil: 'commit', timeout: 20000 });
  await page.waitForTimeout(4000);
  await page.waitForTimeout(800);

  const rect = (sel) => page.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) };
  }, sel);

  console.log('gallery', await rect('.si-gallery-grid'), 'studio', await rect('.si-studio'), 'vh', 1000);
  await page.screenshot({ path: `${OUT}/screenshots/si-gallery.png` });

  await page.click('.si-work >> nth=1');
  await page.waitForTimeout(400);
  console.log('preview toolbar', await rect('.si-preview-toolbar'), 'workspace', await rect('.si-preview-workspace'), 'right', await rect('.si-right'));
  await page.screenshot({ path: `${OUT}/screenshots/si-preview.png` });
  await browser.close();
})();
