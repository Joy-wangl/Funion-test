/* 冒烟：设置·权限管理 重构为 成员管理v2 + 岗位管理（含权限矩阵）渲染与关键交互 */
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

  // 打开 设置 分组
  await page.locator('.nav-text', { hasText: '设置' }).first().click();
  await page.waitForTimeout(400);
  const subNames = await page.locator('.subnav-wrap.show .subnav').allInnerTexts();
  console.log('设置子项 =', JSON.stringify(subNames));

  // 成员管理v2
  await page.locator('.subnav-wrap.show .subnav', { hasText: '成员管理v2' }).first().click();
  await page.waitForTimeout(600);
  const collapsedNodes = await page.locator('.mv2-dnode:visible').count();
  console.log('默认折叠节点数 =', collapsedNodes);
  await page.locator('.mv2-dcaret').first().click();
  await page.waitForTimeout(300);
  const mv2 = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return {
      deptNodes: vis('.mv2-dnode').length,
      itCount: vis('.mv2-dnode').find((e) => e.textContent.includes('IT部'))?.textContent.trim(),
      ywCount: vis('.mv2-dnode').find((e) => e.textContent.includes('运维部'))?.textContent.trim(),
      rows: vis('.mv2-tbl tbody tr').length,
      foot: vis('.mv2-foot')[0]?.textContent.trim(),
      firstRow: vis('.mv2-tbl tbody tr')[0]?.innerText.replace(/\n/g, '|'),
    };
  });
  console.log('成员管理v2 =', JSON.stringify(mv2));
  await page.screenshot({ path: OUT + '/permv2-member.png' });

  // 列表无「平台权限」列；行内更多菜单无「平台权限」入口
  const cols = await page.evaluate(() => [...document.querySelectorAll('.mv2-tbl thead th')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  await page.locator('.mv2-rops a', { hasText: '更多' }).first().click();
  await page.waitForTimeout(200);
  const rowMenuItems = await page.evaluate(() => [...document.querySelectorAll('.mv2-dmenu a')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  await page.locator('.mv2-dmenumask').click();
  await page.waitForTimeout(200);
  console.log('列与行菜单 =', JSON.stringify({ cols, rowMenuItems }));

  // 切到 运维部 看计数收敛
  await page.locator('.mv2-dnodebtn', { hasText: '运维部' }).first().click();
  await page.waitForTimeout(300);
  const yw = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { rows: vis('.mv2-tbl tbody tr').length, foot: vis('.mv2-foot')[0]?.textContent.trim() };
  });
  console.log('运维部视图 =', JSON.stringify(yw));

  // 添加成员向导（品控壳 Modal：步骤1 选人 → 步骤2 部门/岗位 → 步骤3 运营归属按人配置）
  await page.locator('.mv2-btn.primary', { hasText: '添加成员' }).first().click();
  await page.waitForTimeout(400);
  await page.locator('.mtr-search input').fill('高翔宇');
  await page.waitForTimeout(300);
  await page.locator('.mtr-row', { hasText: '高翔宇' }).first().click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/permv2-add1.png' });
  await page.locator('.modal-foot .btn.primary', { hasText: '下一步' }).click();
  await page.waitForTimeout(300);
  const step2 = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { depts: vis('.am-seg-btn').length, cells: vis('.am-sum-cell').length, cellX: vis('.am-sum-cell .x').length };
  });
  console.log('步骤2 =', JSON.stringify(step2));
  // 已选成员支持删除：移除 → 上一步重选 → 下一步恢复
  await page.locator('.am-sum-cell .x').first().click();
  await page.waitForTimeout(200);
  const afterRm = await page.evaluate(() => [...document.querySelectorAll('.am-sum-cell')].filter((e) => e.offsetParent !== null).length);
  await page.locator('.modal-foot .btn', { hasText: '上一步' }).click();
  await page.waitForTimeout(200);
  await page.locator('.mtr-search input').fill('高翔宇');
  await page.waitForTimeout(300);
  await page.locator('.mtr-row', { hasText: '高翔宇' }).first().click();
  await page.waitForTimeout(200);
  await page.locator('.modal-foot .btn.primary', { hasText: '下一步' }).click();
  await page.waitForTimeout(200);
  const reAdded = await page.evaluate(() => [...document.querySelectorAll('.am-sum-cell')].filter((e) => e.offsetParent !== null).length);
  console.log('删除已选→重选 =', JSON.stringify({ afterRm, reAdded }));
  // 选部门 客服 + 岗位 客服主管 → 下一步进入步骤3
  await page.locator('.am-seg-btn', { hasText: '客服' }).first().click();
  await page.waitForTimeout(200);
  await page.locator('.am-seg-btn', { hasText: '客服主管' }).first().click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/permv2-add2.png' });
  await page.locator('.modal-foot .btn.primary', { hasText: '下一步' }).click();
  await page.waitForTimeout(300);
  const step3 = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { mrows: vis('.am3-mrow').length, opsrows: vis('.am3-right .mv2-opsrow').length };
  });
  console.log('步骤3 =', JSON.stringify(step3));
  await page.screenshot({ path: OUT + '/permv2-add3.png' });
  // 草稿增删：加一行运营归属再移除，草稿未改动直接提交
  await page.locator('.am3-right .am-seg-btn', { hasText: '添加运营归属' }).click();
  await page.waitForTimeout(200);
  const withRow = await page.evaluate(() => [...document.querySelectorAll('.am3-right .mv2-opsrow')].filter((e) => e.offsetParent !== null).length);
  await page.locator('.am3-right .mv2-opsx').first().click();
  await page.waitForTimeout(200);
  const noRow = await page.evaluate(() => [...document.querySelectorAll('.am3-right .mv2-opsrow')].filter((e) => e.offsetParent !== null).length);
  console.log('归属草稿行 =', JSON.stringify({ withRow, noRow }));
  await page.locator('.modal-foot .btn.primary', { hasText: '确定' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '确定' }).last().click();
  await page.waitForTimeout(400);
  const added = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { toast: vis('.toast').map((t) => t.textContent.trim()), rows: vis('.mv2-tbl tbody tr').length };
  });
  console.log('添加后 =', JSON.stringify(added));

  // 岗位管理
  await page.locator('.subnav-wrap.show .subnav', { hasText: '岗位管理' }).first().click();
  await page.waitForTimeout(600);
  const posts = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return {
      depts: vis('.pm2-ditem').map((e) => e.textContent.trim()),
      rows: vis('.pm2-tbl tbody tr').map((r) => r.innerText.replace(/\n/g, '|')),
    };
  });
  console.log('岗位管理 =', JSON.stringify(posts));
  await page.screenshot({ path: OUT + '/permv2-post.png' });

  // 权限矩阵：IT-超管
  await page.locator('.pm2-rops a', { hasText: '配置权限' }).first().click();
  await page.waitForTimeout(500);
  const perm = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return {
      title: vis('.pm2-dtitle')[0]?.textContent.trim(),
      tabs: vis('.pm2-tab').map((t) => t.textContent.trim() + (t.classList.contains('active') ? '*' : '')).join('|'),
      cols: [...vis('.pm2-permtbl thead th')].map((t) => t.textContent.trim()).join('|'),
      grpOrder: vis('.pm2-gcell').map((e) => e.textContent.trim()).join('|'),
      rows: vis('.pm2-permtbl tbody tr').length,
      radios: vis('.pm2-radio').length,
      funcs: vis('.pm2-stack .pm2-check').length,
      ph: vis('.pm2-ph').length,
      plats: vis('.pm2-plat').length,
      platsOn: vis('.pm2-plat.on').map((e) => e.textContent.trim()).join('|'),
      meta: vis('.pm2-meta')[0]?.textContent.trim(),
    };
  });
  console.log('权限配置 =', JSON.stringify(perm));
  const opsRowFuncs = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const tr = vis('.pm2-permtbl tbody tr').find((e) => e.textContent.includes('运营组管理'));
    return [...tr.querySelectorAll('.pm2-stack .pm2-check')].map((c) => c.textContent.trim() + (c.querySelector('input')?.checked ? '*' : ''));
  });
  console.log('运营组管理功能点 =', JSON.stringify(opsRowFuncs));
  await page.screenshot({ path: OUT + '/permv2-perm.png', fullPage: false });

  // 平台门禁：未开视频号→商品策略组隐藏；开→显示；再关→隐藏且联动清空勾选
  const gateOff = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { grpHas: vis('.pm2-gcell').map((e) => e.textContent.trim()).includes('商品策略'), meta: vis('.pm2-meta')[0]?.textContent.trim() };
  });
  await page.locator('.pm2-plat', { hasText: '视频号' }).first().click();
  await page.waitForTimeout(300);
  const gateOn = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const gsTr = vis('.pm2-permtbl tbody tr').find((e) => e.textContent.includes('全店活动'));
    return {
      grpHas: vis('.pm2-gcell').map((e) => e.textContent.trim()).includes('商品策略'),
      rows: vis('.pm2-permtbl tbody tr').length,
      gsChecked: gsTr ? gsTr.querySelectorAll('.pm2-check input:checked').length : -1,
      meta: vis('.pm2-meta')[0]?.textContent.trim(),
    };
  });
  await page.screenshot({ path: OUT + '/permv2-platgate.png' });
  await page.locator('.pm2-plat', { hasText: '视频号' }).first().click();
  await page.waitForTimeout(300);
  const gateOff2 = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { grpHas: vis('.pm2-gcell').map((e) => e.textContent.trim()).includes('商品策略'), meta: vis('.pm2-meta')[0]?.textContent.trim() };
  });
  console.log('平台门禁 =', JSON.stringify({ gateOff, gateOn, gateOff2 }));

  // 行联动：取消「部门管理」行勾选 → 组半选、档位与功能点清空 → 勾回 → 档位默认本级部门
  const deptTr = page.locator('.pm2-permtbl tbody tr', { hasText: '部门管理' }).first();
  await deptTr.locator('.pm2-check').first().click();
  await page.waitForTimeout(200);
  const offState = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const tr = vis('.pm2-permtbl tbody tr').find((e) => e.textContent.includes('部门管理'));
    return {
      grpIndet: vis('.pm2-gcell').find((e) => e.textContent.includes('权限设置'))?.querySelector('input')?.indeterminate,
      radiosOn: [...tr.querySelectorAll('.pm2-radio input')].filter((i) => i.checked).length,
      funcsOn: [...tr.querySelectorAll('.pm2-stack .pm2-check input')].filter((i) => i.checked).length,
    };
  });
  await deptTr.locator('.pm2-check').first().click();
  await page.waitForTimeout(200);
  const onState = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const tr = vis('.pm2-permtbl tbody tr').find((e) => e.textContent.includes('部门管理'));
    return {
      grpIndet: vis('.pm2-gcell').find((e) => e.textContent.includes('权限设置'))?.querySelector('input')?.indeterminate,
      viewScope: [...tr.querySelectorAll('.pm2-radio input')].find((i) => i.checked)?.value,
      funcsOn: [...tr.querySelectorAll('.pm2-stack .pm2-check input')].filter((i) => i.checked).length,
    };
  });
  console.log('行联动 =', JSON.stringify({ offState, onState }));

  // 保存权限（底栏）
  await page.locator('.pm2-dfoot .pm2-btn.primary').click();
  await page.waitForTimeout(400);
  const saved = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return vis('.toast').map((t) => t.textContent.trim());
  });
  console.log('保存后 toast =', JSON.stringify(saved));

  // 返回列表 → 删除岗位（客服主管，无成员或有成员都试）
  await page.locator('.qc-perm-back').click();
  await page.waitForTimeout(400);
  console.log('ERRORS:', errors.length ? errors.slice(0, 8) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
