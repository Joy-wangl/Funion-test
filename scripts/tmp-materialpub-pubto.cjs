const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const path = require('path');
const OUT = 'd:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'commit', timeout: 15000 });
  await page.waitForSelector('.nav-parent', { timeout: 30000 });
  await page.waitForTimeout(800);
  const ensureGroup = async () => {
    const vis = await page.locator('.subnav:has-text("系列编码素材库")').isVisible().catch(() => false);
    if (!vis) {
      await page.click('.nav-parent:has-text("系列编码知识库")');
      await page.waitForTimeout(500);
    }
  };
  await ensureGroup();
  await page.click('.subnav:has-text("系列编码素材库")');
  await page.waitForTimeout(800);

  // 打开 XL-A100 详情抽屉 → 视频素材 → 剪辑素材
  await page.click('tr:has-text("XL-A100") a:has-text("查看详情")');
  await page.waitForTimeout(500);
  await page.click('.cb-gseg-btn:has-text("视频素材")');
  await page.waitForTimeout(300);
  await page.click('.cb-ttab:has-text("剪辑素材")');
  await page.waitForTimeout(300);

  // 首卡⋮菜单：应含 发布到（查看/编辑/发布到/删除）
  const firstCard = page.locator('.cb-grid.is-edit .cb-card:not(.cb-upload)').first();
  const firstName = await firstCard.locator('.cb-card-name').textContent();
  await firstCard.hover();
  await firstCard.locator('.cb-more').click();
  await page.waitForTimeout(300);
  const menu = await page.evaluate(() => Array.from(document.querySelectorAll('.cb-morepop .add-pop-item')).map((i) => i.textContent));
  console.log('MENU_EDIT', JSON.stringify({ firstName, menu }));
  await page.screenshot({ path: path.join(OUT, 'materialpub-pubto-menu.png') });

  // 发布到 → 创建抽屉盖在素材库抽屉之上，系列/素材/兼容类型预选
  await page.click('.cb-morepop .add-pop-item:has-text("发布到")');
  await page.waitForTimeout(500);
  const preset = await page.evaluate(() => {
    const cdr = document.querySelector('.mp-cdr');
    const topEl = document.elementFromPoint(1100, 450);
    const selTexts = Array.from(cdr.querySelectorAll('.sg-field .bselect-text')).map((s) => s.textContent);
    return {
      drawerOpen: !!cdr,
      aboveCb: !!topEl?.closest('.mp-cdr'),
      cbStillOpen: !!document.querySelector('.cb-drawer'),
      seriesOn: cdr.querySelector('.mp-seriesitem.on .mp-seriescode')?.textContent,
      selects: selTexts,
      pick: cdr.querySelector('.mp-pickbox-t')?.textContent,
      cfgName: cdr.querySelector('.mp-cfg-name')?.textContent,
      titleVal: cdr.querySelectorAll('.mp-cfg-field input')[1]?.value ?? '',
    };
  });
  console.log('PRESET', JSON.stringify(preset));
  await page.screenshot({ path: path.join(OUT, 'materialpub-pubto-drawer.png') });

  // 选择弹窗应再盖在创建抽屉之上，且预勾素材命中
  await page.click('.mp-cdr .mp-pickbox');
  await page.waitForTimeout(400);
  const pick = await page.evaluate(() => ({
    above: !!document.elementFromPoint(720, 450)?.closest('.mp-pickhost'),
    onCards: document.querySelectorAll('.mp-pickhost .mp-pick-card.on').length,
  }));
  console.log('PICK_ABOVE', JSON.stringify(pick));
  await page.click('.mp-pickhost .modal-foot .sg-btn.primary');
  await page.waitForTimeout(300);

  // 补商品ID＋选店铺＋发布 → 创建抽屉关闭、素材库抽屉仍在
  await page.fill('.mp-cdr .mp-cfg-field input', '66001234');
  await page.click('.mp-cdr .msel-trigger');
  await page.waitForTimeout(300);
  await page.click('.msel-menu .msel-opt');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-drawer-head');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(600);
  const post = await page.evaluate(() => ({
    createGone: !document.querySelector('.mp-cdr'),
    cbStillOpen: !!document.querySelector('.cb-drawer'),
  }));
  console.log('POST_PUBLISH', JSON.stringify(post));
  await page.screenshot({ path: path.join(OUT, 'materialpub-pubto-after.png') });

  // 采集素材卡菜单不应有 发布到
  await page.click('.cb-ttab:has-text("采集素材")');
  await page.waitForTimeout(300);
  const colCard = page.locator('.cb-grid.is-edit .cb-card:not(.cb-upload)').first();
  await colCard.hover();
  await colCard.locator('.cb-more').click();
  await page.waitForTimeout(300);
  const menuCol = await page.evaluate(() => Array.from(document.querySelectorAll('.cb-morepop .add-pop-item')).map((i) => i.textContent));
  console.log('MENU_COLLECT', JSON.stringify(menuCol));
  await page.click('.cb-drawer-close');
  await page.waitForTimeout(300);

  // 素材发布页：新任务置顶；本页创建按钮仍空白起单
  await page.click('.subnav:has-text("素材发布")');
  await page.waitForTimeout(600);
  const list = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.mp-page .mp-table tbody tr')).map((tr) => Array.from(tr.children).slice(0, 4).map((td) => td.textContent?.trim()));
    const m = document.querySelector('.mp-page .ib-pageinfo')?.textContent?.match(/共 (\d+) 条/);
    return { total: m ? Number(m[1]) : -1, firstRow: rows[0] };
  });
  console.log('LIST', JSON.stringify(list));
  await page.click('.mp-page .mp-card-head .sg-btn.primary');
  await page.waitForTimeout(400);
  const blank = await page.evaluate(() => ({
    onCount: document.querySelectorAll('.mp-cdr .mp-seriesitem.on').length,
    pickPh: document.querySelector('.mp-cdr .mp-pickbox')?.classList.contains('ph'),
  }));
  console.log('BLANK_CREATE', JSON.stringify(blank));
  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})();