/* 创建流程重构验证：平台→系列→类型→素材→店铺→店铺内商品（目录选择/手动输入ID，商品ID与店铺1V1）
   含单店铺×素材行粒度、行级取消/重新发布、详情摘要、种子回归 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');
const path = require('path');
const OUT = 'd:/PM.funion/screenshots';

const results = [];
const ok = (name, cond, extra) => { results.push({ name, pass: !!cond }); console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); };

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
  const vis = await page.locator('.subnav:has-text("素材发布")').isVisible().catch(() => false);
  if (!vis) { await page.click('.nav-parent:has-text("系列编码知识库")'); await page.waitForTimeout(500); }
  await page.click('.subnav:has-text("素材发布")');
  await page.waitForTimeout(600);
  await page.click('.mp-page .sg-actions button:has-text("创建素材发布任务")');
  await page.waitForSelector('.mp-cdr', { timeout: 8000 });
  await page.waitForTimeout(400);

  // A) 系列＋类型＋勾选2素材
  await page.click('.mp-cdr .mp-serinput');
  await page.waitForTimeout(300);
  await page.click('.mp-cdr .mp-serpanel .mp-seropt:has-text("XL-A100")');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .mp-dh-title');
  await page.waitForTimeout(200);
  await page.click('.mp-cdr .sg-field:has(> label:has-text("素材类型")) .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("搜推素材")');
  await page.waitForTimeout(300);
  const cards = page.locator('.mp-cdr .mp-pick-grid .mp-pick-card:not(.mp-pick-upload)');
  await cards.nth(0).click();
  await page.waitForTimeout(150);
  await cards.nth(1).click();
  await page.waitForTimeout(300);

  // B) 新流程结构：字段顺序＝平台/系列/类型/素材/店铺/商品；发布录入块已移除；未选店时商品区为提示
  const labels = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-cdr label')).map((l) => l.textContent.replace(/\*/g, '').trim()));
  ok('字段顺序＝平台→系列→类型→素材→店铺→商品', JSON.stringify(labels) === JSON.stringify(['发布平台', '系列编码', '素材类型', '商品剪辑视频', '发布店铺', '商品']), labels);
  const legacy = await page.evaluate(() => ({
    goodsRow: document.querySelectorAll('.mp-cdr .mp-cfg-goodsrow').length,
    matRow: document.querySelectorAll('.mp-cdr .mp-cfg-matrow').length,
    cfgLabel: Array.from(document.querySelectorAll('.mp-cdr label')).some((l) => l.textContent.includes('发布录入')),
  }));
  ok('发布录入块已移除（商品上移店铺之后）', legacy.goodsRow === 0 && legacy.matRow === 0 && !legacy.cfgLabel, legacy);
  const hint0 = await page.evaluate(() => document.querySelector('.mp-cdr .mp-goods-hint')?.textContent.trim() ?? '');
  ok('未选店时商品区提示先选店', hint0.includes('请先选择发布店铺'), hint0);

  // C) 选店弹窗单选回归
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForSelector('.mp-shopmodal', { timeout: 5000 });
  await page.waitForTimeout(300);
  const modal0 = await page.evaluate(() => ({
    head: document.querySelector('.mp-shopmodal .mv-src-head span')?.textContent.trim(),
    allRow: document.querySelectorAll('.mp-shopmodal .mv-shopall').length,
    radios: document.querySelectorAll('.mp-shopmodal input[type=radio]').length,
    checkboxes: document.querySelectorAll('.mp-shopmodal input[type=checkbox]').length,
  }));
  ok('弹窗标题单选', modal0.head === '选择发布店铺（单选）', modal0.head);
  ok('无全选行且为radio', modal0.allRow === 0 && modal0.radios === 4 && modal0.checkboxes === 0, modal0);
  await page.click('.mp-shopmodal .mv-shopitem:has-text("云朵礼遇")');
  await page.waitForTimeout(150);
  await page.click('.mp-shopmodal .mv-shopitem:has-text("优家日用百货店")');
  await page.waitForTimeout(150);
  const pick1 = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-shopmodal .mv-shopitem.on')).map((x) => x.textContent.trim()));
  ok('点选替换仅1家选中', pick1.length === 1 && pick1[0].includes('优家日用百货店'), pick1);
  await page.click('.mp-shopmodal .mv-shopitem:has-text("云朵礼遇")');
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'pub-single-shoppick.png') });
  await page.click('.mp-shopmodal .mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  const chips = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-cdr .mv-chips .mv-chip')).map((c) => c.textContent.trim()));
  ok('店铺芯片仅1家', chips.length === 1 && chips[0].includes('云朵礼遇'), chips);

  // C2) 店铺商品目录：仅当前店铺＋平台，含系列标签与状态
  const cat0 = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-cdr .mp-goods-item')).map((x) => ({
    id: x.querySelector('.id')?.textContent.replace('商品ID', '').trim(),
    series: x.querySelector('.mp-sertag')?.textContent.trim(),
    state: x.querySelector('.mp-goods-state')?.textContent.trim(),
    img: !!x.querySelector('.mp-goods-img')?.getAttribute('src'),
  })));
  ok('云朵礼遇目录3件且不含它店商品', cat0.length === 3
    && cat0.map((c) => c.id).sort().join(',') === '6720720107,6720880109,6720880110'
    && cat0.every((c) => c.series && c.state && c.img), cat0);
  await page.fill('.mp-cdr .mp-goods-search input', '880109');
  await page.waitForTimeout(250);
  const filteredN = await page.evaluate(() => document.querySelectorAll('.mp-cdr .mp-goods-item').length);
  ok('目录搜索按ID筛选', filteredN === 1, filteredN);
  await page.fill('.mp-cdr .mp-goods-search input', '');
  await page.waitForTimeout(250);
  await page.click('.mp-cdr .mp-goods-item:has-text("6720880109")');
  await page.waitForTimeout(200);
  const picked = await page.evaluate(() => ({
    on: document.querySelector('.mp-cdr .mp-goods-item.on .id')?.textContent.replace('商品ID', '').trim(),
    radio: document.querySelector('.mp-cdr .mp-goods-item.on input[type=radio]')?.checked === true,
    onCount: document.querySelectorAll('.mp-cdr .mp-goods-item.on').length,
  }));
  ok('目录点选单选落on', picked.on === '6720880109' && picked.radio && picked.onCount === 1, picked);
  await page.screenshot({ path: path.join(OUT, 'pub-goods-catalog.png') });

  // C3) 手动输入ID：与目录选择同步；它店商品拒绝（1V1）；未知ID绑定当前店
  await page.click('.mp-cdr .mp-gseg-btn:has-text("手动输入ID")');
  await page.waitForTimeout(200);
  const sync = await page.evaluate(() => ({
    val: document.querySelector('.mp-cdr .mp-goods-manual .sg-input')?.value,
    okHint: document.querySelector('.mp-cdr .mp-goods-ok')?.textContent.trim() ?? '',
  }));
  ok('切手动回显已选商品ID', sync.val === '6720880109' && sync.okHint.includes('已匹配店铺商品'), sync);
  await page.fill('.mp-cdr .mp-goods-manual .sg-input', '6720510209');
  await page.waitForTimeout(250);
  const err1 = await page.evaluate(() => document.querySelector('.mp-cdr .mp-goods-err')?.textContent.trim() ?? '');
  ok('它店商品ID拒绝并提示1V1', err1.includes('全球好物严选PU') && err1.includes('1V1'), err1);
  await page.click('.mp-cdr .mp-gseg-btn:has-text("选择店铺商品")');
  await page.waitForTimeout(200);
  const clearedPick = await page.evaluate(() => document.querySelectorAll('.mp-cdr .mp-goods-item.on').length);
  ok('拒绝后目录无选中', clearedPick === 0, clearedPick);
  await page.click('.mp-cdr .mp-gseg-btn:has-text("手动输入ID")');
  await page.waitForTimeout(200);
  const clearedManual = await page.evaluate(() => document.querySelector('.mp-cdr .mp-goods-manual .sg-input')?.value);
  ok('拒绝后手动输入清空', clearedManual === '', clearedManual);
  await page.fill('.mp-cdr .mp-goods-manual .sg-input', '66009901');
  await page.waitForTimeout(250);
  const note1 = await page.evaluate(() => document.querySelector('.mp-cdr .mp-goods-note')?.textContent.trim() ?? '');
  ok('未知ID绑定当前店铺提示', note1.includes('66009901') === false && note1.includes('云朵礼遇'), note1);

  // C4) 换店清空商品并重 scoped 目录；换回后重新录入
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForSelector('.mp-shopmodal', { timeout: 5000 });
  await page.click('.mp-shopmodal .mv-shopitem:has-text("优家日用百货店")');
  await page.waitForTimeout(150);
  await page.click('.mp-shopmodal .mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  const afterSwap = await page.evaluate(() => ({
    val: document.querySelector('.mp-cdr .mp-goods-manual .sg-input')?.value,
    note: document.querySelectorAll('.mp-cdr .mp-goods-note, .mp-cdr .mp-goods-ok, .mp-cdr .mp-goods-err').length,
  }));
  ok('换店清空已录商品', afterSwap.val === '' && afterSwap.note === 0, afterSwap);
  await page.click('.mp-cdr .mp-gseg-btn:has-text("选择店铺商品")');
  await page.waitForTimeout(200);
  const cat1 = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-cdr .mp-goods-item .id')).map((x) => x.textContent.replace('商品ID', '').trim()).sort());
  ok('优家目录重scoped为2件', cat1.join(',') === '6720510107,6720510110', cat1);
  await page.click('.mp-cdr .mv-chip-add');
  await page.waitForSelector('.mp-shopmodal', { timeout: 5000 });
  await page.click('.mp-shopmodal .mv-shopitem:has-text("云朵礼遇")');
  await page.waitForTimeout(150);
  await page.click('.mp-shopmodal .mv-src-foot .sg-btn.primary');
  await page.waitForTimeout(300);
  const cat2 = await page.evaluate(() => ({
    n: document.querySelectorAll('.mp-cdr .mp-goods-item').length,
    on: document.querySelectorAll('.mp-cdr .mp-goods-item.on').length,
  }));
  ok('换回云朵礼遇目录3件且无选中', cat2.n === 3 && cat2.on === 0, cat2);
  await page.click('.mp-cdr .mp-gseg-btn:has-text("手动输入ID")');
  await page.waitForTimeout(200);
  await page.fill('.mp-cdr .mp-goods-manual .sg-input', '66009901');
  await page.waitForTimeout(250);
  const note2 = await page.evaluate(() => document.querySelector('.mp-cdr .mp-goods-note')?.textContent.trim() ?? '');
  ok('重新录入绑定云朵礼遇', note2.includes('云朵礼遇'), note2);
  await page.screenshot({ path: path.join(OUT, 'pub-goods-manual.png') });
  await page.evaluate(() => { const b = document.querySelector('.mp-cdr .mp-drawer-body'); if (b) b.scrollTop = b.scrollHeight; });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'pub-single-form.png') });

  // D) 发布→列表行＝单店铺×素材，同批共用商品ID
  await page.click('.mp-cdr-foot .sg-btn.primary');
  await page.waitForTimeout(400);
  const newRows = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-page tbody tr'))
    .map((tr) => ({
      shop: tr.querySelector('.mp-shopname')?.textContent.trim(),
      goods: tr.querySelector('.mp-goodsid')?.textContent.trim(),
      status: tr.querySelector('.mp-state')?.textContent.trim(),
    }))
    .filter((r) => r.goods === '66009901'));
  ok('新任务2行（2素材）', newRows.length === 2, newRows);
  ok('同批同店同商品', newRows.every((r) => r.shop === '云朵礼遇'), newRows);

  // E) 行级取消/重新发布回归（单店铺下仍行级）
  const firstRow = page.locator('.mp-page tbody tr', { hasText: '66009901' }).first();
  await firstRow.locator('a:has-text("取消发布")').click();
  await page.waitForSelector('.mk-confirm-mask', { timeout: 5000 });
  await page.click('.mk-confirm-foot .sg-btn.danger');
  await page.waitForTimeout(300);
  const afterCancel = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-page tbody tr'))
    .filter((tr) => tr.querySelector('.mp-goodsid')?.textContent.trim() === '66009901')
    .map((tr) => tr.querySelector('.mp-state')?.textContent.trim()));
  ok('首行已取消且它行不受影响', afterCancel[0] === '已取消' && afterCancel[1] !== '已取消', afterCancel);
  await firstRow.locator('a:has-text("重新发布")').click();
  await page.waitForTimeout(300);
  const afterRe = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-page tbody tr'))
    .filter((tr) => tr.querySelector('.mp-goodsid')?.textContent.trim() === '66009901')
    .map((tr) => tr.querySelector('.mp-state')?.textContent.trim()));
  ok('重新发布落执行中', afterRe[0] === '执行中', afterRe);

  // F) 详情：商品ID摘要一次＋逐素材组单店行＋标题回显不重复商品ID
  await firstRow.locator('a:has-text("详情")').click();
  await page.waitForSelector('.mp-drawer-summary', { timeout: 5000 });
  await page.waitForTimeout(300);
  const detailState = await page.evaluate(() => {
    const drawers = Array.from(document.querySelectorAll('.mp-drawer')).filter((d) => d.textContent.includes('发布详情'));
    const d = drawers[drawers.length - 1];
    const summary = Array.from(d.querySelectorAll('.mp-drawer-summary')).map((s) => s.textContent).join(' | ');
    const groups = Array.from(d.querySelectorAll('.mp-dgroup'));
    return {
      goodsInSummary: (summary.match(/商品ID/g) || []).length,
      summaryHasGoods: summary.includes('66009901'),
      groups: groups.length,
      rowsPerGroup: groups.map((g) => g.querySelectorAll('.mp-drow').length),
      groupHeadGoods: groups.map((g) => (g.querySelector('.mp-dg-name')?.textContent.match(/商品ID/g) || []).length),
      titleLines: groups.map((g) => Array.from(g.querySelectorAll('.mp-dg-name small')).map((s) => s.textContent.trim()).filter((t) => t.startsWith('素材标题'))),
    };
  });
  ok('详情摘要商品ID仅一次', detailState.goodsInSummary === 1 && detailState.summaryHasGoods, detailState);
  ok('逐素材组2且单店行', detailState.groups === 2 && detailState.rowsPerGroup.every((n) => n === 1), detailState);
  ok('组头不重复商品ID', detailState.groupHeadGoods.every((n) => n === 0), detailState.groupHeadGoods);
  ok('搜推标题逐素材回显', detailState.titleLines.every((t) => t.length === 1), detailState.titleLines);
  await page.screenshot({ path: path.join(OUT, 'pub-single-detail.png') });
  await page.click('.mp-drawer-close');
  await page.waitForTimeout(300);

  // G) 种子回归：多店多商品旧批已迁移单店单商品
  await page.click('.mp-page .ib-page-size .bselect-trigger');
  await page.waitForTimeout(300);
  await page.click('.bselect-menu .bselect-opt:has-text("20条/页")');
  await page.waitForTimeout(400);
  const seedRows = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-page tbody tr'))
    .map((tr) => ({
      shop: tr.querySelector('.mp-shopname')?.textContent.trim(),
      goods: tr.querySelector('.mp-goodsid')?.textContent.trim(),
    })));
  const g880109 = seedRows.filter((r) => r.goods === '6720880109');
  const g510209 = seedRows.filter((r) => r.goods === '6720510209');
  ok('旧批880109三行同店（含今日-02批）', g880109.length === 3 && g880109.every((r) => r.shop === '云朵礼遇'), g880109);
  ok('旧批510209三行同店', g510209.length === 3 && g510209.every((r) => r.shop === '全球好物严选PU'), g510209);
  const multiShopGoods = await page.evaluate(() => {
    const byGoods = {};
    Array.from(document.querySelectorAll('.mp-page tbody tr')).forEach((tr) => {
      const g = tr.querySelector('.mp-goodsid')?.textContent.trim();
      const s = tr.querySelector('.mp-shopname')?.textContent.trim();
      (byGoods[g] = byGoods[g] || new Set()).add(s);
    });
    return Object.entries(byGoods).filter(([, set]) => set.size > 1).map(([g]) => g);
  });
  ok('无商品跨店（商品ID唯一）', multiShopGoods.length === 0, multiShopGoods);
  await page.screenshot({ path: path.join(OUT, 'pub-single-list.png') });

  ok('零控制台错误', errors.length === 0, errors.slice(0, 5));
  const failed = results.filter((r) => !r.pass);
  console.log('SUMMARY ' + (results.length - failed.length) + '/' + results.length + ' passed');
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });