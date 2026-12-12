/* 冒烟：分配成员向导 步骤2 已选成员标签样式 + 内容驱动高度（无死空白） */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1000);
  const tab = page.locator('.top-tabs-item:has-text("智能运营中心")');
  if (await tab.count()) { await tab.first().click(); await page.waitForTimeout(600); }
  await page.locator('.nav-text', { hasText: '设置' }).first().click();
  await page.waitForTimeout(400);
  await page.locator('.subnav-wrap.show .subnav', { hasText: '成员管理v2' }).first().click();
  await page.waitForTimeout(600);

  const measure = () => page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const modal = vis('.mv2-am-host .modal')[0];
    const body = vis('.mv2-am-host .modal-body')[0];
    const step2 = vis('.am-step2')[0];
    const panel = vis('.og-bind-panel')[0];
    const chips = vis('.am-sum-cell').map((c) => {
      const cs = getComputedStyle(c);
      const nm = c.querySelector('.nm');
      const ns = getComputedStyle(nm);
      return { text: c.textContent.trim(), w: Math.round(c.getBoundingClientRect().width), h: Math.round(c.getBoundingClientRect().height), bg: cs.backgroundColor, radius: cs.borderRadius, nmColor: ns.color, nmFw: ns.fontWeight, nmFs: ns.fontSize };
    });
    return {
      modalH: modal ? Math.round(modal.getBoundingClientRect().height) : -1,
      bodyH: body ? Math.round(body.getBoundingClientRect().height) : -1,
      step2H: step2 ? Math.round(step2.getBoundingClientRect().height) : -1,
      step2ScrollH: step2 ? step2.scrollHeight : -1,
      panelBottomGap: step2 && panel ? Math.round(step2.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom) : -1,
      chips,
    };
  });

  // 选两人 → 步骤2
  await page.locator('.mv2-btn.primary', { hasText: '添加成员' }).first().click();
  await page.waitForTimeout(400);
  for (const name of ['万俊', '于文杰']) {
    await page.locator('.mtr-search input').fill(name);
    await page.waitForTimeout(300);
    await page.locator('.mtr-row', { hasText: name }).first().click();
    await page.waitForTimeout(200);
  }
  await page.locator('.modal-foot .btn.primary', { hasText: '下一步' }).click();
  await page.waitForTimeout(400);
  console.log('步骤2(两人) =', JSON.stringify(await measure()));
  await page.screenshot({ path: OUT + '/permv2-am-step2.png' });

  // 移除一个标签仍可用
  await page.locator('.am-sum-cell .x').first().click();
  await page.waitForTimeout(200);
  const afterRm = await page.evaluate(() => [...document.querySelectorAll('.am-sum-cell')].filter((e) => e.offsetParent !== null).map((c) => c.textContent.trim()));
  console.log('移除后标签 =', JSON.stringify(afterRm));

  // 步骤1 / 步骤3 高度保持 520 不受影响
  await page.locator('.modal-foot .btn', { hasText: '上一步' }).click();
  await page.waitForTimeout(300);
  const s1 = await page.evaluate(() => { const e = [...document.querySelectorAll('.member-transfer')].filter((x) => x.offsetParent !== null)[0]; return e ? Math.round(e.getBoundingClientRect().height) : -1; });
  await page.locator('.mtr-search input').fill('万俊');
  await page.waitForTimeout(300);
  await page.locator('.mtr-row', { hasText: '万俊' }).first().click();
  await page.waitForTimeout(200);
  await page.locator('.modal-foot .btn.primary', { hasText: '下一步' }).click();
  await page.waitForTimeout(300);
  await page.locator('.am-seg-btn', { hasText: '客服' }).first().click();
  await page.waitForTimeout(200);
  await page.locator('.am-seg-btn', { hasText: '客服主管' }).first().click();
  await page.waitForTimeout(200);
  await page.locator('.modal-foot .btn.primary', { hasText: '下一步' }).click();
  await page.waitForTimeout(400);
  const s3 = await page.evaluate(() => { const e = [...document.querySelectorAll('.am-step3')].filter((x) => x.offsetParent !== null)[0]; return e ? Math.round(e.getBoundingClientRect().height) : -1; });
  console.log('步骤1/3 高度 =', JSON.stringify({ s1, s3 }));
  await page.screenshot({ path: OUT + '/permv2-am-step3.png' });
  console.log('ERRORS:', errors.length ? errors.slice(0, 8) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });