const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const fs = require('fs');
const path = require('path');
const OUT = 'd:/PM.funion/screenshots';
const DEMO = 'd:/PM.funion/scripts/tmp-upload-demo.mp4';

const results = [];
const ok = (name, cond, extra) => { results.push({ name, pass: !!cond, extra }); console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + (extra ? ' ' + JSON.stringify(extra) : '')); };

(async () => {
  fs.writeFileSync(DEMO, Buffer.alloc(2048, 7));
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
  const vis = await page.locator('.subnav:has-text("系列编码素材库")').isVisible().catch(() => false);
  if (!vis) { await page.click('.nav-parent:has-text("系列编码知识库")'); await page.waitForTimeout(500); }
  await page.click('.subnav:has-text("系列编码素材库")');
  await page.waitForSelector('.cb-lib-table', { timeout: 10000 });
  await page.waitForTimeout(400);

  // A) 列表列头改名
  const heads = await page.evaluate(() => Array.from(document.querySelectorAll('.cb-lib-table thead th')).map((t) => t.textContent.trim()));
  ok('列表列头含 商品素材/剪辑成片', heads.includes('商品素材') && heads.includes('剪辑成片'), heads);
  ok('列表无旧称', !heads.some((h) => h.includes('采集素材') || h.includes('剪辑素材')));
  const rowA100 = await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('.cb-lib-table tbody tr')).find((r) => r.textContent.includes('XL-A100'));
    return tr ? Array.from(tr.querySelectorAll('td')).map((t) => t.textContent.trim()) : null;
  });
  ok('XL-A100 行计数（商品素材2/剪辑成片4）', rowA100 && rowA100[3] === '2' && rowA100[4] === '4', rowA100);

  // B) 打开抽屉 → 视频素材组 tab 改名
  await page.click('.cb-code:has-text("XL-A100")');
  await page.waitForSelector('.cb-drawer', { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.click('.cb-gseg-btn:has-text("视频素材")');
  await page.waitForTimeout(300);
  const tabs = await page.evaluate(() => Array.from(document.querySelectorAll('.cb-ttab')).map((t) => t.textContent.trim()));
  ok('视频素材组tab=[商品素材,剪辑成片]', JSON.stringify(tabs) === JSON.stringify(['商品素材', '剪辑成片']), tabs);

  // C) 商品素材 tab：TOP 区块＋来源标签＋上传槽
  const goodsState = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.cb-grid.is-edit .cb-card:not(.cb-upload)'));
    return {
      secT: document.querySelector('.cb-sec-t')?.textContent.trim(),
      count: cards.length,
      names: cards.map((c) => c.querySelector('.cb-card-name')?.textContent.trim()),
      tags: cards.map((c) => Array.from(c.querySelectorAll('.cb-card-tags .cb-tag')).map((t) => t.textContent.trim())),
      uploadLabel: document.querySelector('.cb-upload .t')?.textContent.trim(),
      moreBtns: document.querySelectorAll('.cb-grid.is-edit .cb-card:not(.cb-upload) .cb-more').length,
    };
  });
  ok('商品素材区块标题', goodsState.secT && goodsState.secT.startsWith('商品素材 · TOP'), goodsState.secT);
  ok('商品素材种子2张且名称无前缀', goodsState.count === 2 && goodsState.names.every((n) => !n.includes('·')), goodsState.names);
  ok('种子卡标签=采集素材', goodsState.tags.every((t) => t.length === 1 && t[0] === '采集素材'), goodsState.tags);
  ok('上传槽=上传商品素材', goodsState.uploadLabel === '上传商品素材', goodsState.uploadLabel);
  ok('商品素材卡有⋮入口', goodsState.moreBtns === 2, goodsState.moreBtns);
  await page.screenshot({ path: path.join(OUT, 'cb-rename-goods-tab.png') });

  // D) 商品素材上传：弹窗无可用渠道；保存后新卡标签=手动上传
  await page.click('.cb-upload');
  await page.waitForSelector('.cb-edit-host .modal', { timeout: 8000 });
  await page.waitForTimeout(300);
  const upModal = await page.evaluate(() => ({
    title: document.querySelector('.cb-edit-host .m-title')?.textContent.trim(),
    hasChannels: !!Array.from(document.querySelectorAll('.cb-edit-host .cb-edit-label')).find((l) => l.textContent.includes('可用渠道')),
  }));
  ok('上传弹窗标题=上传商品素材', upModal.title === '上传商品素材', upModal.title);
  ok('商品素材上传无可用渠道字段', !upModal.hasChannels);
  await page.setInputFiles('.cb-edit-host input[type=file]', DEMO);
  await page.waitForTimeout(300);
  await page.fill('.cb-edit-host .cb-edit-name', '手动上传验证片');
  await page.screenshot({ path: path.join(OUT, 'cb-rename-goods-upload-modal.png') });
  await page.click('.cb-edit-host .cb-edit-foot .sg-btn.primary');
  await page.waitForTimeout(500);
  const afterUp = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.cb-grid.is-edit .cb-card:not(.cb-upload)'));
    const last = cards[cards.length - 1];
    return {
      count: cards.length,
      lastName: last?.querySelector('.cb-card-name')?.textContent.trim(),
      lastTags: Array.from(last?.querySelectorAll('.cb-card-tags .cb-tag') ?? []).map((t) => t.textContent.trim()),
      toast: document.querySelector('.toast-wrap .toast')?.textContent.trim(),
      modalGone: !document.querySelector('.cb-edit-host .modal'),
    };
  });
  ok('上传后3张卡', afterUp.count === 3, afterUp.count);
  ok('新卡名=手动上传验证片', afterUp.lastName === '手动上传验证片', afterUp.lastName);
  ok('新卡标签=手动上传', JSON.stringify(afterUp.lastTags) === JSON.stringify(['手动上传']), afterUp.lastTags);
  ok('上传toast', afterUp.toast && afterUp.toast.includes('已上传商品素材'), afterUp.toast);
  ok('弹窗已关闭', afterUp.modalGone);
  await page.screenshot({ path: path.join(OUT, 'cb-rename-goods-uploaded.png') });

  // E) 剪辑成片 tab：名称无前缀＋渠道标签＋上传槽；上传含可用渠道且可选
  await page.click('.cb-ttab:has-text("剪辑成片")');
  await page.waitForTimeout(300);
  const clipState = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.cb-grid.is-edit .cb-card:not(.cb-upload)'));
    return {
      secT: document.querySelector('.cb-sec-t')?.textContent.trim(),
      count: cards.length,
      names: cards.map((c) => c.querySelector('.cb-card-name')?.textContent.trim()),
      tags: cards.map((c) => Array.from(c.querySelectorAll('.cb-card-tags .cb-tag')).map((t) => t.textContent.trim())),
      uploadLabel: document.querySelector('.cb-upload .t')?.textContent.trim(),
    };
  });
  ok('剪辑成片区4张', clipState.count === 4, clipState.names);
  ok('剪辑成片名称无前缀', clipState.names.every((n) => !n.startsWith('剪辑素材') && !n.startsWith('剪辑成片')), clipState.names);
  ok('剪辑成片卡带渠道标签', clipState.tags.every((t) => t.length > 0), clipState.tags);
  ok('上传槽=上传剪辑成片', clipState.uploadLabel === '上传剪辑成片', clipState.uploadLabel);
  await page.screenshot({ path: path.join(OUT, 'cb-rename-clip-tab.png') });

  await page.click('.cb-upload');
  await page.waitForSelector('.cb-edit-host .modal', { timeout: 8000 });
  await page.waitForTimeout(300);
  const clipModal = await page.evaluate(() => ({
    title: document.querySelector('.cb-edit-host .m-title')?.textContent.trim(),
    hasChannels: !!Array.from(document.querySelectorAll('.cb-edit-host .cb-edit-label')).find((l) => l.textContent.includes('可用渠道')),
  }));
  ok('剪辑成片上传弹窗标题', clipModal.title === '上传剪辑成片', clipModal.title);
  ok('剪辑成片上传含可用渠道', clipModal.hasChannels);
  await page.click('.cb-edit-host .msel-trigger');
  await page.waitForTimeout(300);
  await page.click('.msel-menu .msel-opt:has-text("淘宝·搜推素材")');
  await page.waitForTimeout(200);
  await page.click('.cb-edit-host .m-title');
  await page.waitForTimeout(200);
  await page.setInputFiles('.cb-edit-host input[type=file]', DEMO);
  await page.waitForTimeout(300);
  await page.fill('.cb-edit-host .cb-edit-name', '上传成片验证');
  await page.click('.cb-edit-host .cb-edit-foot .sg-btn.primary');
  await page.waitForTimeout(500);
  const afterClip = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.cb-grid.is-edit .cb-card:not(.cb-upload)'));
    const last = cards[cards.length - 1];
    return {
      count: cards.length,
      lastName: last?.querySelector('.cb-card-name')?.textContent.trim(),
      lastTags: Array.from(last?.querySelectorAll('.cb-card-tags .cb-tag') ?? []).map((t) => t.textContent.trim()),
      toast: document.querySelector('.toast-wrap .toast')?.textContent.trim(),
    };
  });
  ok('剪辑成片上传后5张', afterClip.count === 5, afterClip.count);
  ok('新成片渠道标签=淘宝·搜推素材', JSON.stringify(afterClip.lastTags) === JSON.stringify(['淘宝·搜推素材']), afterClip.lastTags);
  ok('成片上传toast', afterClip.toast && afterClip.toast.includes('已上传剪辑成片'), afterClip.toast);

  // F) 发布到回归：⋮→发布到 → 创建抽屉预选系列/素材，内联网格仍出片
  await page.hover('.cb-grid.is-edit .cb-card:not(.cb-upload)');
  await page.waitForTimeout(200);
  await page.click('.cb-grid.is-edit .cb-card:not(.cb-upload) .cb-more');
  await page.waitForSelector('.cb-morepop', { timeout: 5000 });
  await page.waitForTimeout(200);
  const popItems = await page.evaluate(() => Array.from(document.querySelectorAll('.cb-morepop .add-pop-item')).map((i) => i.textContent.trim()));
  ok('视频卡⋮含发布到', popItems.includes('发布到'), popItems);
  await page.click('.cb-morepop .add-pop-item:has-text("发布到")');
  await page.waitForSelector('.mp-cdr', { timeout: 8000 });
  await page.waitForTimeout(600);
  const pubState = await page.evaluate(() => {
    const grid = document.querySelector('.mp-cdr .mp-pick-grid');
    const cards = grid ? Array.from(grid.querySelectorAll('.mp-pick-card:not(.mp-pick-upload)')) : [];
    return {
      seriesVal: Array.from(document.querySelectorAll('.mp-cdr .mp-serchip')).map((c) => c.textContent.trim()).join(','),
      gridCards: cards.length,
      onCards: cards.filter((c) => c.classList.contains('on')).length,
      uploadLabel: grid?.querySelector('.mp-pick-upload .t')?.textContent.trim(),
      names: cards.map((c) => c.querySelector('.mp-pick-name')?.textContent.trim()),
    };
  });
  ok('发布抽屉预选XL-A100', String(pubState.seriesVal).includes('XL-A100'), pubState.seriesVal);
  ok('内联网格有成片且预选中', pubState.gridCards >= 1 && pubState.onCards >= 1, pubState);
  ok('发布页上传槽=上传剪辑成片', pubState.uploadLabel === '上传剪辑成片', pubState.uploadLabel);
  await page.screenshot({ path: path.join(OUT, 'cb-rename-publish-preset.png') });

  // 收尾：取消创建抽屉 → 关素材库抽屉
  await page.click('.mp-cdr-foot .sg-btn:not(.primary)');
  await page.waitForTimeout(400);
  await page.click('.cb-drawer-close');
  await page.waitForTimeout(300);

  ok('零控制台错误', errors.length === 0, errors.slice(0, 5));
  const failed = results.filter((r) => !r.pass);
  console.log('SUMMARY ' + (results.length - failed.length) + '/' + results.length + ' passed');
  await browser.close();
  fs.unlinkSync(DEMO);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); try { fs.unlinkSync(DEMO); } catch (_) {} process.exit(2); });