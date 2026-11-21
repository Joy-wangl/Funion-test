/* 客服工作台·商品标记面板：SKU卡精简验证（删预估发货成本行；卡片只留图+名；默认4个超出展开/收起）
   注：本页 Playwright raf/interval 轮询等待不可靠，改用一次性 evaluate 真 DOM click + 定时等待 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const wait = (ms) => page.waitForTimeout(ms);
  const click = (sel, text) => page.evaluate(([s, t]) => {
    const els = [...document.querySelectorAll(s)];
    const el = t ? els.find((e) => (e.textContent || '').includes(t)) : els[0];
    if (!el) throw new Error('click target missing: ' + s + ' / ' + t);
    el.click();
  }, [sel, text ?? null]);
  const setInput = (sel, val) => page.evaluate(([s, v]) => {
    const el = document.querySelector(s);
    if (!el) throw new Error('input missing: ' + s);
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [sel, val]);
  const skuSecText = () => page.evaluate(() => {
    const sec = [...document.querySelectorAll('.cwb-kb-sec')].find((s) => s.querySelector('.cwb-kb-sec-t')?.textContent.includes('SKU信息'));
    return sec ? sec.textContent : null;
  });

  await page.goto('http://127.0.0.1:5174/#cs-workbench', { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
  await wait(2000);
  await click('.cwb-entry-wrap', '商品·标记');
  await wait(800);

  ok(await page.locator('.cwb-sku-col, .cwb-sku-thumb').count() === 0, '左侧SKU缩略条已移除');

  // 默认4个（会话1·K001 种子6个SKU）
  const n = await page.locator('.cwb-sku-card').count();
  ok(n === 4, '默认直显4个SKU卡（实际' + n + '）');

  const cardInfo = await page.evaluate(() => {
    const cs = [...document.querySelectorAll('.cwb-sku-card')];
    return cs.map((c) => ({
      name: c.querySelector('.cwb-sku-card-name')?.textContent.trim(),
      imgOk: (c.querySelector('.cwb-sku-card-img')?.naturalWidth ?? 0) > 0,
      hasCost: !!c.querySelector('.cwb-sku-card-cost, .cwb-sku-card-inp, .cwb-sku-card-info'),
      childTags: [...c.children].map((x) => x.className.split(' ')[0]).sort().join(','),
      on: c.classList.contains('on'),
      sess: c.querySelector('.cwb-sku-card-sess')?.textContent.trim() ?? '',
      border: getComputedStyle(c).borderTopColor,
      bg: getComputedStyle(c).backgroundColor,
    }));
  });
  ok(cardInfo.every((c) => c.imgOk), '每卡SKU图片加载');
  ok(cardInfo.every((c) => !!c.name), '每卡SKU名称');
  ok(cardInfo.every((c) => !c.hasCost), '卡片无成本价元素');
  ok(cardInfo.every((c) => c.childTags === 'cwb-sku-card-img,cwb-sku-card-name' || c.childTags === 'cwb-sku-card-img,cwb-sku-card-name,cwb-sku-card-sess'), '卡片内容仅图+名（会话卡多一角标）');
  ok(cardInfo[0].on, '默认首SKU选中');
  ok(cardInfo.some((c) => c.sess === '会话' && c.name === '32码'), '会话角标挂32码卡');
  ok(cardInfo.filter((c) => c.sess === '会话').length === 1, '会话角标唯一');

  // 预估发货成本行删除；SKU区无成本价/栅格/编辑钮
  const secText = await skuSecText();
  ok(secText !== null && !secText.includes('预估发货成本'), 'SKU区预估发货成本行已删');
  ok(secText !== null && !secText.includes('成本价'), 'SKU区无成本价文案');
  ok(await page.evaluate(() => document.querySelector('.cwb-panel').textContent.includes('预估发货成本')) === false, '全面板无预估发货成本');
  ok(await page.evaluate(() => {
    const sec = [...document.querySelectorAll('.cwb-kb-sec')].find((s) => s.querySelector('.cwb-kb-sec-t')?.textContent.includes('SKU信息'));
    return !sec.querySelector('.cwb-base-grid') && !sec.querySelector('.cwb-edit');
  }), 'SKU区无栅格与行内编辑钮');

  // 展开条：剩余2个，点击展开6个，再点收起
  const moreText = await page.evaluate(() => document.querySelector('.cwb-sku-more')?.textContent.trim() ?? '');
  ok(moreText.includes('展开更多(2)'), '展开条文案=展开更多(2)（实际' + moreText + '）');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-sku-cards.png' });
  await click('.cwb-sku-more');
  await wait(700);
  const expanded = await page.evaluate(() => {
    const body = document.querySelector('.cwb-panel .cwb-body');
    const br = body.getBoundingClientRect();
    const cards = [...document.querySelectorAll('.cwb-sku-card')];
    const last = cards[cards.length - 1].getBoundingClientRect();
    const more = document.querySelector('.cwb-sku-more').getBoundingClientRect();
    return {
      n: cards.length,
      names: [...document.querySelectorAll('.cwb-sku-card-name')].map((e) => e.textContent.trim()),
      more: document.querySelector('.cwb-sku-more')?.textContent.trim() ?? '',
      open: document.querySelector('.cwb-sku-more')?.classList.contains('open'),
      overflow: body.scrollWidth - body.clientWidth,
      lastVisible: last.top >= br.top - 1 && last.bottom <= br.bottom + 1,
      moreVisible: more.top >= br.top - 1 && more.bottom <= br.bottom + 1,
    };
  });
  ok(expanded.n === 6, '展开后6个SKU卡');
  ok(expanded.names.includes('36码') && expanded.names.includes('37码'), '展开露出剩余36/37码');
  ok(expanded.more.includes('收起') && expanded.open, '展开条变收起＋箭头翻转态');
  ok(expanded.overflow <= 1, '展开态无横向溢出');
  ok(expanded.lastVisible && expanded.moreVisible, '展开自动滚入可视区（末卡+收起条可见）');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-sku-cards-expand.png' });
  await click('.cwb-sku-more');
  await wait(300);
  ok(await page.locator('.cwb-sku-card').count() === 4, '收起回到4个');

  // 颜色区分与溢出
  const orderBorder = await page.evaluate(() => {
    const el = document.querySelector('.cwb-prod-card.on');
    return el ? getComputedStyle(el).borderTopColor : null;
  });
  if (orderBorder) {
    ok(orderBorder === 'rgb(79, 124, 255)', '订单卡保持蓝色');
    ok(cardInfo[0].border === 'rgb(229, 159, 53)', 'SKU选中卡暖橙区分');
  }
  ok(cardInfo.every((c) => c.on || c.bg === 'rgb(253, 252, 248)'), 'SKU卡暖底色系');
  ok(await page.evaluate(() => { const b = document.querySelector('.cwb-panel .cwb-body'); return b.scrollWidth - b.clientWidth; }) <= 1, '默认态无横向溢出');

  // 切换SKU：选中移动、角标不动、编码chips联动（32码全量 vs 33码pick[0]）
  const chipsBefore = await page.evaluate(() => [...document.querySelectorAll('.cwb-code-chip')].map((c) => c.textContent.trim()).join('|'));
  await page.evaluate(() => document.querySelectorAll('.cwb-sku-card')[1].click());
  await wait(300);
  const afterSwitch = await page.evaluate(() => ({
    onIdx: [...document.querySelectorAll('.cwb-sku-card')].findIndex((c) => c.classList.contains('on')),
    sessIdx: [...document.querySelectorAll('.cwb-sku-card')].findIndex((c) => c.querySelector('.cwb-sku-card-sess')),
    chips: [...document.querySelectorAll('.cwb-code-chip')].map((c) => c.textContent.trim()).join('|'),
  }));
  ok(afterSwitch.onIdx === 1, '点击第二卡选中');
  ok(afterSwitch.sessIdx === 0, '会话角标不随选中移动');
  ok(afterSwitch.chips !== chipsBefore, '切SKU联动编码chips清单');

  // 键盘可达
  await page.evaluate(() => {
    const el = document.querySelectorAll('.cwb-sku-card')[0];
    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  await wait(300);
  ok(await page.evaluate(() => document.querySelectorAll('.cwb-sku-card')[0].classList.contains('on')), '回车选中SKU卡');

  // 展开后选第6个（37码）→ 收起选中保持（chips仍pick[0]单编码），再展开选中态可见
  await click('.cwb-sku-more');
  await wait(300);
  await page.evaluate(() => document.querySelectorAll('.cwb-sku-card')[5].click());
  await wait(300);
  const chips37 = await page.evaluate(() => [...document.querySelectorAll('.cwb-code-chip')].map((c) => c.textContent.trim()).join('|'));
  ok(await page.evaluate(() => document.querySelectorAll('.cwb-sku-card')[5].classList.contains('on')), '展开态选中37码');
  await click('.cwb-sku-more');
  await wait(300);
  ok(await page.evaluate(() => [...document.querySelectorAll('.cwb-code-chip')].map((c) => c.textContent.trim()).join('|')) === chips37, '收起后选中SKU保持');
  await click('.cwb-sku-more');
  await wait(300);
  ok(await page.evaluate(() => document.querySelectorAll('.cwb-sku-card')[5].classList.contains('on')), '再展开选中态可见');

  // 切会话重置展开态（会话4·K004仅2个SKU：无展开条）
  await page.evaluate(() => document.querySelectorAll('.csw-sess-card')[3].click());
  await wait(500);
  ok(await page.locator('.cwb-sku-card').count() === 2, '切会话后K004直显2个');
  ok(await page.locator('.cwb-sku-more').count() === 0, '不超4个无展开条');
  await page.evaluate(() => document.querySelectorAll('.csw-sess-card')[0].click());
  await wait(500);
  ok(await page.locator('.cwb-sku-card').count() === 4, '切回会话1重置为默认4个');
  ok(await page.locator('.cwb-sku-more').count() === 1, '展开条恢复');

  // 切订单内商品重置展开态
  await click('.cwb-sku-more');
  await wait(300);
  await page.evaluate(() => document.querySelectorAll('.cwb-prod-card')[1].click());
  await wait(400);
  ok(await page.locator('.cwb-sku-card').count() === 4, '切商品重置为默认4个');
  await page.evaluate(() => document.querySelectorAll('.cwb-prod-card')[0].click());
  await wait(400);

  // 模块头编辑＝仅基础信息编辑：SKU区无输入框；保存落档/取消回退
  await click('.cwb-kb-link', '编辑');
  await wait(300);
  ok(await page.evaluate(() => {
    const sec = [...document.querySelectorAll('.cwb-kb-sec')].find((s) => s.querySelector('.cwb-kb-sec-t')?.textContent.includes('SKU信息'));
    return sec.querySelectorAll('input').length === 0;
  }), '编辑态SKU区无输入框');
  ok(await page.locator('.cwb-base-inp').count() >= 1, '编辑态基础信息输入框');
  const firstVal = await page.evaluate(() => document.querySelector('.cwb-base-inp').value);
  await setInput('.cwb-base-inp', '9.99元');
  await wait(200);
  await click('.cwb-kb-foot-btn.primary', '保存');
  await wait(300);
  ok(await page.evaluate(() => document.querySelector('.cwb-base-cell .v')?.textContent.trim()) === '9.99元', '保存后基础信息落档');
  await click('.cwb-kb-link', '编辑');
  await wait(200);
  await setInput('.cwb-base-inp', '5.50元');
  await click('.cwb-kb-foot-btn.ghost', '取消');
  await wait(300);
  ok(await page.evaluate(() => document.querySelector('.cwb-base-cell .v')?.textContent.trim()) === '9.99元', '取消后基础信息回退');
  ok(firstVal !== '', '基础信息原值非空');

  // 其余区块不动
  ok(await page.locator('.cwb-code-chip').count() >= 1, '编码chips保留');
  for (const t of ['基础信息', '图片信息', '商品视频']) {
    ok(await page.evaluate((x) => [...document.querySelectorAll('.cwb-kb-sec-t')].some((e) => e.textContent.includes(x)), t) >= true, t + '区块保留');
  }
  ok(await page.locator('.cwb-prod-card').count() >= 1, '用户订单卡保留');

  await page.screenshot({ path: 'D:/PM.funion/screenshots/cs-sku-cards-final.png' });
  ok(errors.length === 0, '零控制台错误' + (errors.length ? '：' + errors.join(' | ') : ''));

  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });