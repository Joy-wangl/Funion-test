/* 蜜蜂智投侧栏悬浮二级路由验证：
   hover 一级轨展开浮层 / 移入浮层保持 / 脱离收起；浮层 absolute+z 高于右侧页面；
   右侧主区宽度与位移全程不变；分组展开、条目点击导航、rail 点击、深链、iframe 壳内同验 */
const { chromium } = require('d:/PM.funion/.playwright/package/index.js');

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name); } };
const PROTO = 'http://127.0.0.1:5174/%E8%9C%9C%E8%9C%82%E6%99%BA%E6%8A%95-%E5%8E%9F%E5%9E%8B.html';

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const wait = (ms) => page.waitForTimeout(ms);
  const rectOf = (sel) => page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }, sel);
  const flyState = () => page.evaluate(() => {
    const list = [...document.querySelectorAll('.ht-sider')].map((s) => ({
      id: s.id, display: getComputedStyle(s).display, pos: getComputedStyle(s).position, z: getComputedStyle(s).zIndex,
    }));
    const main = document.querySelector('.ht-main').getBoundingClientRect();
    const nav = document.querySelector('.ht-navwrap').getBoundingClientRect();
    return { list, main: { left: main.left, width: main.width }, navWidth: nav.width, overflow: document.documentElement.scrollWidth > window.innerWidth };
  });
  const moveTo = async (sel) => { const r = await rectOf(sel); await page.mouse.move(r.left + r.width / 2, r.top + r.height / 2); };

  await page.goto(PROTO, { waitUntil: 'networkidle', timeout: 60000 });
  await wait(600);

  // 初始：无浮层、主区全宽、默认短视频
  const s0 = await flyState();
  ok(s0.list.every((x) => x.display === 'none'), '初始五个二级栏全部隐藏');
  ok(s0.navWidth === 76, '导航占位仅图标轨76px（实际' + s0.navWidth + '）');
  ok(!s0.overflow, '初始无横向溢出');
  const baseMain = s0.main;
  const railActive0 = await page.evaluate(() => document.querySelector('#railNav .rail-item.active')?.getAttribute('data-tab'));
  ok(railActive0 === 'short-video', '默认落短视频');

  // hover 商品卡 → 浮层出现且盖在主区之上，主区不动
  await moveTo('#railNav .rail-item[data-tab="product-card"]');
  await wait(300);
  const s1 = await flyState();
  const pc = s1.list.find((x) => x.id === 'sider-product-card');
  ok(pc.display === 'flex', 'hover商品卡展开其二级浮层');
  ok(pc.pos === 'absolute' && pc.z === '90', '浮层脱离文档流absolute+z90');
  ok(s1.list.filter((x) => x.display !== 'none').length === 1, '仅当前hover项浮层可见');
  const flyR = await rectOf('#sider-product-card');
  const railR = await rectOf('#railNav');
  ok(Math.abs(flyR.left - railR.right) < 2, '浮层紧贴图标轨右缘（' + flyR.left + ' vs ' + railR.right + '）');
  ok(flyR.right > baseMain.left + 40, '浮层横向覆盖右侧页面区域');
  ok(Math.abs(s1.main.left - baseMain.left) < 1 && Math.abs(s1.main.width - baseMain.width) < 1, '展开后主区位置与宽度不变');
  ok(s1.navWidth === 76, '展开后导航占位仍76px');
  const hit = await page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    return !!el && !!el.closest('#sider-product-card');
  }, [baseMain.left + 40, flyR.top + 120]);
  ok(hit, '主区上方命中浮层（层级高于右侧页面）');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/bee-sider-fly-pc.png' });

  // 移入浮层 → 保持展开（grace 取消）
  await page.mouse.move(flyR.left + 100, flyR.top + 120);
  await wait(300);
  ok((await flyState()).list.find((x) => x.id === 'sider-product-card').display === 'flex', '鼠标移入浮层后保持展开');

  // 浮层内：分组展开 + 条目点击导航，浮层不关
  await page.evaluate(() => {
    const g = [...document.querySelectorAll('#sider-product-card .s-group')].find((e) => e.textContent.includes('数据报表'));
    g.click();
  });
  await wait(150);
  const grpOpen = await page.evaluate(() => {
    const g = [...document.querySelectorAll('#sider-product-card .s-group')].find((e) => e.textContent.includes('数据报表'));
    return g.classList.contains('expanded') && g.nextElementSibling.classList.contains('show');
  });
  ok(grpOpen, '浮层内分组可展开');
  await page.evaluate(() => document.querySelector('#sider-product-card [data-page="pc-report-finance"]').click());
  await wait(250);
  const nav1 = await page.evaluate(() => ({
    view: !!document.querySelector('.ht-main [data-view].show') && document.querySelector('.ht-main [data-view].show').getAttribute('data-view').split(/\s+/).includes('pc-report-finance'),
    entry: document.querySelector('#sider-product-card [data-page="pc-report-finance"]').classList.contains('active'),
    rail: document.querySelector('#railNav .rail-item.active')?.getAttribute('data-tab'),
    fly: getComputedStyle(document.getElementById('sider-product-card')).display,
  }));
  ok(nav1.view, '点击条目切换到财务报表页');
  ok(nav1.entry && nav1.rail === 'product-card', '条目与一级轨选中态正确');
  ok(nav1.fly === 'flex', '点击后鼠标仍在浮层内→不收起');

  // 脱离浮层 → 收起，主区仍不动
  await page.mouse.move(1200, 500);
  await wait(400);
  const s2 = await flyState();
  ok(s2.list.every((x) => x.display === 'none'), '鼠标脱离后浮层收起');
  ok(Math.abs(s2.main.left - baseMain.left) < 1 && Math.abs(s2.main.width - baseMain.width) < 1, '收起后主区位置与宽度不变');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/bee-sider-fly-away.png' });

  // 短视频浮层：全部分组展开后可内滚
  await moveTo('#railNav .rail-item[data-tab="short-video"]');
  await wait(300);
  await page.evaluate(() => {
    document.querySelectorAll('#sider-short-video .s-group').forEach((g) => {
      const sub = g.nextElementSibling;
      if (sub && sub.classList.contains('s-sub') && !sub.classList.contains('show')) g.click();
    });
  });
  await wait(200);
  const sv = await page.evaluate(() => {
    const s = document.getElementById('sider-short-video');
    const r = s.getBoundingClientRect();
    return { display: getComputedStyle(s).display, scrollable: s.scrollHeight > s.clientHeight, maxH: getComputedStyle(s).maxHeight, bottom: r.bottom, vh: window.innerHeight };
  });
  ok(sv.display === 'flex' && sv.scrollable, '短视频浮层全展开后内部可滚动');
  ok(sv.bottom <= sv.vh, '浮层不超出视口底部');
  const mainWhileSv = (await flyState()).main;
  ok(Math.abs(mainWhileSv.width - baseMain.width) < 1, '短视频浮层展开主区仍不压缩');
  await page.screenshot({ path: 'D:/PM.funion/screenshots/bee-sider-fly-sv.png' });

  // 首页短浮层 + 轨间切换
  await moveTo('#railNav .rail-item[data-tab="home"]');
  await wait(300);
  const s3 = await flyState();
  ok(s3.list.find((x) => x.id === 'sider-home').display === 'flex' && s3.list.find((x) => x.id === 'sider-short-video').display === 'none', '轨间悬浮切换浮层');
  await page.mouse.move(1200, 500);
  await wait(400);
  ok((await flyState()).list.every((x) => x.display === 'none'), '首页浮层脱离后收起');

  // rail 点击：导航语义保留，点击同时展开浮层
  await page.click('#railNav .rail-item[data-tab="shop"]');
  await wait(300);
  const s4 = await page.evaluate(() => ({
    view: document.querySelector('.ht-main [data-view].show')?.getAttribute('data-view'),
    rail: document.querySelector('#railNav .rail-item.active')?.getAttribute('data-tab'),
    fly: getComputedStyle(document.getElementById('sider-shop')).display,
  }));
  ok(s4.view === 'shop' && s4.rail === 'shop', '点击小店切换到小店页');
  ok(s4.fly === 'flex', '点击后展开小店浮层');
  await page.mouse.move(1200, 500);
  await wait(400);

  // 深链直落：无浮层、主区全宽
  const page2 = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors2 = [];
  page2.on('console', (m) => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errors2.push(m.text()); });
  page2.on('pageerror', (e) => errors2.push(String(e)));
  await page2.goto(PROTO + '#product-card/pc-material', { waitUntil: 'networkidle', timeout: 60000 });
  await page2.waitForTimeout(600);
  const deep = await page2.evaluate(() => ({
    view: document.querySelector('.ht-main [data-view].show')?.getAttribute('data-view').split(/\s+/),
    rail: document.querySelector('#railNav .rail-item.active')?.getAttribute('data-tab'),
    anyFly: [...document.querySelectorAll('.ht-sider')].some((s) => getComputedStyle(s).display !== 'none'),
    mainW: document.querySelector('.ht-main').getBoundingClientRect().width,
  }));
  ok(deep.view.includes('pc-material') && deep.rail === 'product-card', '深链直落商品卡素材数据');
  ok(!deep.anyFly, '深链加载无浮层');
  ok(Math.abs(deep.mainW - baseMain.width) < 1, '深链主区宽度与悬浮态一致（无压缩差）');

  // App 壳 iframe 内同验（无头下壳应用模块流式加载期间 iframe 导航偶发延迟，必要时重设 src 触发）
  await page2.goto('http://127.0.0.1:5174/#beezhitou', { waitUntil: 'networkidle', timeout: 60000 });
  const findFrame = () => page2.frames().find((f) => /%E8%9C%9C%E8%9C%82|蜜蜂智投/.test(f.url()));
  let frame = null;
  for (let i = 0; i < 20 && !frame; i++) {
    await page2.waitForTimeout(500);
    frame = findFrame();
  }
  if (!frame) {
    await page2.evaluate(() => {
      const f = document.querySelector('.bee-frame');
      if (f) f.src = '/%E8%9C%9C%E8%9C%82%E6%99%BA%E6%8A%95-%E5%8E%9F%E5%9E%8B.html';
    });
    for (let i = 0; i < 20 && !frame; i++) {
      await page2.waitForTimeout(500);
      frame = findFrame();
    }
  }
  ok(!!frame, 'App壳内蜜蜂智投iframe已加载');
  if (frame) {
    const ifR = await page2.evaluate(() => {
      const r = document.querySelector('.bee-frame').getBoundingClientRect();
      return { left: r.left, top: r.top };
    });
    const itemR = await frame.evaluate(() => {
      const r = document.querySelector('#railNav .rail-item[data-tab="product-card"]').getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    await page2.mouse.move(ifR.left + itemR.left + itemR.width / 2, ifR.top + itemR.top + itemR.height / 2);
    await page2.waitForTimeout(350);
    const emb = await frame.evaluate(() => {
      const s = document.getElementById('sider-product-card');
      const main = document.querySelector('.ht-main').getBoundingClientRect();
      return { fly: getComputedStyle(s).display, mainW: main.width, navW: document.querySelector('.ht-navwrap').getBoundingClientRect().width };
    });
    ok(emb.fly === 'flex', 'iframe内hover展开浮层');
    ok(emb.navW === 76, 'iframe内导航占位76px不压缩');
    await page2.screenshot({ path: 'D:/PM.funion/screenshots/bee-sider-fly-embed.png' });
    await page2.mouse.move(ifR.left + 900, ifR.top + 500);
    await page2.waitForTimeout(400);
    const emb2 = await frame.evaluate(() => [...document.querySelectorAll('.ht-sider')].every((s) => getComputedStyle(s).display === 'none'));
    ok(emb2, 'iframe内脱离后收起');
  }

  ok(errors.length === 0, '原型页零控制台错误' + (errors.length ? '：' + errors.join(' | ').slice(0, 300) : ''));
  ok(errors2.length === 0, '深链/壳页零控制台错误' + (errors2.length ? '：' + errors2.join(' | ').slice(0, 300) : ''));

  console.log('----');
  console.log('PASS=' + pass + ' FAIL=' + fail);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(2); });