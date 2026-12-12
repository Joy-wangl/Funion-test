/* 验证：岗位定在部门下 —— 岗位管理按部门分组＋适用部门编辑；成员抽屉/更改岗位/变更部门按部门岗位集联动 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const OUT = 'D:/PM.funion/screenshots';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', async (d) => { errors.push('unexpected dialog: ' + d.message()); await d.dismiss(); });

  const nav = async (leaf) => {
    const visible = await page.evaluate((t) => {
      const el = [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === t);
      return !!el && !!el.offsetParent;
    }, leaf);
    if (!visible) {
      await page.evaluate(() => [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === '权限管理').click());
      await page.waitForTimeout(400);
    }
    await page.evaluate((t) => [...document.querySelectorAll('.qc-nav-text')].find((e) => e.textContent.trim() === t).click(), leaf);
    await page.waitForTimeout(500);
  };
  const toastText = async () => {
    await page.waitForTimeout(180);
    const t = page.locator('.toast .msg').last();
    return (await t.count()) ? (await t.textContent()).trim() : '';
  };
  const bPick = async (rootSel, label) => {
    await page.locator(rootSel + ' .bselect-trigger').click();
    await page.waitForTimeout(260);
    await page.locator('.bselect-menu .bselect-opt').filter({ has: page.locator(`.bselect-label:text-is("${label}")`) }).click();
    await page.waitForTimeout(260);
  };
  const mOpts = async () => page.locator('.msel-menu .msel-opt .msel-label').allTextContents();
  const mPick = async (label) => {
    await page.locator('.msel-menu .msel-opt').filter({ has: page.locator(`.msel-label:text-is("${label}")`) }).click();
    await page.waitForTimeout(200);
  };
  const tabTexts = async () => page.locator('.qc-perm-pltab').allTextContents();
  const rowNames = async () => page.locator('.qc-perm-pltbl .qc-perm-plname').allTextContents();

  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(800);
  await page.click('.top-tabs-item:has-text("品控-线上")');
  await page.waitForTimeout(600);

  /* ================= A. 岗位管理：部门页签 ================= */
  await nav('岗位管理');
  console.log('A1 tabs=', JSON.stringify(await tabTexts()));
  console.log('A1 运营 rows=', JSON.stringify(await rowNames()), 'deptLine=', (await page.locator('.qc-perm-pldepts').first().textContent()).trim());
  await page.locator('.qc-perm-postpage').screenshot({ path: `${OUT}/qc-perm-post-1-tabs.png` });

  await page.locator('.qc-perm-pltab:has-text("仓库")').click();
  await page.waitForTimeout(250);
  console.log('A2 仓库 rows=', JSON.stringify(await rowNames()), 'deptLine=', (await page.locator('.qc-perm-pldepts').first().textContent()).trim());

  await page.locator('.qc-perm-pltab:has-text("全局")').click();
  await page.waitForTimeout(250);
  console.log('A3 全局 rows=', JSON.stringify(await rowNames()), 'deptLine=', (await page.locator('.qc-perm-pldepts').first().textContent()).trim());
  await page.locator('.qc-perm-pltbl a:has-text("权限配置")').click();
  await page.waitForTimeout(350);
  const globalDeptRow = (await page.locator('.qc-perm-cfgdepts').textContent()).trim();
  const globalSelCount = await page.locator('.qc-perm-deptsel').count();
  console.log('A3 super cfg deptsRow=', JSON.stringify(globalDeptRow), 'mselCount=', globalSelCount);
  await page.locator('.qc-perm-cfghd').screenshot({ path: `${OUT}/qc-perm-post-2-globalcfg.png` });
  await page.locator('.qc-perm-back').click();
  await page.waitForTimeout(300);

  /* 运营组长 cfg：适用部门编辑（清空拦截 → 加客服 → 跨页联动 → 还原） */
  await page.locator('.qc-perm-pltab').filter({ hasText: /^运营\d+$/ }).click();
  await page.waitForTimeout(250);
  await page.locator('.qc-perm-pltbl tr:has(.qc-perm-plname:text-is("运营组长")) a:has-text("权限配置")').click();
  await page.waitForTimeout(350);
  console.log('A4 运营组长 deptSel=', (await page.locator('.qc-perm-deptsel .msel-text').textContent()).trim());
  await page.locator('.qc-perm-cfghd').screenshot({ path: `${OUT}/qc-perm-post-3-cfgdepts.png` });

  await page.locator('.qc-perm-deptsel .msel-trigger').click();
  await page.waitForTimeout(280);
  console.log('A4 dept menu opts=', JSON.stringify(await mOpts()));
  await mPick('运营'); /* 清空唯一适用部门 → 拦截 */
  const guardToast = await toastText();
  const afterGuard = (await page.locator('.qc-perm-deptsel .msel-text').textContent()).trim();
  console.log('A4 empty-guard toast=', JSON.stringify(guardToast), 'value=', JSON.stringify(afterGuard));
  await mPick('客服'); /* 追加客服 */
  const multiVal = (await page.locator('.qc-perm-deptsel .msel-text').textContent()).trim();
  console.log('A4 multi value=', JSON.stringify(multiVal));
  await page.screenshot({ path: `${OUT}/qc-perm-post-4-cfgdepts-multi.png` });
  await page.locator('.qc-perm-deptsel .msel-trigger').click();
  await page.waitForTimeout(220);
  await page.locator('.qc-perm-back').click();
  await page.waitForTimeout(300);
  console.log('A5 tabs after add 客服=', JSON.stringify(await tabTexts()));

  /* 跨页联动：客服部门的添加成员抽屉应出现运营组长 */
  await nav('成员管理');
  await page.locator('.sg-btn.primary:has-text("添加成员")').click();
  await page.waitForTimeout(350);
  await bPick('.drawer .bselect', '客服');
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(280);
  const kfOpts = await mOpts();
  console.log('A6 客服 drawer opts=', JSON.stringify(kfOpts), 'includes 运营组长=', kfOpts.includes('运营组长'));
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(200);
  await page.locator('.drawer-foot .btn:has-text("取消")').click();
  await page.waitForTimeout(300);

  /* 还原：移除客服适用 */
  await nav('岗位管理');
  await page.locator('.qc-perm-pltab').filter({ hasText: /^运营\d+$/ }).click();
  await page.waitForTimeout(250);
  await page.locator('.qc-perm-pltbl tr:has(.qc-perm-plname:text-is("运营组长")) a:has-text("权限配置")').click();
  await page.waitForTimeout(350);
  await page.locator('.qc-perm-deptsel .msel-trigger').click();
  await page.waitForTimeout(280);
  await mPick('客服');
  const restored = (await page.locator('.qc-perm-deptsel .msel-text').textContent()).trim();
  await page.locator('.qc-perm-deptsel .msel-trigger').click();
  await page.waitForTimeout(200);
  await page.locator('.qc-perm-back').click();
  await page.waitForTimeout(300);
  console.log('A7 restored=', JSON.stringify(restored), 'tabs=', JSON.stringify(await tabTexts()));

  /* ================= B. 成员管理：三处入口联动 ================= */
  await nav('成员管理');
  await page.locator('.qc-perm-memlayout').screenshot({ path: `${OUT}/qc-perm-mem-0-list.png` });

  /* B1 未选部门：岗位多选禁用 */
  await page.locator('.sg-btn.primary:has-text("添加成员")').click();
  await page.waitForTimeout(350);
  const disabledCls = await page.locator('.drawer .msel.disabled').count();
  const disabledAttr = await page.locator('.drawer .msel-trigger').isDisabled();
  const phText = (await page.locator('.drawer .msel-text').textContent()).trim();
  console.log('B1 no-dept disabledCls=', disabledCls, 'disabledAttr=', disabledAttr, 'placeholder=', JSON.stringify(phText));
  await page.locator('.drawer').screenshot({ path: `${OUT}/qc-perm-mem-1-nodept.png` });

  /* B2 选运营：岗位集＝全局＋运营3 */
  await bPick('.drawer .bselect', '运营');
  const enabledAfter = await page.locator('.drawer .msel.disabled').count();
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(280);
  const yyOpts = await mOpts();
  console.log('B2 运营 opts=', JSON.stringify(yyOpts), 'enabled=', enabledAfter === 0);
  await page.screenshot({ path: `${OUT}/qc-perm-mem-2-yyopts.png` });
  await mPick('运营专员');
  await mPick('运营组长');
  const pickedTxt = (await page.locator('.drawer .msel-text').textContent()).trim();
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(200);

  /* B3 换部门客服：已选被裁剪 */
  await bPick('.drawer .bselect', '客服');
  const prunedTxt = (await page.locator('.drawer .msel-text').textContent()).trim();
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(280);
  const kfOpts2 = await mOpts();
  console.log('B3 picked=', JSON.stringify(pickedTxt), '→ pruned=', JSON.stringify(prunedTxt), '客服 opts=', JSON.stringify(kfOpts2));
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(200);

  /* B4 回运营选运营专员，保存新成员 */
  await bPick('.drawer .bselect', '运营');
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(280);
  await mPick('运营专员');
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(200);
  await page.locator('.drawer .sg-field input.sg-input').fill('测试成员');
  await page.locator('.drawer-foot .btn.primary').click();
  const addToast = await toastText();
  await page.waitForTimeout(300);
  const newRow = page.locator('.qc-perm-memtbl tr:has(.qc-perm-mname:text-is("测试成员"))');
  const newDept = (await newRow.locator('.qc-perm-deptcell').textContent()).trim();
  const newTags = await newRow.locator('.qc-perm-posttag').allTextContents();
  console.log('B4 add toast=', JSON.stringify(addToast), 'row dept=', JSON.stringify(newDept), 'tags=', JSON.stringify(newTags));

  /* B5 子部门继承：运营下新建运营一组 */
  const yyNode = page.locator('.qc-perm-dnode:has(.qc-perm-dname .ell-inner:text-is("运营"))');
  await yyNode.hover();
  await yyNode.locator('.qc-perm-dmore').click();
  await page.waitForTimeout(250);
  await page.locator('.qc-perm-dmenu a:text-is("添加下级部门")').click();
  await page.waitForTimeout(300);
  await page.locator('.modal input.sg-input').fill('运营一组');
  await page.locator('.modal-foot .btn.primary').click();
  const deptAddToast = await toastText();
  await page.waitForTimeout(300);
  console.log('B5 sub-dept toast=', JSON.stringify(deptAddToast), 'tree has 运营一组=', await page.locator('.qc-perm-dnode:has(.qc-perm-dname .ell-inner:text-is("运营一组"))').count());

  /* 岗位管理页签同步出现继承部门 */
  await nav('岗位管理');
  const tabsWithSub = await tabTexts();
  console.log('B5 post tabs with sub=', JSON.stringify(tabsWithSub));
  await nav('成员管理');

  /* 子部门抽屉继承岗位 */
  await page.locator('.sg-btn.primary:has-text("添加成员")').click();
  await page.waitForTimeout(350);
  await bPick('.drawer .bselect', '运营/运营一组');
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(280);
  const subOpts = await mOpts();
  console.log('B6 sub-dept opts=', JSON.stringify(subOpts), 'inherits=', subOpts.includes('运营助理') && subOpts.includes('运营组长'));
  await page.screenshot({ path: `${OUT}/qc-perm-mem-2b-inherit.png` });
  await page.locator('.drawer .msel-trigger').click();
  await page.waitForTimeout(200);
  await page.locator('.drawer-foot .btn:has-text("取消")').click();
  await page.waitForTimeout(300);

  /* B7 更改岗位：黄亚芳（运营部门）——运营类型3岗、客服类型空提示、跨部门历史岗位保留 */
  const hyRow = page.locator('.qc-perm-memtbl tr:has(.qc-perm-mname:text-is("黄亚芳"))');
  await hyRow.locator('a:text-is("更改岗位")').click();
  await page.waitForTimeout(350);
  const yyTypeRows = await page.locator('.qc-perm-plist .qc-perm-pname').allTextContents();
  const chips0 = await page.locator('.qc-perm-pselchips .qc-perm-posttag').allTextContents();
  console.log('B7 运营 type rows=', JSON.stringify(yyTypeRows), 'chips=', JSON.stringify(chips0));
  await page.locator('.modal').screenshot({ path: `${OUT}/qc-perm-mem-3-editposts.png` });
  await page.locator('.qc-perm-ptyperow:has(.qc-perm-tname:text-is("客服"))').click();
  await page.waitForTimeout(250);
  const emptyHint = await page.locator('.qc-perm-pempty').count();
  const emptyTxt = emptyHint ? (await page.locator('.qc-perm-pempty').textContent()).trim() : '';
  console.log('B7 客服 type empty=', emptyHint, JSON.stringify(emptyTxt));
  await page.locator('.modal').screenshot({ path: `${OUT}/qc-perm-mem-3b-editposts-empty.png` });
  await page.locator('.modal-foot .btn:has-text("取消")').click();
  await page.waitForTimeout(300);

  /* B8 变更部门：黄亚芳 运营→客服，裁剪运营组长、保留客服组长 */
  await hyRow.locator('a:text-is("变更部门")').click();
  await page.waitForTimeout(350);
  await page.locator('.qc-perm-dprow:has(.qc-perm-dpname:text-is("客服"))').click();
  await page.waitForTimeout(250);
  await page.locator('.modal-foot .btn.primary').click();
  const moveToast = await toastText();
  await page.waitForTimeout(300);
  const hyDept = (await hyRow.locator('.qc-perm-deptcell').textContent()).trim();
  const hyTags = await hyRow.locator('.qc-perm-posttag').allTextContents();
  console.log('B8 move toast=', JSON.stringify(moveToast), 'dept=', JSON.stringify(hyDept), 'tags=', JSON.stringify(hyTags));
  await page.locator('.qc-perm-memlayout').screenshot({ path: `${OUT}/qc-perm-mem-4-deptchange.png` });

  /* B9a 默认部门删除锁定：运营根菜单「删除部门」置灰、点击无响应 */
  const openNodeMenu = async (node) => {
    await node.hover();
    await node.locator('.qc-perm-dmore').click();
    await page.waitForTimeout(250);
  };
  const closeMenu = async () => { await page.locator('.qc-perm-dmenumask').click(); await page.waitForTimeout(200); };
  await openNodeMenu(yyNode);
  const yyDel = page.locator('.qc-perm-dmenu a:text-is("删除部门")');
  console.log('B9a 运营 delete class=', JSON.stringify(await yyDel.getAttribute('class')), 'title=', JSON.stringify(await yyDel.getAttribute('title')));
  await page.locator('.qc-perm-dmenu').screenshot({ path: `${OUT}/qc-perm-mem-6-rootdel-disabled.png` });
  await yyDel.click();
  await page.waitForTimeout(300);
  const inertToast = await page.locator('.toast .msg').filter({ hasText: '删除' }).count();
  const yyStill = await page.locator('.qc-perm-dnode:has(.qc-perm-dname .ell-inner:text-is("运营"))').count();
  console.log('B9a click inert: delete-toasts=', inertToast, '运营 still=', yyStill);
  await closeMenu();

  /* B9b 仓库根同样锁定 */
  const ckNode = page.locator('.qc-perm-dnode:has(.qc-perm-dname .ell-inner:text-is("仓库"))');
  await openNodeMenu(ckNode);
  const ckDel = page.locator('.qc-perm-dmenu a:text-is("删除部门")');
  console.log('B9b 仓库 delete class=', JSON.stringify(await ckDel.getAttribute('class')), 'title=', JSON.stringify(await ckDel.getAttribute('title')));
  await closeMenu();

  /* B9c 岗位守卫回归（子部门路径）：运营一组并入运营组长适用部门 → 删除被拦截 → 还原 */
  await nav('岗位管理');
  await page.locator('.qc-perm-pltab').filter({ hasText: /^运营\d+$/ }).click();
  await page.waitForTimeout(250);
  await page.locator('.qc-perm-pltbl tr:has(.qc-perm-plname:text-is("运营组长")) a:has-text("权限配置")').click();
  await page.waitForTimeout(350);
  await page.locator('.qc-perm-deptsel .msel-trigger').click();
  await page.waitForTimeout(280);
  await mPick('运营/运营一组');
  await page.locator('.qc-perm-deptsel .msel-trigger').click();
  await page.waitForTimeout(200);
  await page.locator('.qc-perm-back').click();
  await page.waitForTimeout(300);
  await nav('成员管理');
  const subNode = page.locator('.qc-perm-dnode:has(.qc-perm-dname .ell-inner:text-is("运营一组"))');
  await openNodeMenu(subNode);
  await page.locator('.qc-perm-dmenu a.danger').click();
  const postGuardToast = await toastText();
  console.log('B9c sub post-guard toast=', JSON.stringify(postGuardToast));
  await nav('岗位管理');
  await page.locator('.qc-perm-pltab').filter({ hasText: /^运营\d+$/ }).click();
  await page.waitForTimeout(250);
  await page.locator('.qc-perm-pltbl tr:has(.qc-perm-plname:text-is("运营组长")) a:has-text("权限配置")').click();
  await page.waitForTimeout(350);
  await page.locator('.qc-perm-deptsel .msel-trigger').click();
  await page.waitForTimeout(280);
  await mPick('运营/运营一组');
  await page.locator('.qc-perm-deptsel .msel-trigger').click();
  await page.waitForTimeout(200);
  await page.locator('.qc-perm-back').click();
  await page.waitForTimeout(300);
  await nav('成员管理');

  /* B9d 子部门删除仍可用：运营一组无成员无岗位 → 删除成功 */
  await openNodeMenu(subNode);
  await page.locator('.qc-perm-dmenu a.danger').click();
  const subDelToast = await toastText();
  await page.waitForTimeout(250);
  const subGone = await page.locator('.qc-perm-dnode:has(.qc-perm-dname .ell-inner:text-is("运营一组"))').count();
  console.log('B9d sub-delete toast=', JSON.stringify(subDelToast), '运营一组 gone=', subGone === 0);

  await page.locator('.qc-perm-memlayout').screenshot({ path: `${OUT}/qc-perm-mem-5-final.png` });
  console.log('ERRORS=', errors.length ? JSON.stringify(errors, null, 2) : 'none');
  await browser.close();
})();