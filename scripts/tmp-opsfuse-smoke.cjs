/* 冒烟：运营组融合进成员管理v2（运营归属列/按运营组视图/组CRUD/归属弹窗/向导/转交） */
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

  // 1) 运营归属列 + 种子 chip
  const list = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const rowOf = (name) => vis('.mv2-tbl tbody tr').find((r) => r.textContent.includes(name));
    return {
      cols: vis('.mv2-tbl thead th').map((t) => t.textContent.trim()).join('|'),
      vswitch: vis('.mv2-vswitch button').map((b) => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')).join('|'),
      cy: rowOf('陈雨舒')?.querySelector('.mv2-opstags')?.innerText.replace(/\n/g, ','),
      wl: rowOf('卫来彬')?.querySelector('.mv2-opstags')?.innerText.replace(/\n/g, ','),
      jx: rowOf('蒋小满')?.querySelector('.mv2-opstags')?.innerText.replace(/\n/g, ','),
      ops: vis('.mv2-rops')[1]?.innerText.replace(/\n/g, '|'),
    };
  });
  console.log('列表 =', JSON.stringify(list));
  await page.screenshot({ path: OUT + '/opsfuse-list.png' });

  // 2) 按运营组视图 → 淘宝/运营一组 = 3 人
  await page.locator('.mv2-vswitch button', { hasText: '按运营组' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-dnodebtn', { hasText: '运营一组' }).first().click();
  await page.waitForTimeout(300);
  const opsView = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return {
      tree: vis('.mv2-dnode').map((n) => n.textContent.trim()).join('|'),
      foot: vis('.mv2-foot')[0]?.textContent.trim(),
      rows: vis('.mv2-tbl tbody tr').map((r) => r.querySelector('.mv2-mname')?.textContent.trim()).join('|'),
    };
  });
  console.log('运营组视图 =', JSON.stringify(opsView));
  await page.screenshot({ path: OUT + '/opsfuse-tree.png' });

  // 3) 新建运营组：必选组长且已有归属者禁选 → 淘宝·运营三组·韩雪琴 → 出现在树里 → 移除挂靠后删除还原
  await page.locator('.mv2-dadd').click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal input.mv2-input').fill('运营三组');
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).click();
  await page.waitForTimeout(300);
  const noLeader = await page.evaluate(() => [...document.querySelectorAll('.toast')].filter((e) => e.offsetParent !== null).map((t) => t.textContent.trim()));
  await page.locator('.mv2-modal .bselect-trigger').nth(1).click();
  await page.waitForTimeout(200);
  const leaderOpts = await page.evaluate(() => [...document.querySelectorAll('.bselect-opt')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim() + (e.classList.contains('disabled') ? '(禁)' : '')).filter((t) => /陈雨舒|卫来彬|沈启航|韩雪琴|蒋小满/.test(t)));
  console.log('组长候选 =', JSON.stringify({ noLeader, leaderOpts }));
  await page.locator('.bselect-opt', { hasText: '韩雪琴' }).first().click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/opsfuse-newgroup.png' });
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).click();
  await page.waitForTimeout(400);
  const created = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return {
      toast: vis('.toast').map((t) => t.textContent.trim()),
      hasNode: vis('.mv2-dnode').some((n) => n.textContent.includes('运营三组')),
      foot: vis('.mv2-foot')[0]?.textContent.trim(),
      row: vis('.mv2-tbl tbody tr')[0]?.querySelector('.mv2-mname')?.textContent.trim(),
    };
  });
  console.log('新建组 =', JSON.stringify(created));
  // 清理：移除韩雪琴挂靠 → 删组还原
  await page.locator('.mv2-tbl tbody tr', { hasText: '韩雪琴' }).locator('.mv2-rops a', { hasText: '运营归属' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-opsx:not(.lead)').first().click();
  await page.waitForTimeout(200);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).last().click();
  await page.waitForTimeout(400);
  await page.locator('.mv2-dnode', { hasText: '运营三组' }).locator('.mv2-dmore').click({ force: true });
  await page.waitForTimeout(200);
  await page.locator('.mv2-dmenu a', { hasText: '删除运营组' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.danger', { hasText: '删除' }).click();
  await page.waitForTimeout(300);
  const deleted = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { toast: vis('.toast').map((t) => t.textContent.trim()), gone: !vis('.mv2-dnode').some((n) => n.textContent.includes('运营三组')) };
  });
  console.log('删除组 =', JSON.stringify(deleted));

  // 4) 回按部门 → 给「严铭杰」配 淘宝·运营二组·专员 → 上级自动=沈启航 → 保存
  await page.locator('.mv2-vswitch button', { hasText: '按部门' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-tbl tbody tr', { hasText: '严铭杰' }).locator('.mv2-rops a', { hasText: '运营归属' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-opsadd').click();
  await page.waitForTimeout(200);
  const bindRow = page.locator('.mv2-opsrow').first();
  await bindRow.locator('.bselect-trigger').nth(1).click();
  await page.waitForTimeout(200);
  await page.locator('.bselect-opt', { hasText: '运营二组' }).first().click();
  await page.waitForTimeout(200);
  await bindRow.locator('.bselect-trigger').nth(2).click();
  await page.waitForTimeout(200);
  await page.locator('.bselect-opt', { hasText: '运营专员' }).first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/opsfuse-modal.png' });
  const bindVals = await bindRow.locator('.bselect-text').allInnerTexts();
  console.log('绑定行 =', JSON.stringify(bindVals));
  const labs = await page.evaluate(() => [...document.querySelectorAll('.mv2-modal .mv2-opsrow .mv2-opslab')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  console.log('归属行标题 =', JSON.stringify(labs));
  await bindRow.locator('.bselect-trigger').nth(2).click();
  await page.waitForTimeout(200);
  const modalRoleOpts = await page.evaluate(() => [...document.querySelectorAll('.bselect-opt')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim() + (e.classList.contains('disabled') ? '(禁)' : '')));
  console.log('弹窗职级选项 =', JSON.stringify(modalRoleOpts));
  await bindRow.locator('.bselect-trigger').nth(2).click();
  await page.waitForTimeout(200);
  // 平台内唯一挂靠：加第二行默认取未占平台；首行平台选项排除已占平台
  await page.locator('.mv2-opsadd').click();
  await page.waitForTimeout(200);
  const row2Plat = await page.locator('.mv2-opsrow').nth(1).locator('.bselect-text').first().innerText();
  await bindRow.locator('.bselect-trigger').nth(0).click();
  await page.waitForTimeout(200);
  const platOpts = await page.evaluate(() => [...document.querySelectorAll('.bselect-opt')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  console.log('平台隔离 =', JSON.stringify({ row2Plat, platOpts }));
  await bindRow.locator('.bselect-trigger').nth(0).click();
  await page.waitForTimeout(200);
  await page.locator('.mv2-opsrow').nth(1).locator('.mv2-opsx:not(.lead)').click();
  await page.waitForTimeout(200);
  // 助理上级可为空（空=直挂组长）；随后还原专员/运营二组走保存
  await bindRow.locator('.bselect-trigger').nth(1).click();
  await page.waitForTimeout(200);
  await page.locator('.bselect-opt', { hasText: '运营一组' }).first().click();
  await page.waitForTimeout(200);
  await bindRow.locator('.bselect-trigger').nth(2).click();
  await page.waitForTimeout(200);
  await page.locator('.bselect-opt', { hasText: '运营助理' }).first().click();
  await page.waitForTimeout(300);
  const assistCells = await bindRow.locator('.bselect-text').allInnerTexts();
  await bindRow.locator('.bselect-trigger').nth(3).click();
  await page.waitForTimeout(200);
  const assistSupOpts = await page.evaluate(() => [...document.querySelectorAll('.bselect-opt')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  console.log('助理上级 =', JSON.stringify({ assistCells, assistSupOpts }));
  await bindRow.locator('.bselect-trigger').nth(3).click();
  await page.waitForTimeout(200);
  await bindRow.locator('.bselect-trigger').nth(2).click();
  await page.waitForTimeout(200);
  await page.locator('.bselect-opt', { hasText: '运营专员' }).first().click();
  await page.waitForTimeout(200);
  await bindRow.locator('.bselect-trigger').nth(1).click();
  await page.waitForTimeout(200);
  await page.locator('.bselect-opt', { hasText: '运营二组' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).last().click();
  await page.waitForTimeout(400);
  const saved = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const row = vis('.mv2-tbl tbody tr').find((r) => r.textContent.includes('严铭杰'));
    return { toast: vis('.toast').map((t) => t.textContent.trim()), chip: row?.querySelector('.mv2-opstags')?.innerText.replace(/\n/g, ',') };
  });
  console.log('保存归属 =', JSON.stringify(saved));

  // 4b) 禁选前置：周子昂为抖音·运营一组唯一组长 → 专员/助理直接禁选
  await page.locator('.mv2-tbl tbody tr', { hasText: '周子昂' }).locator('.mv2-rops a', { hasText: '运营归属' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-opsrow .bselect-trigger').nth(2).click();
  await page.waitForTimeout(200);
  const zzjRoleOpts = await page.evaluate(() => [...document.querySelectorAll('.bselect-opt')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim() + (e.classList.contains('disabled') ? '(禁)' : '')));
  console.log('周子昂职级选项 =', JSON.stringify(zzjRoleOpts));
  await page.screenshot({ path: OUT + '/opsfuse-disabled.png' });
  await page.locator('.mv2-opsrow .bselect-trigger').nth(2).click();
  await page.waitForTimeout(200);
  await page.locator('.mv2-modal-foot .mv2-btn', { hasText: '取消' }).click();
  await page.waitForTimeout(300);

  // 5) 向导第三步：已有挂靠成员草稿直接代入（蒋小满 = 淘宝·运营一组·助理→卫来彬）
  await page.locator('.mv2-btn.primary', { hasText: '添加成员' }).first().click();
  await page.waitForTimeout(400);
  await page.locator('.mtr-search input').fill('蒋小满');
  await page.waitForTimeout(300);
  await page.locator('.mtr-row', { hasText: '蒋小满' }).first().click();
  await page.locator('.modal-foot .btn.primary', { hasText: '下一步' }).click();
  await page.waitForTimeout(300);
  await page.locator('.modal-foot .btn.primary', { hasText: '下一步' }).click();
  await page.waitForTimeout(300);
  const wiz = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return {
      mrows: vis('.am3-mrow').length,
      cells: vis('.am3-right .mv2-opsrow .bselect-text').map((t) => t.textContent.trim()),
    };
  });
  console.log('向导代入 =', JSON.stringify(wiz));
  await page.locator('.am3-right .mv2-opsrow .bselect-trigger').nth(2).click();
  await page.waitForTimeout(200);
  const wizRoleOpts = await page.evaluate(() => [...document.querySelectorAll('.bselect-opt')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim() + (e.classList.contains('disabled') ? '(禁)' : '')));
  console.log('向导职级选项 =', JSON.stringify(wizRoleOpts));
  await page.locator('.bselect-opt', { hasText: '运营专员' }).first().click();
  await page.waitForTimeout(300);
  const wizSpec = await page.locator('.am3-right .mv2-opsrow .bselect-text').allInnerTexts();
  console.log('改专员后 =', JSON.stringify(wizSpec));
  await page.screenshot({ path: OUT + '/opsfuse-wizard.png' });
  await page.locator('.modal-foot .btn', { hasText: '取消' }).click();
  await page.waitForTimeout(300);

  // 6a) 专员改挂组长：卫来彬（名下 1 助理）组1→组2 → 二次确认选「保留在原组长下」
  await page.locator('.mv2-tbl tbody tr', { hasText: '卫来彬' }).locator('.mv2-rops a', { hasText: '运营归属' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-opsrow .bselect-trigger').nth(1).click();
  await page.waitForTimeout(200);
  await page.locator('.bselect-opt', { hasText: '运营二组' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).click();
  await page.waitForTimeout(300);
  const smModal = page.locator('.mv2-modal').filter({ hasText: '专员归属调整' });
  const sm = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const modal = vis('.mv2-modal').find((m) => m.textContent.includes('专员归属调整'));
    return {
      sub: modal?.querySelector('.mv2-m-sub')?.textContent.trim(),
      segs: [...(modal?.querySelectorAll('.am-seg-btn') ?? [])].map((b) => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')),
      hint: modal?.querySelector('.mv2-hint')?.textContent.trim(),
    };
  });
  console.log('二次确认 =', JSON.stringify(sm));
  await page.screenshot({ path: OUT + '/opsfuse-specmove.png' });
  await smModal.locator('.am-seg-btn', { hasText: '保留在原组长下' }).click();
  await page.waitForTimeout(200);
  await smModal.locator('.mv2-modal-foot .mv2-btn.primary').click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).last().click();
  await page.waitForTimeout(400);
  const after6a = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const rowOf = (name) => vis('.mv2-tbl tbody tr').find((r) => r.textContent.includes(name));
    return {
      toast: vis('.toast').map((t) => t.textContent.trim()),
      wl: rowOf('卫来彬')?.querySelector('.mv2-opstags')?.innerText.replace(/\n/g, ','),
      jx: rowOf('蒋小满')?.querySelector('.mv2-opstags')?.innerText.replace(/\n/g, ','),
    };
  });
  console.log('专员改挂后 =', JSON.stringify(after6a));

  // 6b) 助理移动：蒋小满 组1→组2，上级选卫来彬
  await page.locator('.mv2-tbl tbody tr', { hasText: '蒋小满' }).locator('.mv2-rops a', { hasText: '运营归属' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-opsrow .bselect-trigger').nth(1).click();
  await page.waitForTimeout(200);
  await page.locator('.bselect-opt', { hasText: '运营二组' }).first().click();
  await page.waitForTimeout(300);
  const jxCells = await page.locator('.mv2-opsrow .bselect-text').allInnerTexts();
  await page.locator('.mv2-opsrow .bselect-trigger').nth(3).click();
  await page.waitForTimeout(200);
  const jxOpts = await page.evaluate(() => [...document.querySelectorAll('.bselect-opt')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  console.log('助理上级选项 =', JSON.stringify({ jxCells, jxOpts }));
  await page.locator('.bselect-opt', { hasText: '卫来彬' }).first().click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/opsfuse-assist.png' });
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '保存' }).last().click();
  await page.waitForTimeout(400);
  const after6b = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const rowOf = (name) => vis('.mv2-tbl tbody tr').find((r) => r.textContent.includes(name));
    return { toast: vis('.toast').map((t) => t.textContent.trim()), jx: rowOf('蒋小满')?.querySelector('.mv2-opstags')?.innerText.replace(/\n/g, ',') };
  });
  console.log('助理移动后 =', JSON.stringify(after6b));

  // 6c) 禁删守卫：沈启航为组长且组内仍有专员/助理 → × 禁点并提示
  await page.locator('.mv2-tbl tbody tr', { hasText: '沈启航' }).locator('.mv2-rops a', { hasText: '更多' }).click();
  await page.waitForTimeout(200);
  await page.locator('.mv2-dmenu a', { hasText: '删除' }).click();
  await page.waitForTimeout(300);
  const listGuard = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { toast: vis('.toast').map((t) => t.textContent.trim()), confirmOpen: vis('.mv2-modal-foot .mv2-btn.danger').length };
  });
  console.log('列表删除守卫 =', JSON.stringify(listGuard));
  await page.locator('.mv2-tbl tbody tr', { hasText: '沈启航' }).locator('.mv2-rops a', { hasText: '运营归属' }).click();
  await page.waitForTimeout(300);
  const guardState = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return { disabledX: vis('.mv2-opsx.disabled').length, leadIcons: vis('.mv2-opsx.lead').length };
  });
  await page.locator('.mv2-opsx.disabled').first().click();
  await page.waitForTimeout(300);
  const guardToast = await page.evaluate(() => [...document.querySelectorAll('.toast')].filter((e) => e.offsetParent !== null).map((t) => t.textContent.trim()));
  console.log('组长禁删 =', JSON.stringify({ ...guardState, guardToast }));
  await page.locator('.mv2-modal-foot .mv2-btn', { hasText: '取消' }).last().click();
  await page.waitForTimeout(300);

  // 6d) 组长转交（收进归属弹窗）：陈雨舒 → 沈启航（已是运营二组组长）= 合组
  await page.locator('.mv2-tbl tbody tr', { hasText: '陈雨舒' }).locator('.mv2-rops a', { hasText: '运营归属' }).click();
  await page.waitForTimeout(300);
  const actIcons = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return {
      leadIcons: vis('.mv2-opsx.lead').map((e) => e.title),
      textLinks: vis('.mv2-opsact').length,
    };
  });
  console.log('行内操作 =', JSON.stringify(actIcons));
  await page.screenshot({ path: OUT + '/opsfuse-modal-act.png' });
  await page.locator('.mv2-opsx.lead', { hasText: '' }).first().click();
  await page.waitForTimeout(400);
  const ltModal = page.locator('.mv2-am-host .modal').filter({ hasText: '转交组长 ·' });
  await page.locator('.mv2-am-host .mtr-search input').fill('沈启航');
  await page.waitForTimeout(300);
  const ltPick = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    return {
      rows: vis('.mv2-am-host .mtr-row').map((r) => r.textContent.trim() + (r.classList.contains('disabled') ? '(禁)' : '')),
      selCount: vis('.mv2-am-host .mtr-head.right')[0]?.textContent.trim(),
    };
  });
  console.log('转交选人 =', JSON.stringify(ltPick));
  await page.screenshot({ path: OUT + '/opsfuse-transfer.png' });
  await page.locator('.mv2-am-host .mtr-row', { hasText: '沈启航' }).first().click();
  await page.waitForTimeout(200);
  const ltDesc = await ltModal.locator('.lt-desc').innerText();
  const ltSel = await page.evaluate(() => [...document.querySelectorAll('.mv2-am-host .mtr-sel-row')].filter((e) => e.offsetParent !== null).map((r) => r.textContent.trim()));
  console.log('合组说明 =', JSON.stringify({ ltDesc, ltSel }));
  await page.locator('.mv2-am-host .modal-foot .btn.primary', { hasText: '转交' }).click();
  await page.waitForTimeout(300);
  await page.locator('.mv2-modal-foot .mv2-btn.primary', { hasText: '转交' }).last().click();
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null);
    const rowOf = (name) => vis('.mv2-tbl tbody tr').find((r) => r.textContent.includes(name));
    return {
      toast: vis('.toast').map((t) => t.textContent.trim()),
      cy: rowOf('陈雨舒')?.querySelector('.mv2-opstags')?.innerText.replace(/\n/g, ',') ?? '(无归属)',
      modalEmpty: vis('.mv2-pnone')[0]?.textContent.trim(),
    };
  });
  console.log('合组后 =', JSON.stringify(after));
  await page.locator('.mv2-modal-foot .mv2-btn', { hasText: '取消' }).last().click();
  await page.waitForTimeout(300);

  console.log('ERRORS:', errors.length ? errors.slice(0, 8) : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
