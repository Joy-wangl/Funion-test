/* 蜜蜂投流v2 闭环复测（品控交互规范 + 微信营销开放接口口径 + 投流推荐运营中心联动 + 分析框架七支结合）：
   注册→气泡筛选/快捷时间档/日历自定义/清除即查→毛利编辑重算→详情抽屉(结算口径/投放转化/接口映射/预算撞线)
   →停投/恢复/一键智能停投→策略实时生效→热点启停联动→创建(出价校验)/分页/刷新/导出→持久化→响应式
   →P 投流推荐：五维推荐值/档位筛选/搜索展开/画像抽屉/热点重算/一键创建跨页预填/不建议禁用/前往运营中心
   →FW 框架结合：两层算账抽屉/转化链路/迭代动作(调出价校验/换素材预填/扩人群)/LTV计入判定开关/素材形式与迭代建议/画像决策方式前置/创建链路预填 */
const { chromium } = require('D:/PM.funion/.playwright/package/index.js');
const fs = require('fs');

const OUT = 'D:/PM.funion/screenshots';
const errors = [];
let fails = 0;
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); if (!cond) fails++; };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const toast = async () => (await page.locator('.toast .msg').last().textContent().catch(() => '')) || '';
  const rows = () => page.locator('.b2-table tbody tr');
  const rowOf = (name) => page.locator('.b2-table tbody tr').filter({ hasText: name }).first();
  const cell = async (name, i) => (await rowOf(name).locator('td').nth(i).textContent() || '').trim();
  const kpi = async (label) => (await page.locator('.b2-kcard').filter({ hasText: label }).first().locator('.v').textContent() || '').trim();
  const query = async () => { await page.locator('.b2-actions .b2-btn.primary').click(); await page.waitForTimeout(120); };
  const reset = async () => { await page.locator('.b2-actions .b2-btn:not(.primary)').click(); await page.waitForTimeout(120); };
  const nav = async (label) => { await page.locator('.b2-nav-item').filter({ hasText: label }).click(); await page.waitForTimeout(150); };
  /* 本环境 waitForSelector 对该页不稳定（元素在 DOM 且可见仍超时），改用 count 轮询 */
  const waitFor = async (sel, ms = 15000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await page.locator(sel).count()) return;
      await page.waitForTimeout(120);
    }
    throw new Error('timeout waiting ' + sel);
  };
  /* 品控 BubbleSelect 选择：按字段标签定位 → 触发器 → body 浮层选项 */
  const field = (label) => page.locator('.b2-field').filter({ has: page.locator(`label:text-is("${label}")`) });
  const pick = async (label, option) => {
    await field(label).locator('.bselect-trigger').click();
    await waitFor('.bselect-menu');
    await page.locator('.bselect-menu .bselect-opt').filter({ hasText: option }).first().click();
    await page.waitForTimeout(100);
  };
  const pickPageSize = async (option) => {
    await page.locator('.ib-page-size .bselect-trigger').click();
    await waitFor('.bselect-menu');
    await page.locator('.bselect-menu .bselect-opt').filter({ hasText: option }).first().click();
    await page.waitForTimeout(120);
  };
  const rangeBtn = (label) => page.locator('.b2-page .qc-range-toggle button').filter({ hasText: label });

  /* ---------- A 注册与壳 ---------- */
  await page.goto('http://127.0.0.1:5173/#bee-ads-v2', { waitUntil: 'networkidle' });
  await waitFor('.b2-page');
  ok('A1 深链落地蜜蜂投流v2', await page.locator('.b2-brand .bt b').textContent() === '蜜蜂投流 v2');
  await page.locator('.top-tabs-more').click();
  await waitFor('.top-tabs-more-pop');
  const popRow = page.locator('.top-tabs-pop-row').filter({ hasText: '蜜蜂投流v2' });
  ok('A2 顶栏更多气泡含蜜蜂投流v2且选中', await popRow.count() === 1 && (await popRow.getAttribute('class')).includes('is-active'));
  const popTexts = await page.locator('.top-tabs-pop-label').allTextContents();
  ok('A3 排序紧随蜜蜂智投', popTexts.indexOf('蜜蜂投流v2') === popTexts.indexOf('蜜蜂智投') + 1);
  await shot('bee-v2-0-nav');
  /* 更多气泡仅支持点击外部关闭（无 Escape 监听）：点页面空白处收起 */
  await page.locator('.b2-title').first().click();
  await page.waitForTimeout(150);
  ok('A4 导航八项', await page.locator('.b2-nav-item').count() === 8);
  ok('A4b 策略角标=止损数4', (await page.locator('.b2-nav-item').filter({ hasText: '停投策略' }).locator('.b2-nav-count').textContent()) === '4');
  ok('A4c 推荐角标=推荐投流数5', (await page.locator('.b2-nav-item').filter({ hasText: '投流推荐' }).locator('.b2-nav-count').textContent()) === '5');
  ok('A4d 素材角标8/计划包角标4', (await page.locator('.b2-nav-item').filter({ hasText: '素材数据' }).locator('.b2-nav-count').textContent()) === '8' && (await page.locator('.b2-nav-item').filter({ hasText: '计划包' }).locator('.b2-nav-count').textContent()) === '4');
  ok('A4e 投放记录角标=待支付1', (await page.locator('.b2-nav-item').filter({ hasText: '投放记录' }).locator('.b2-nav-count').textContent()) === '1');
  ok('A4f 财务日报无角标', await page.locator('.b2-nav-item').filter({ hasText: '财务日报' }).locator('.b2-nav-count').count() === 0);
  ok('A5 KPI八卡', await page.locator('.b2-kcard').count() === 8);
  ok('A6 种子9条+品控分页', await rows().count() === 9 && (await page.locator('.ib-pageinfo').textContent()).includes('共 9 条'));

  /* ---------- A7 手指套毛利口径核算（成交ROI好看但毛利亏损） ---------- */
  ok('A7a 手指套消耗/成交', (await cell('手指套', 5)) === '216.4' && (await cell('手指套', 6)) === '510.9');
  ok('A7b 毛利率42% 毛利额214.6', (await cell('手指套', 7)).startsWith('42%') && (await cell('手指套', 8)) === '214.6');
  ok('A7c 盈亏-1.8', (await cell('手指套', 9)) === '-1.8');
  ok('A7d 成交ROI2.36 毛利ROI0.99 保本2.38', (await cell('手指套', 10)) === '2.36' && (await cell('手指套', 11)) === '0.99' && (await cell('手指套', 12)) === '2.38');
  ok('A7e 建议止损', (await cell('手指套', 3)) === '建议止损');
  ok('A8 KPI初值(结算口径)', (await kpi('累计消耗')) === '￥1475.5' && (await kpi('成交金额')) === '￥2618.5' && (await kpi('毛利额')) === '￥1470.7' && (await kpi('盈亏')) === '￥-4.8' && (await kpi('成交ROI')) === '1.77' && (await kpi('毛利ROI')) === '1.00' && (await kpi('综合保本ROI')) === '1.78' && (await kpi('建议止损')) === '4 个');
  ok('A8b 成交卡退款小字', (await page.locator('.b2-kcard').filter({ hasText: '成交金额' }).first().locator('.sub').textContent()).includes('退款 ￥45.2'));
  ok('A9 保暖护膝热点保护观察', (await cell('保暖护膝', 4)).includes('寒潮') && (await cell('保暖护膝', 3)) === '观察');
  ok('A10 银丝洗碗巾无消耗止损', (await cell('银丝洗碗巾', 3)) === '建议止损' && (await rowOf('银丝洗碗巾').locator('td').nth(3).locator('.b2-adv').getAttribute('title')).includes('无消耗'));
  ok('A11 银丝手套预算撞线止损+退款行', (await cell('银丝手套', 3)) === '建议止损' && (await rowOf('银丝手套').locator('td').nth(3).locator('.b2-adv').getAttribute('title')).includes('预算撞线') && (await cell('银丝手套', 6)).includes('483.9') && (await cell('银丝手套', 6)).includes('退款 45.2'));
  ok('A12 横幅4个计划(含预算撞线)', (await page.locator('.b2-banner').textContent()).includes('4 个计划') && (await page.locator('.b2-banner').textContent()).includes('预算撞线'));
  await shot('bee-v2-1-data');

  /* ---------- B 筛选闭环（品控气泡下拉 + 快捷时间档 + 日历自定义 + 清除即查） ---------- */
  await field('状态').locator('.bselect-trigger').click();
  await waitFor('.bselect-menu');
  await shot('bee-v2-2-filter');
  await page.locator('.bselect-menu .bselect-opt').filter({ hasText: '已暂停' }).first().click();
  await page.waitForTimeout(100);
  await query();
  ok('B1 状态气泡筛选已暂停=1条', await rows().count() === 1 && (await kpi('累计消耗')) === '￥108.7');
  await reset();
  ok('B2 重置回9条', await rows().count() === 9);
  await pick('智能建议', '建议止损');
  await query();
  ok('B3 建议止损筛选=4条(含撞线)', await rows().count() === 4);
  await reset();
  await rangeBtn('今日').click();
  await query();
  ok('B4a 快捷档今日=7条', await rows().count() === 7);
  await rangeBtn('近30天').click();
  await query();
  ok('B4b 快捷档近30天=9条', await rows().count() === 9);
  await rangeBtn('自定义').click();
  await page.locator('.b2-page .qc-date-trigger').click();
  await waitFor('.b2-page .qc-date-pop');
  await shot('bee-v2-2b-date');
  const day23 = page.locator('.b2-page .qc-cal-day').filter({ hasText: /^23$/ });
  await day23.click();
  await day23.click();
  await page.waitForTimeout(120);
  await query();
  ok('B4c 日历自定义11-23单日=1条(口罩)', await rows().count() === 1 && await rowOf('保暖口罩').count() === 1);
  await reset();
  await page.locator('.b2-filter input.b2-input').fill('手指套');
  await query();
  ok('B5a 搜索手指套=1条', await rows().count() === 1);
  await page.locator('.b2-filter .sg-clear').click();
  await page.waitForTimeout(120);
  ok('B5b 清除钮清空并立即重查=9条', await rows().count() === 9 && (await page.locator('.b2-filter input.b2-input').inputValue()) === '');
  await pick('店铺', '真子佑冯五金店');
  await query();
  ok('B6 店铺气泡筛选=2条', await rows().count() === 2);
  await reset();

  /* ---------- C 毛利率编辑→全链路重算 ---------- */
  await rowOf('手指套').locator('.b2-lnk:has-text("编辑")').click();
  await waitFor('.b2-modal');
  ok('C1 毛利编辑弹窗初值42', await page.locator('.b2-modal input[type=number]').inputValue() === '42');
  await page.locator('.b2-modal input[type=number]').fill('70');
  await page.waitForTimeout(120);
  const pv = await page.locator('.b2-preview').textContent();
  ok('C2 预览重算 毛利357.6 盈亏+141.2 毛利ROI1.65 保本1.43 继续投放', pv.includes('357.6') && pv.includes('+￥141.2') && pv.includes('1.65') && pv.includes('1.43') && pv.includes('继续投放'));
  await shot('bee-v2-3-margin');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(200);
  ok('C3 保存toast', (await toast()).includes('毛利率已更新'));
  ok('C4 行重算70%/+141.2/继续投放', (await cell('手指套', 7)).startsWith('70%') && (await cell('手指套', 9)) === '+141.2' && (await cell('手指套', 3)) === '继续投放');
  ok('C5 KPI联动 盈亏+138.3 止损3个', (await kpi('盈亏')) === '+￥138.3' && (await kpi('建议止损')) === '3 个');
  ok('C6 横幅降为3个', (await page.locator('.b2-banner').textContent()).includes('3 个计划'));
  await shot('bee-v2-4-after-margin');

  /* ---------- D 详情抽屉（护膝：热点保护核算链） ---------- */
  await rowOf('保暖护膝').locator('.b2-lnk:has-text("详情")').click();
  await waitFor('.b2-drawer');
  await page.waitForTimeout(260);
  const drText = await page.locator('.b2-drawer').textContent();
  ok('D1 抽屉核算链', drText.includes('毛利额 = ￥236.1 × 52% = ￥122.8') && drText.includes('盈亏 = ￥122.8 − ￥198.3'));
  ok('D2 抽屉热点保护判定', drText.includes('窗口保护') && drText.includes('寒潮来袭·保暖黑科技'));
  ok('D3 ROI刻度尺', await page.locator('.b2-drawer .b2-gauge .needle').count() === 1);
  ok('D4 投放与转化+转化成本行', drText.includes('投放与转化') && drText.includes('转化成本 = 消耗 / 成交单数 3 = ￥66.1') && drText.includes('￥17.0/成交单'));
  await shot('bee-v2-5-drawer');
  await page.locator('.b2-drawer .hd .x').click();
  await page.waitForTimeout(120);

  /* ---------- D5 银丝手套抽屉：退款结算口径 + 预算撞线 + 接口字段映射 ---------- */
  await rowOf('银丝手套').locator('.b2-lnk:has-text("详情")').click();
  await waitFor('.b2-drawer');
  await page.waitForTimeout(260);
  const dr2 = await page.locator('.b2-drawer').textContent();
  ok('D5a 结算成交链', dr2.includes('结算成交 = ￥483.9 − ￥45.2 = ￥438.7') && dr2.includes('毛利额 = ￥438.7 × 75% = ￥329.0'));
  ok('D5b 转化成本100/单均毛利109.7/出价18', dr2.includes('转化成本 = 消耗 / 成交单数 3 = ￥100.0') && dr2.includes('单均毛利 ￥109.7') && dr2.includes('￥18.0/成交单'));
  ok('D5c 预算使用100%已撞线+规则', dr2.includes('100.0%') && dr2.includes('已撞线') && dr2.includes('消耗达300元自动关停') && dr2.includes('预算撞线：消耗 ￥300.0 已达日预算 ￥300.0'));
  ok('D5d 接口字段映射六字段', ['cost', 'order_amount', 'refund_amount', 'daily_budget', 'bid_amount', 'optimization_goal'].every((f) => dr2.includes(f)) && dr2.includes('数据来源：微信营销开放接口'));
  await page.locator('.b2-drawer .bd').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await page.waitForTimeout(200);
  await shot('bee-v2-5b-drawer-api');
  await page.locator('.b2-drawer .hd .x').click();
  await page.waitForTimeout(120);

  /* ---------- E 停投/恢复/一键智能停投 ---------- */
  await rowOf('手指套').locator('.b2-lnk:has-text("停投")').click();
  await waitFor('.b2-modal');
  ok('E1 停投确认含盈亏', (await page.locator('.b2-modal').textContent()).includes('+￥141.2'));
  await page.locator('.b2-modal .ft .b2-btn.danger').click();
  await page.waitForTimeout(200);
  ok('E2 停投后已暂停/已停投/可恢复', (await cell('手指套', 2)) === '已暂停' && (await cell('手指套', 3)) === '已停投' && await rowOf('手指套').locator('.b2-lnk:has-text("恢复")').count() === 1);
  await shot('bee-v2-6-stopped');
  await rowOf('手指套').locator('.b2-lnk:has-text("恢复")').click();
  await page.waitForTimeout(200);
  ok('E3 恢复后继续投放', (await cell('手指套', 2)) === '投放中' && (await cell('手指套', 3)) === '继续投放');
  await page.locator('.b2-banner .b2-btn.danger').click();
  await waitFor('.b2-modal');
  ok('E4 批量弹窗列3个止损计划(含撞线)', await page.locator('.b2-modal .b2-aff-row').count() === 3 && (await page.locator('.b2-modal').textContent()).includes('银丝手套'));
  await shot('bee-v2-7-batch');
  await page.locator('.b2-modal .ft .b2-btn.danger').click();
  await page.waitForTimeout(250);
  ok('E5 批量停投toast', (await toast()).includes('已智能停投 3 个计划'));
  ok('E6 三计划已暂停且横幅消失', (await cell('桌面收纳架', 2)) === '已暂停' && (await cell('银丝洗碗巾', 2)) === '已暂停' && (await cell('银丝手套', 2)) === '已暂停' && await page.locator('.b2-banner').count() === 0);
  await shot('bee-v2-8-after-batch');
  await rowOf('桌面收纳架').locator('.b2-lnk:has-text("恢复")').click();
  await rowOf('银丝洗碗巾').locator('.b2-lnk:has-text("恢复")').click();
  await page.waitForTimeout(200);
  ok('E7 恢复后横幅回归2个', (await page.locator('.b2-banner').textContent()).includes('2 个计划'));

  /* ---------- F 策略页实时生效 ---------- */
  await nav('停投策略');
  ok('F1 策略参数默认值', (await page.locator('.b2-param-val').allTextContents()).join('|') === '0.80|15%|2时0分|￥50.0');
  const legend = await page.locator('.b2-pv-tabs').textContent();
  ok('F2 分布 止损2/观察2/继续2/非投放3', legend.includes('建议止损 2') && legend.includes('观察 2') && legend.includes('继续投放 2') && legend.includes('非投放中 3'));
  ok('F2b 自动停投说明含预算撞线', (await page.locator('.b2-param').first().textContent()).includes('日预算撞线'));
  await page.locator('.b2-pv-tab').filter({ hasText: '观察' }).click();
  await page.waitForTimeout(150);
  ok('F2c 观察分组=2行且全观察', await page.locator('.b2-pv-row').count() === 2 && await page.locator('.b2-pv-row.k-watch').count() === 2);
  await page.locator('.b2-pv-dist button').nth(0).click();
  await page.waitForTimeout(150);
  ok('F2d 占比条点击止损联动+其余段置灰', await page.locator('.b2-pv-row.k-stop').count() === 2 && await page.locator('.b2-pv-dist button.dim').count() === 3);
  await page.locator('.b2-pv-tab').filter({ hasText: '全部' }).click();
  await page.waitForTimeout(150);
  const pvRows = page.locator('.b2-pv-row');
  const pvAll = (await pvRows.allTextContents()).join('|');
  ok('F2e 全部9行+指标chips+热点保护+非投放状态', await pvRows.count() === 9 && pvAll.includes('毛利ROI') && pvAll.includes('止损线') && pvAll.includes('热点保护') && pvAll.includes('计划状态'));
  await shot('bee-v2-9-strategy');
  await page.locator('.b2-param .b2-range').first().evaluate((el) => { el.value = '0.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(150);
  const legend2 = await page.locator('.b2-pv-tabs').textContent();
  ok('F3 止损系数0.5→收纳架转观察(止损1/观察3)', legend2.includes('建议止损 1') && legend2.includes('观察 3') && (await page.locator('.b2-param-val').first().textContent()) === '0.50');
  await page.locator('.b2-param .b2-switch').nth(1).click();
  await page.waitForTimeout(150);
  ok('F4 关闭热点保护→护膝止损(2个)', (await page.locator('.b2-pv-tabs').textContent()).includes('建议止损 2'));
  await page.locator('.b2-param .b2-range').first().evaluate((el) => { el.value = '1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('.b2-param .b2-range').nth(1).evaluate((el) => { el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  for (let i = 0; i < 4; i++) await page.locator('.b2-param .b2-step').nth(1).locator('button').first().click();
  await page.waitForTimeout(150);
  await page.locator('.b2-pv-tab').filter({ hasText: '观察' }).click();
  await page.waitForTimeout(150);
  ok('F4b 系数1+目标0+门槛10+保护关→观察0+空态', (await page.locator('.b2-pv-tabs').textContent()).includes('观察 0') && (await page.locator('.b2-pv-empty').textContent()).includes('暂无该判定'));
  await page.locator('.b2-pv-tab').filter({ hasText: '全部' }).click();
  await page.waitForTimeout(150);
  await page.locator('.b2-param .b2-switch').nth(1).click();
  await page.locator('.b2-param .b2-range').first().evaluate((el) => { el.value = '0.8'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(150);
  const logText = await page.locator('.b2-log').textContent();
  ok('F5 决策日志留痕', logText.includes('毛利率调整') && logText.includes('手动停投') && logText.includes('智能止损') && logText.includes('恢复投放'));
  await shot('bee-v2-10-log');
  await page.locator('.b2-headacts .b2-btn').click();
  await page.waitForTimeout(150);
  ok('F6 恢复默认', (await page.locator('.b2-param-val').allTextContents()).join('|') === '0.80|15%|2时0分|￥50.0' && (await toast()).includes('恢复默认'));

  /* ---------- G 热点风向v2（筛选面板+看板+富表格+抽屉+批量保护） ---------- */
  await nav('热点风向');
  await waitFor('.b2-hot-table');
  ok('G1 话题池13条/首视10行', (await page.locator('.ib-pageinfo').textContent()).includes('13') && await page.locator('.b2-hot-table tbody tr').count() === 10);
  ok('G2 看板五卡13/13/67.8/15%/3', (await page.locator('.b2-hboard .c .v').allTextContents()).join('|') === '13|13|67.8|15%|3');
  await page.waitForTimeout(2800);
  await shot('bee-v2-11-hot');
  await page.locator('.b2-hchip').filter({ hasText: '已结束' }).click();
  await page.waitForTimeout(150);
  ok('G6 窗口视图已结束=7', await page.locator('.b2-hot-table tbody tr').count() === 7);
  await page.locator('.b2-hchip').filter({ hasText: '全部' }).first().click();
  await page.waitForTimeout(150);
  await page.locator('.b2-hslider input').evaluate((el) => { el.value = '70'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('.b2-hf-row .b2-btn.primary').click();
  await page.waitForTimeout(150);
  ok('G7 最低热度70→6条', await page.locator('.b2-hot-table tbody tr').count() === 6);
  await page.locator('.b2-hf-row .b2-btn').filter({ hasText: '重置' }).click();
  await page.waitForTimeout(150);
  await page.locator('.b2-hf-row input[placeholder="话题名 / 话题ID"]').fill('挑战');
  await page.locator('.b2-hf-row .b2-btn.primary').click();
  await page.waitForTimeout(150);
  ok('G8 搜索挑战=1条', await page.locator('.b2-hot-table tbody tr').count() === 1 && (await page.locator('.b2-hot-table tbody tr').textContent()).includes('年终大扫除挑战'));
  await page.locator('.b2-hf-row .b2-btn').filter({ hasText: '重置' }).click();
  await page.waitForTimeout(150);
  await page.locator('.b2-hot-table th.sortable').first().click();
  await page.waitForTimeout(150);
  ok('G9 热度升序首行元旦41.3', (await page.locator('.b2-hot-table tbody tr').first().textContent()).includes('元旦'));
  await page.locator('.b2-hot-table th.sortable').first().click();
  await page.waitForTimeout(150);
  const rowHot = (name) => page.locator('.b2-hot-table tbody tr').filter({ hasText: name });
  await rowHot('寒潮来袭').locator('input[type=checkbox]').click();
  await rowHot('年终大扫除').locator('input[type=checkbox]').click();
  ok('G10 批量栏已选2', (await page.locator('.b2-bulkbar').textContent()).includes('2'));
  await page.locator('.b2-bulkbar .b2-btn').filter({ hasText: '停用保护' }).click();
  await page.waitForTimeout(200);
  ok('G10b 批量停用toast', (await toast()).includes('已批量停用 2 个话题'));
  ok('G10c 两行保护已关', !(await rowHot('寒潮来袭').locator('.b2-switch.on').count()) && !(await rowHot('年终大扫除').locator('.b2-switch.on').count()));
  await rowHot('寒潮来袭').locator('input[type=checkbox]').click();
  await rowHot('年终大扫除').locator('input[type=checkbox]').click();
  await page.locator('.b2-bulkbar .b2-btn').filter({ hasText: '启用保护' }).click();
  await page.waitForTimeout(200);
  ok('G10d 批量启用复原', await rowHot('寒潮来袭').locator('.b2-switch.on').count() === 1 && await rowHot('年终大扫除').locator('.b2-switch.on').count() === 1);
  await rowHot('寒潮来袭').locator('.b2-switch').click();
  await page.waitForTimeout(200);
  ok('G3 停用寒潮toast', (await toast()).includes('窗口保护已停用'));
  await nav('投放数据');
  ok('G4 保暖护膝失去保护转止损', (await cell('保暖护膝', 3)) === '建议止损' && (await cell('保暖护膝', 4)) === '—');
  await shot('bee-v2-12-hot-off');
  await nav('热点风向');
  await rowHot('寒潮来袭').locator('.b2-switch').click();
  await page.waitForTimeout(200);
  await nav('投放数据');
  ok('G5 重新启用回到观察', (await cell('保暖护膝', 3)) === '观察' && (await cell('保暖护膝', 4)).includes('寒潮'));
  await nav('热点风向');
  await rowHot('寒潮来袭').dblclick();
  await waitFor('.b2-drawer');
  const drHot = await page.locator('.b2-drawer').textContent();
  ok('G11 抽屉五区块+曲线+覆盖计划', drHot.includes('热度概览') && drHot.includes('热度曲线') && drHot.includes('热度依据') && drHot.includes('覆盖投放中计划') && drHot.includes('窗口保护') && drHot.includes('9.6') && drHot.includes('加热鞋垫'));
  await page.waitForTimeout(2800);
  await shot('bee-v2-11b-hot-drawer');
  await page.locator('.b2-drawer .b2-ht-project .b2-btn').click();
  await page.waitForTimeout(200);
  ok('G12 抽屉前往停投策略', await page.locator('.b2-strategy').count() === 1);
  await nav('热点风向');
  await page.locator('.b2-hview button').nth(1).click();
  await page.waitForTimeout(150);
  ok('G13 卡片视图13卡', await page.locator('.b2-topic').count() === 13);
  await shot('bee-v2-11c-hot-cards');
  await page.locator('.b2-hview button').nth(0).click();
  await page.waitForTimeout(150);
  await page.locator('.ib-pagebtn').filter({ hasText: '2' }).first().click();
  await page.waitForTimeout(150);
  ok('G14 第2页=3行', await page.locator('.b2-hot-table tbody tr').count() === 3);
  await page.locator('.ib-pagebtn').filter({ hasText: '1' }).first().click();
  await page.waitForTimeout(150);

  /* ---------- H 创建(出价校验)/分页/刷新/导出 ---------- */
  await nav('投放数据');
  await page.locator('.b2-headacts .b2-btn.primary').click();
  await waitFor('.b2-modal');
  await page.locator('.b2-modal input[placeholder="如：保暖手套"]').fill('保暖手套');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(250);
  ok('H1 创建后10条且新计划观察', await rows().count() === 10 && (await cell('保暖手套', 2)) === '投放中' && (await cell('保暖手套', 3)) === '观察');
  await shot('bee-v2-13-created');
  await page.locator('.b2-headacts .b2-btn.primary').click();
  await waitFor('.b2-modal');
  await page.locator('.b2-modal input[placeholder="如：保暖手套"]').fill('保暖耳罩');
  await page.locator('.b2-modal input[type=number]').nth(0).fill('0');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(200);
  ok('H1b 出价0拦截', (await toast()).includes('出价需大于 0') && await page.locator('.b2-modal').count() === 1);
  await page.locator('.b2-modal input[type=number]').nth(0).fill('1.5');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(250);
  ok('H1c 第二计划创建=11条', await rows().count() === 11 && await rowOf('保暖耳罩').count() === 1);
  /* 品控 ib-pagination：每页条数气泡 + 页码 + 前往 */
  ok('H2a 分页共11条', (await page.locator('.ib-pageinfo').textContent()).includes('共 11 条'));
  await pickPageSize('10条/页');
  ok('H2b 10条/页→首页10条两页码', await rows().count() === 10 && await page.locator('.ib-pages .ib-pagebtn:not(.nav)').count() === 2);
  await page.locator('.ib-pages .ib-pagebtn:not(.nav)').filter({ hasText: /^2$/ }).click();
  await page.waitForTimeout(120);
  ok('H2c 第2页=1条(暖手宝)', await rows().count() === 1 && await rowOf('暖手宝').count() === 1);
  await shot('bee-v2-13b-pager');
  await page.locator('.ib-jump-input').fill('1');
  await page.locator('.ib-jump-input').press('Enter');
  await page.waitForTimeout(120);
  ok('H2d 前往1页=10条', await rows().count() === 10);
  await pickPageSize('20条/页');
  ok('H2e 回20条/页=11条', await rows().count() === 11);
  await page.locator('.b2-headacts .b2-btn:has-text("刷新")').click();
  await page.waitForTimeout(250);
  ok('H3 刷新toast', (await toast()).includes('已同步最新投放数据'));
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.b2-headacts .b2-btn:has-text("导出")').click(),
  ]);
  ok('H4a 导出CSV文件名', dl.suggestedFilename() === '蜜蜂投流v2-投放数据.csv');
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok('H4b 导出含退款/结算/出价/链路列与11行数据', csv.includes('退款金额') && csv.includes('结算成交金额') && csv.includes('出价') && csv.includes('转化链路') && csv.includes('私域LTV ROI') && csv.includes('银丝手套') && csv.split('\n').length === 12);

  /* ---------- J 持久化 ---------- */
  await page.goto('http://127.0.0.1:5173/#bee-ads-v2', { waitUntil: 'networkidle' });
  await waitFor('.b2-page');
  ok('J1 重开保留毛利编辑与两个新建计划', await rows().count() === 11 && (await cell('手指套', 7)).startsWith('70%') && await rowOf('保暖手套').count() === 1 && await rowOf('保暖耳罩').count() === 1);

  /* ---------- K 响应式 ---------- */
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.waitForTimeout(200);
  const kcols = await page.locator('.b2-kcards').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  ok('K1 1100px KPI两列', kcols === 2);
  await page.setViewportSize({ width: 860, height: 900 });
  await page.waitForTimeout(200);
  const siderW = await page.locator('.b2-sider').evaluate((el) => el.getBoundingClientRect().width);
  const bodyOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok('K2 860px 侧栏收为图标轨且无横向溢出', siderW <= 65 && bodyOverflow);
  await shot('bee-v2-14-narrow');
  await page.setViewportSize({ width: 1600, height: 950 });

  /* ---------- L 原蜜蜂智投不受影响 ---------- */
  await page.goto('http://127.0.0.1:5173/?v2check=1#beezhitou', { waitUntil: 'networkidle' });
  await waitFor('iframe.bee-frame');
  ok('L1 蜜蜂智投iframe正常', await page.locator('iframe.bee-frame').count() === 1);

  /* ---------- P 投流推荐（运营中心联动 + 五维推荐值 + 画像抽屉 + 一键创建） ---------- */
  await page.goto('http://127.0.0.1:5173/?pick=1#bee-ads-v2', { waitUntil: 'networkidle' });
  await waitFor('.b2-page');
  await nav('投流推荐');
  ok('P1 导航八项且推荐角标5', await page.locator('.b2-nav-item').count() === 8 && (await page.locator('.b2-nav-item').filter({ hasText: '投流推荐' }).locator('.b2-nav-count').textContent()) === '5');
  ok('P2 KPI 候选10/推荐5/谨慎3/不建议2', (await kpi('候选商品')) === '10' && (await kpi('推荐投流')) === '5' && (await kpi('谨慎投流')) === '3' && (await kpi('不建议投流')) === '2');
  const firstRow = await rows().first().textContent();
  ok('P3 推荐值降序首位煲汤过滤袋92.3', firstRow.includes('煲汤') && firstRow.includes('92.3') && firstRow.includes('推荐投流'));
  ok('P3b 次位竹牙签91.0', (await rows().nth(1).textContent()).includes('91.0'));
  await shot('bee-v2-15-pick');
  await pick('推荐档位', '不建议投流');
  await query();
  ok('P4 档位不建议=2条(松紧带/衣架)', await rows().count() === 2 && (await rows().allTextContents()).join('|').includes('松紧带') && (await rows().allTextContents()).join('|').includes('衣架'));
  await reset();
  await pick('投放店铺', '朋意绾羌百货店');
  await query();
  ok('P4b 店铺筛选=3条', await rows().count() === 3);
  await reset();
  await pick('热点命中', '命中热点');
  await query();
  ok('P4c 命中热点=7条', await rows().count() === 7);
  await reset();
  /* 标题行搜索：icon 展开 → Enter 生效 → 清除即查 */
  await page.locator('.b2-ps-fold').click();
  await waitFor('.b2-ps-box input');
  await page.locator('.b2-ps-box input').fill('耳罩');
  await page.locator('.b2-ps-box input').press('Enter');
  await page.waitForTimeout(150);
  ok('P5 搜索耳罩=1条', await rows().count() === 1 && (await rows().first().textContent()).includes('毛绒'));
  await page.locator('.b2-ps-box .sg-clear').click();
  await page.waitForTimeout(150);
  ok('P5b 清除即查回10条', await rows().count() === 10);
  /* 画像抽屉：商品画像 + 店铺人群 + 五维拆解 + 投放建议 */
  await rowOf('毛绒').locator('.b2-lnk:has-text("详情")').click();
  await waitFor('.b2-drawer');
  await page.waitForTimeout(260);
  const pk = await page.locator('.b2-drawer').textContent();
  ok('P6a 抽屉四区块+卖点+客户画像', pk.includes('商品画像') && pk.includes('投放店铺人群画像') && pk.includes('适合度拆解') && pk.includes('投放建议') && pk.includes('加绒加厚') && pk.includes('学生与骑行通勤族'));
  ok('P6b 人群画像 女78%+年龄5档+地域', pk.includes('女 78%') && await page.locator('.b2-drawer .b2-pk-ages .col').count() === 5 && await page.locator('.b2-drawer .b2-pk-gender i').count() === 2 && pk.includes('华东'));
  ok('P6c 五维拆解+总分80.9+推荐档', await page.locator('.b2-drawer .b2-pk-dim').count() === 5 && pk.includes('80.9') && pk.includes('权重 30') && pk.includes('运营中心·上品推荐'));
  ok('P6d 选品来源标注运营中心', pk.includes('选品来源：运营中心 · 上品推荐') && pk.includes('2026-10-25'));
  await shot('bee-v2-16-pick-drawer');
  await page.locator('.b2-drawer .bd').evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await page.waitForTimeout(200);
  await shot('bee-v2-16b-pick-drawer-dims');
  /* 一键创建：跨页带入投放数据页创建弹窗并预填 */
  await page.locator('.b2-drawer .ft .b2-btn.primary').click();
  await waitFor('.b2-modal');
  await page.waitForTimeout(200);
  ok('P8a 跳转投放数据且弹窗预填', await page.locator('.b2-title').first().textContent() === '投放数据' && (await page.locator('.b2-modal input[placeholder="如：保暖手套"]').inputValue()) === '毛绒耳罩');
  ok('P8b 预填出价14/预算500/毛利率58', (await page.locator('.b2-modal input[type=number]').nth(0).inputValue()) === '14' && (await page.locator('.b2-modal input[type=number]').nth(1).inputValue()) === '500' && (await page.locator('.b2-modal input[type=number]').nth(2).inputValue()) === '58');
  await shot('bee-v2-17-pick-create');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(250);
  ok('P8c 创建成功=12条且店铺/类目带入', await rows().count() === 12 && (await cell('毛绒耳罩', 1)) === '朋意瑞鹤家居好物');
  /* 不建议档：创建入口禁用 */
  await nav('投流推荐');
  await rowOf('衣架').locator('.b2-lnk:has-text("详情")').click();
  await waitFor('.b2-drawer');
  await page.waitForTimeout(260);
  ok('P9 不建议档一键创建禁用', await page.locator('.b2-drawer .ft .b2-btn.primary').isDisabled() && (await page.locator('.b2-drawer').textContent()).includes('不建议投流'));
  await page.locator('.b2-drawer .hd .x').click();
  await page.waitForTimeout(120);
  ok('P9b 行级创建计划置灰', (await rowOf('衣架').locator('.b2-lnk:has-text("创建计划")').getAttribute('class')).includes('disabled'));
  /* 热点启停 → 推荐值实时重算 */
  await nav('热点风向');
  await page.locator('.b2-hot-table tbody tr').filter({ hasText: '寒潮来袭' }).locator('.b2-switch').click();
  await page.waitForTimeout(200);
  await nav('投流推荐');
  ok('P7 寒潮停用→推荐降为2', (await kpi('推荐投流')) === '2' && (await kpi('谨慎投流')) === '6');
  await shot('bee-v2-18-pick-hotoff');
  await nav('热点风向');
  await page.locator('.b2-hot-table tbody tr').filter({ hasText: '寒潮来袭' }).locator('.b2-switch').click();
  await page.waitForTimeout(200);
  await nav('投流推荐');
  ok('P7b 重新启用→推荐回5', (await kpi('推荐投流')) === '5');
  /* 跨模块跳转运营中心 */
  await page.locator('.b2-headacts .b2-btn:has-text("运营中心")').click();
  await waitFor('.ops-center');
  ok('P10 前往运营中心成功', await page.locator('.ops-center').count() === 1);

  /* ---------- FW 分析框架结合（两层ROI/转化链路/迭代动作/素材形式/画像决策方式；不新建计划/不删素材/不动计划包） ---------- */
  await page.goto('http://127.0.0.1:5173/?fw=1#bee-ads-v2', { waitUntil: 'networkidle' });
  await waitFor('.b2-page');
  /* FW1 收纳架抽屉：首单毛利亏损，私域复购毛利固定 ￥120（成交单数×沉淀率×单客复购毛利，不随刷新漂移） */
  await rowOf('桌面收纳架').locator('.b2-lnk:has-text("详情")').click();
  await waitFor('.b2-drawer');
  await page.waitForTimeout(260);
  const drFw = await page.locator('.b2-drawer').textContent();
  ok('FW1a 两层算账区块+私域复购毛利120', drFw.includes('两层算账（首单 + 私域LTV）') && drFw.includes('私域复购毛利 = 成交单数 2 × 沉淀率 50% × 单客复购毛利 ￥120.0 = ￥120.0'));
  ok('FW1b 转化链路企微私域+沉淀率+双ROI行', drFw.includes('企微私域 · 沉淀率 50%') && drFw.includes('首单毛利ROI') && drFw.includes('私域LTV ROI') && drFw.includes('两层盈亏'));
  ok('FW1c 迭代动作四入口', drFw.includes('迭代动作') && drFw.includes('换素材 · 素材库') && drFw.includes('扩人群 · 投流推荐') && drFw.includes('调出价') && drFw.includes('换品 · 创建计划'));
  await shot('bee-v2-24-fw-two-layer');
  /* FW2 调出价：初值/单位/0值拦截/保存留痕（历史消耗不变） */
  await page.locator('.b2-drawer .b2-iter .b2-lnk:has-text("调出价")').click();
  await waitFor('.b2-modal');
  ok('FW2a 出价弹窗初值14+成交单单位', await page.locator('.b2-modal input[type=number]').inputValue() === '14' && (await page.locator('.b2-modal').textContent()).includes('/成交单'));
  await page.locator('.b2-modal input[type=number]').fill('0');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(150);
  ok('FW2b 出价0拦截', (await toast()).includes('出价需大于 0') && await page.locator('.b2-modal').count() === 1);
  await page.locator('.b2-modal input[type=number]').fill('15');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(200);
  ok('FW2c 出价保存toast', (await toast()).includes('「桌面收纳架」出价已更新为 ￥15.0/成交单'));
  await page.locator('.b2-drawer .hd .x').click();
  await page.waitForTimeout(120);
  /* FW3 策略页「私域LTV计入判定」开关：收纳架止损→继续投放，分布相对增减（刷新漂移安全），用后复原 */
  await nav('停投策略');
  const fwRow = page.locator('.b2-pv-row').filter({ hasText: '桌面收纳架' });
  const fwCnt = (t, label) => parseInt((t.match(new RegExp(`${label} (\\d+)`)) || [])[1] || '0', 10);
  const fwBefore = await page.locator('.b2-pv-tabs').textContent();
  ok('FW3a 默认首单口径收纳架止损', (await fwRow.getAttribute('class')).includes('k-stop'));
  await page.locator('.b2-param .b2-switch').nth(2).click();
  await page.waitForTimeout(150);
  const fwAfter = await page.locator('.b2-pv-tabs').textContent();
  ok('FW3b LTV计入→收纳架继续投放+LTV ROI chip', (await fwRow.getAttribute('class')).includes('k-keep') && (await fwRow.textContent()).includes('私域LTV ROI'));
  ok('FW3c 分布止损-1/继续+1', fwCnt(fwAfter, '建议止损') === fwCnt(fwBefore, '建议止损') - 1 && fwCnt(fwAfter, '继续投放') === fwCnt(fwBefore, '继续投放') + 1);
  await shot('bee-v2-25-fw-ltv');
  ok('FW3d 决策日志出价调整留痕', (await page.locator('.b2-log').textContent()).includes('出价调整'));
  await page.locator('.b2-param .b2-switch').nth(2).click();
  await page.waitForTimeout(150);
  const fwRestored = await page.locator('.b2-pv-tabs').textContent();
  ok('FW3e 复原首单口径分布回退', (await fwRow.getAttribute('class')).includes('k-stop') && fwCnt(fwRestored, '建议止损') === fwCnt(fwBefore, '建议止损'));
  /* FW4 换素材：跨页预填商品搜索（加热鞋垫仅1条素材） */
  await nav('投放数据');
  await rowOf('加热鞋垫').locator('.b2-lnk:has-text("详情")').click();
  await waitFor('.b2-drawer');
  await page.waitForTimeout(200);
  await page.locator('.b2-drawer .b2-iter .b2-lnk:has-text("换素材")').click();
  await page.waitForTimeout(250);
  ok('FW4a 换素材→素材页预填搜索', await page.locator('.b2-title').first().textContent() === '素材数据' && (await page.locator('.b2-headacts .b2-isearch input').inputValue()) === '加热鞋垫');
  ok('FW4b 预填筛选=1行恒温实拍', await page.locator('.b2-mt-table tbody tr').count() === 1 && (await page.locator('.b2-mt-table tbody tr').textContent()).includes('加热鞋垫恒温实拍'));
  await shot('bee-v2-26-fw-material-preset');
  /* FW5 素材形式+迭代建议（roiG≥1 健康分支：沿用衍生或前3秒留人，随刷新漂移二选一） */
  await page.locator('.b2-mt-table tbody tr').dblclick();
  await waitFor('.b2-drawer');
  const drFwMt = await page.locator('.b2-drawer').textContent();
  ok('FW5a 素材形式测评', drFwMt.includes('素材形式') && drFwMt.includes('测评'));
  ok('FW5b 迭代建议给出形式动作', drFwMt.includes('迭代建议') && (drFwMt.includes('沿用「测评」做衍生迭代') || drFwMt.includes('建议优化前 3 秒留人')));
  await page.waitForTimeout(260);
  await shot('bee-v2-27-fw-material-advice');
  await page.locator('.b2-drawer .hd .x').click();
  await page.waitForTimeout(120);
  await page.locator('.b2-headacts .b2-isearch .clr').click();
  await page.waitForTimeout(120);
  ok('FW5c 清除回8行', await page.locator('.b2-mt-table tbody tr').count() === 8);
  /* FW6 扩人群：推荐页画像决策方式/年龄前置 + 建议链路 */
  await nav('投放数据');
  await rowOf('加热鞋垫').locator('.b2-lnk:has-text("详情")').click();
  await waitFor('.b2-drawer');
  await page.waitForTimeout(200);
  await page.locator('.b2-drawer .b2-iter .b2-lnk:has-text("扩人群")').click();
  await page.waitForTimeout(250);
  ok('FW6a 扩人群→投流推荐页', await page.locator('.b2-title').first().textContent() === '投流推荐');
  await rowOf('煲汤').locator('.b2-lnk:has-text("详情")').click();
  await waitFor('.b2-drawer');
  await page.waitForTimeout(260);
  const drFwPk = await page.locator('.b2-drawer').textContent();
  ok('FW6b 决策方式价格驱动+建议链路企微私域', drFwPk.includes('决策方式') && drFwPk.includes('价格驱动') && drFwPk.includes('建议链路：企微私域'));
  const fwOrder = await page.locator('.b2-drawer').evaluate((el) => {
    const labels = [...el.querySelectorAll('.b2-pk-block .b2-fl')].map((x) => x.textContent);
    return labels.indexOf('年龄分布') < labels.indexOf('性别结构') && labels.indexOf('决策方式') < labels.indexOf('性别结构');
  });
  ok('FW6c 年龄/决策方式先于性别', fwOrder);
  await shot('bee-v2-28-fw-persona');
  await page.locator('.b2-drawer .hd .x').click();
  await page.waitForTimeout(120);
  /* FW7 竹牙签一键创建：链路预填企微私域+沉淀率30/复购毛利45；切链路收起私域输入（不占出价/预算/毛利率序位）；取消不创建 */
  await rowOf('竹牙签').locator('.b2-lnk:has-text("创建计划")').click();
  await waitFor('.b2-modal');
  await page.waitForTimeout(200);
  ok('FW7a 预填转化链路企微私域', (await page.locator('.b2-modal .b2-fm').filter({ hasText: '转化链路' }).locator('.bselect-trigger').textContent()).includes('企微私域'));
  ok('FW7b 私域参数预填30/45', (await page.locator('.b2-modal input[type=number]').nth(3).inputValue()) === '30' && (await page.locator('.b2-modal input[type=number]').nth(4).inputValue()) === '45');
  await shot('bee-v2-29-fw-create-link');
  await page.locator('.b2-modal .b2-fm').filter({ hasText: '转化链路' }).locator('.bselect-trigger').click();
  await waitFor('.bselect-menu');
  await page.locator('.bselect-menu .bselect-opt').filter({ hasText: '小店商详' }).first().click();
  await page.waitForTimeout(120);
  ok('FW7c 切链路收起私域输入', await page.locator('.b2-modal input[type=number]').count() === 3);
  await page.locator('.b2-modal .ft .b2-btn:not(.primary)').click();
  await page.waitForTimeout(120);
  ok('FW7d 取消不创建', await page.locator('.b2-modal').count() === 0);

  /* ---------- MT 素材数据（同源聚合 + 类型/部门筛选 + 搜索 + 排序 + 抽屉 + 删除闭环） ---------- */
  const money = (s) => parseFloat(String(s).replace(/[￥+,]/g, '')) || 0;
  await page.goto('http://127.0.0.1:5173/#bee-ads-v2', { waitUntil: 'networkidle' });
  await waitFor('.b2-page');
  await nav('素材数据');
  await waitFor('.b2-mt-table');
  ok('MT1 种子8素材+类型胶囊6视频/2图片', await page.locator('.b2-mt-table tbody tr').count() === 8 && (await page.locator('.b2-mt-tabs').textContent()).includes('视频 6') && (await page.locator('.b2-mt-tabs').textContent()).includes('图片 2'));
  /* 同源对账：素材指标＝关联计划实时值（投放数据页刷新后仍一致） */
  await nav('投放数据');
  const dataSpend = await cell('手指套', 5);
  const dataGross = await cell('手指套', 8);
  const dataRoiG = await cell('手指套', 11);
  await nav('素材数据');
  const mtRow = page.locator('.b2-mt-table tbody tr').filter({ hasText: '手指套防滑耐磨实拍素材' });
  ok('MT2 素材消耗/毛利/毛利ROI与计划逐字段同源', (await mtRow.locator('td').nth(3).textContent()).trim() === dataSpend && (await mtRow.locator('td').nth(5).textContent()).trim() === dataGross && (await mtRow.locator('td').nth(6).textContent()).trim() === dataRoiG);
  await page.locator('.b2-mt-tabs .b2-pv-tab').filter({ hasText: '视频' }).click();
  await page.waitForTimeout(120);
  ok('MT3a 视频tab=6行', await page.locator('.b2-mt-table tbody tr').count() === 6);
  await page.locator('.b2-mt-tabs .b2-pv-tab').filter({ hasText: '图片' }).click();
  await page.waitForTimeout(120);
  ok('MT3b 图片tab=2行', await page.locator('.b2-mt-table tbody tr').count() === 2);
  await page.locator('.b2-mt-tabs .b2-pv-tab').filter({ hasText: '全部' }).click();
  await page.waitForTimeout(120);
  await page.locator('.b2-mt-dept .bselect-trigger').click();
  await waitFor('.bselect-menu');
  await page.locator('.bselect-menu .bselect-opt').filter({ hasText: '运营二部' }).first().click();
  await page.waitForTimeout(120);
  ok('MT4 部门筛选二部=3行', await page.locator('.b2-mt-table tbody tr').count() === 3);
  await page.locator('.b2-mt-dept .bselect-trigger').click();
  await waitFor('.bselect-menu');
  await page.locator('.bselect-menu .bselect-opt').filter({ hasText: '全部' }).first().click();
  await page.waitForTimeout(120);
  await page.locator('.b2-headacts .b2-isearch button').first().click();
  await page.locator('.b2-headacts .b2-isearch input').fill('护膝');
  await page.waitForTimeout(120);
  ok('MT5a 搜索护膝=1行', await page.locator('.b2-mt-table tbody tr').count() === 1 && (await page.locator('.b2-mt-table tbody tr').textContent()).includes('寒潮保暖护膝实测'));
  await page.locator('.b2-headacts .b2-isearch .clr').click();
  await page.waitForTimeout(120);
  ok('MT5b 清除回8行且搜索收起', await page.locator('.b2-mt-table tbody tr').count() === 8 && await page.locator('.b2-headacts .b2-isearch input').count() === 0);
  await page.locator('.b2-mt-table th.sortable').filter({ hasText: '毛利ROI' }).click();
  await page.waitForTimeout(120);
  const roiAsc = await page.locator('.b2-mt-table tbody tr').evaluateAll((trs) => trs.map((tr) => parseFloat(tr.querySelectorAll('td')[6].textContent || '0') || 0));
  ok('MT6 毛利ROI升序全表非递减', roiAsc.length === 8 && roiAsc.every((v, i) => i === 0 || v >= roiAsc[i - 1]));
  await page.locator('.b2-mt-table th.sortable').filter({ hasText: '毛利ROI' }).click();
  await page.waitForTimeout(120);
  await page.locator('.b2-mt-table tbody tr').filter({ hasText: '寒潮保暖护膝实测' }).dblclick();
  await waitFor('.b2-drawer');
  const drMt = await page.locator('.b2-drawer').textContent();
  ok('MT7 抽屉四区块+关联计划+素材形式+迭代建议', drMt.includes('素材概览') && drMt.includes('成交与毛利') && drMt.includes('互动与组件') && drMt.includes('关联投放中计划') && drMt.includes('保暖护膝-商品成交') && drMt.includes('素材形式') && drMt.includes('测评') && drMt.includes('迭代建议'));
  await shot('bee-v2-19-material-drawer');
  await page.locator('.b2-drawer .hd .x').click();
  await page.waitForTimeout(120);
  const [dlMt] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.b2-headacts .b2-btn:has-text("导出")').click(),
  ]);
  const csvMt = fs.readFileSync(await dlMt.path(), 'utf8');
  ok('MT8 导出CSV 8行+结算列+素材形式', dlMt.suggestedFilename() === '蜜蜂投流v2-素材数据.csv' && csvMt.includes('结算成交金额') && csvMt.includes('素材形式') && csvMt.split('\n').length === 9);
  await page.locator('.b2-mt-table tbody tr').filter({ hasText: '银丝洗碗巾' }).locator('.b2-lnk.danger').click();
  await waitFor('.b2-modal');
  ok('MT9a 删除确认含素材名', (await page.locator('.b2-modal').textContent()).includes('银丝洗碗巾去污实测'));
  await page.locator('.b2-modal .ft .b2-btn.danger').click();
  await page.waitForTimeout(200);
  ok('MT9b 单删toast+7行', (await toast()).includes('已删除 1 个素材') && await page.locator('.b2-mt-table tbody tr').count() === 7);
  await page.locator('.b2-mt-table thead input[type=checkbox]').click();
  await page.waitForTimeout(120);
  ok('MT10a 全选批量栏7', (await page.locator('.b2-bulkbar').textContent()).includes('7'));
  await page.locator('.b2-bulkbar .b2-btn.danger').click();
  await waitFor('.b2-modal');
  await page.locator('.b2-modal .ft .b2-btn.danger').click();
  await page.waitForTimeout(200);
  ok('MT10b 批量删除→空态', await page.locator('.b2-mt-table .b2-empty').count() === 1 && (await page.locator('.ib-pageinfo').textContent()).includes('共 0 条'));
  await shot('bee-v2-19b-material-empty');

  /* ---------- PK 计划包（创建/校验/编辑/详情/删除解绑） ---------- */
  await nav('计划包');
  await waitFor('.b2-pkg-table');
  ok('PK1 种子4包+创建时间降序首位保暖防护组合', await page.locator('.b2-pkg-table tbody tr').count() === 4 && (await page.locator('.b2-pkg-table tbody tr').first().textContent()).includes('保暖防护组合'));
  const pkgRow = page.locator('.b2-pkg-table tbody tr').filter({ hasText: '保暖防护组合' });
  ok('PK2 组合包3成员+消耗进度条', (await pkgRow.locator('td').nth(7).textContent()).trim() === '3' && await pkgRow.locator('.b2-pkg-prog .bar i').count() === 1);
  await page.locator('.b2-headacts .b2-btn.primary').click();
  await waitFor('.b2-modal');
  await page.locator('.b2-modal input[placeholder="如：保暖防护组合"]').fill('测试组合');
  await page.locator('.b2-modal input[type=number]').fill('200');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(200);
  ok('PK3a 创建包toast+5行+新包居首', (await toast()).includes('计划包「测试组合」已创建') && await page.locator('.b2-pkg-table tbody tr').count() === 5 && (await page.locator('.b2-pkg-table tbody tr').first().textContent()).includes('测试组合'));
  ok('PK3b 空包暂无成员计划', (await page.locator('.b2-pkg-table tbody tr').first().textContent()).includes('暂无成员计划'));
  await page.locator('.b2-headacts .b2-btn.primary').click();
  await waitFor('.b2-modal');
  await page.locator('.b2-modal input[placeholder="如：保暖防护组合"]').fill('测试组合');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(200);
  ok('PK3c 重名拦截', (await toast()).includes('计划包名称已存在') && await page.locator('.b2-modal').count() === 1);
  await page.locator('.b2-modal input[placeholder="如：保暖防护组合"]').fill('测试组合2');
  await page.locator('.b2-modal input[type=number]').fill('0');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(200);
  ok('PK3d 预算0拦截', (await toast()).includes('每日消耗预算需大于 0'));
  await page.locator('.b2-modal .ft .b2-btn:not(.primary)').click();
  await page.waitForTimeout(120);
  await page.locator('.b2-pkg-table tbody tr').filter({ hasText: '测试组合' }).locator('.b2-lnk:has-text("编辑")').click();
  await waitFor('.b2-modal');
  ok('PK4a 编辑弹窗初值', await page.locator('.b2-modal input[placeholder="如：保暖防护组合"]').inputValue() === '测试组合' && await page.locator('.b2-modal input[type=number]').inputValue() === '200');
  await page.locator('.b2-modal input[placeholder="如：保暖防护组合"]').fill('测试组合改');
  await page.locator('.b2-modal input[type=number]').fill('250');
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(200);
  ok('PK4b 编辑保存toast+行更新', (await toast()).includes('已更新') && await page.locator('.b2-pkg-table tbody tr').filter({ hasText: '测试组合改' }).count() === 1);
  await page.locator('.b2-pkg-table tbody tr').filter({ hasText: '保暖防护组合' }).dblclick();
  await waitFor('.b2-drawer');
  const drPk = await page.locator('.b2-drawer').textContent();
  ok('PK5 抽屉概览/毛利/成员3计划', drPk.includes('概览') && drPk.includes('消耗与毛利') && drPk.includes('成员计划') && drPk.includes('保暖口罩') && drPk.includes('加热鞋垫') && drPk.includes('保暖护膝'));
  await shot('bee-v2-20-package-drawer');
  await page.locator('.b2-drawer .hd .x').click();
  await page.waitForTimeout(120);
  await page.locator('.b2-pkg-table tbody tr').filter({ hasText: '测试组合改' }).locator('.b2-lnk.danger').click();
  await waitFor('.b2-modal');
  ok('PK6a 空包删除确认解除0', (await page.locator('.b2-modal').textContent()).includes('解除 0 个成员计划'));
  await page.locator('.b2-modal .ft .b2-btn.danger').click();
  await page.waitForTimeout(200);
  ok('PK6b 删除后4行', await page.locator('.b2-pkg-table tbody tr').count() === 4);
  await page.locator('.b2-pkg-table tbody tr').filter({ hasText: '手指套' }).locator('.b2-lnk.danger').click();
  await waitFor('.b2-modal');
  ok('PK7a 有成员包删除确认解除1', (await page.locator('.b2-modal').textContent()).includes('解除 1 个成员计划'));
  await page.locator('.b2-modal .ft .b2-btn.danger').click();
  await page.waitForTimeout(200);
  await nav('投放数据');
  ok('PK7b 解绑后手指套计划仍在', await rowOf('手指套').count() === 1);
  await shot('bee-v2-20b-package');

  /* ---------- RC 投放记录（创建留痕 + 支付闭环 + 复投预填） ---------- */
  await nav('投放记录');
  await waitFor('.b2-rc-table');
  ok('RC1 种子4+创建留痕3=7条', await page.locator('.b2-rc-table tbody tr').count() === 7 && (await page.locator('.b2-mt-tabs').textContent()).includes('全部 7') && (await page.locator('.b2-mt-tabs').textContent()).includes('待支付 1'));
  ok('RC1b 新建记录已支付且金额=预算', (await page.locator('.b2-rc-table tbody tr').filter({ hasText: '保暖手套' }).first().textContent()).includes('已支付'));
  await page.locator('.b2-mt-tabs .b2-pv-tab').filter({ hasText: '待支付' }).click();
  await page.waitForTimeout(120);
  ok('RC2 待支付tab=1行口罩+去支付', await page.locator('.b2-rc-table tbody tr').count() === 1 && (await page.locator('.b2-rc-table tbody tr').textContent()).includes('保暖口罩') && await page.locator('.b2-rc-table .b2-lnk:has-text("去支付")').count() === 1);
  await page.locator('.b2-rc-table .b2-lnk:has-text("去支付")').click();
  await waitFor('.b2-modal');
  ok('RC3a 支付确认含金额/计划数/关联计划', (await page.locator('.b2-modal').textContent()).includes('￥400.0') && (await page.locator('.b2-modal').textContent()).includes('4 个计划') && (await page.locator('.b2-modal').textContent()).includes('保暖口罩-直播预约（已暂停）'));
  await page.locator('.b2-modal .ft .b2-btn.primary').click();
  await page.waitForTimeout(200);
  ok('RC3b 支付toast+待支付空态', (await toast()).includes('已支付 ￥400.0，关联计划「保暖口罩-直播预约」恢复投放') && await page.locator('.b2-rc-table .b2-empty').count() === 1);
  await page.locator('.b2-mt-tabs .b2-pv-tab').filter({ hasText: '全部' }).click();
  await page.waitForTimeout(120);
  ok('RC3c 全部7行均已支付', await page.locator('.b2-rc-table tbody tr').count() === 7 && await page.locator('.b2-rc-pay.unpaid').count() === 0);
  ok('RC3d 记录角标清零', await page.locator('.b2-nav-item').filter({ hasText: '投放记录' }).locator('.b2-nav-count').textContent() === '0');
  await page.locator('.b2-headacts .b2-isearch button').first().click();
  await page.locator('.b2-headacts .b2-isearch input').fill('支架');
  await page.waitForTimeout(120);
  ok('RC4 搜索支架=1行', await page.locator('.b2-rc-table tbody tr').count() === 1 && (await page.locator('.b2-rc-table tbody tr').textContent()).includes('懒人手机支架'));
  await page.locator('.b2-headacts .b2-isearch .clr').click();
  await page.waitForTimeout(120);
  await shot('bee-v2-21-record');
  await page.locator('.b2-rc-table tbody tr').filter({ hasText: '手指套' }).first().locator('.b2-lnk:has-text("计划复投")').click();
  await waitFor('.b2-modal');
  ok('RC5a 复投跳转投放数据+预填商品', await page.locator('.b2-title').first().textContent() === '投放数据' && await page.locator('.b2-modal input[placeholder="如：保暖手套"]').inputValue() === '手指套');
  ok('RC5b 复投带入毛利率70', await page.locator('.b2-modal input[type=number]').nth(2).inputValue() === '70');
  await page.locator('.b2-modal .ft .b2-btn:not(.primary)').click();
  await page.waitForTimeout(120);
  await nav('投放记录');
  await page.locator('.b2-headacts .b2-btn.primary').click();
  await page.waitForTimeout(150);
  ok('RC6 创建计划入口跳转投放数据', await page.locator('.b2-title').first().textContent() === '投放数据' && await page.locator('.b2-modal').count() === 0);
  /* RC7 支付闭环落地：关联计划由已暂停转投放中（dataDate 转今日），热点保护下观察，决策日志留痕 */
  ok('RC7a 支付后口罩计划投放中', await rows().count() > 0 && (await cell('保暖口罩', 2)) === '投放中');
  ok('RC7b 口罩恢复后热点保护观察', (await cell('保暖口罩', 3)) === '观察' && (await cell('保暖口罩', 4)).includes('寒潮'));
  await nav('停投策略');
  await waitFor('.b2-log');
  ok('RC7c 支付动作留痕决策日志', (await page.locator('.b2-log tbody').textContent()).includes('记录支付') && (await page.locator('.b2-log tbody').textContent()).includes('保暖口罩'));

  /* ---------- FN 财务日报（今日行对账 + 口径自洽 + 部门/区间筛选 + 分页导出） ---------- */
  await nav('财务日报');
  await waitFor('.b2-fin-table');
  ok('FN1 五卡+近7天14条两页', await page.locator('.b2-kcards.five .b2-kcard').count() === 5 && (await page.locator('.ib-pageinfo').textContent()).includes('共 14 条') && await page.locator('.b2-fin-table tbody tr').count() === 10);
  const finSpendToday = money(await page.locator('.b2-fin-table tbody tr').nth(0).locator('td').nth(3).textContent()) + money(await page.locator('.b2-fin-table tbody tr').nth(1).locator('td').nth(3).textContent());
  const r0 = await page.locator('.b2-fin-table tbody tr').nth(0).locator('td').allTextContents();
  ok('FN2a 今日行标记+部门', r0[0].includes('今日') && r0[1].includes('运营'));
  ok('FN2b 口径自洽 结算=成交−退款', Math.abs(money(r0[6]) - (money(r0[4]) - money(r0[5]))) < 0.15);
  ok('FN2c 口径自洽 盈亏=毛利−消耗', Math.abs(money(r0[8]) - (money(r0[7]) - money(r0[3]))) < 0.15);
  ok('FN2d 口径自洽 毛利ROI=毛利/消耗', Math.abs(money(r0[10]) - money(r0[7]) / money(r0[3])) < 0.01);
  await nav('投放数据');
  await rangeBtn('近30天').click();
  await query();
  const dataTotalSpend = money(await kpi('累计消耗'));
  ok('FN3 今日行两部门消耗合计=投放数据全量KPI(对账)', Math.abs(finSpendToday - dataTotalSpend) < 0.15);
  await nav('财务日报');
  await page.locator('.b2-fin-bar .bselect-trigger').click();
  await waitFor('.bselect-menu');
  await page.locator('.bselect-menu .bselect-opt').filter({ hasText: '运营一部' }).first().click();
  await page.waitForTimeout(120);
  ok('FN4a 部门筛选一部=7行', await page.locator('.b2-fin-table tbody tr').count() === 7 && (await page.locator('.ib-pageinfo').textContent()).includes('共 7 条'));
  const finKpiSpend = money(await kpi('消耗金额'));
  const finRowsSpend = (await page.locator('.b2-fin-table tbody tr').locator('td:nth-child(4)').allTextContents()).reduce((a, s) => a + money(s), 0);
  ok('FN4b KPI消耗=明细行合计', Math.abs(finKpiSpend - finRowsSpend) < 0.15);
  await page.locator('.b2-fin-bar .bselect-trigger').click();
  await waitFor('.bselect-menu');
  await page.locator('.bselect-menu .bselect-opt').filter({ hasText: '全部' }).first().click();
  await page.waitForTimeout(120);
  await rangeBtn('今日').click();
  await page.waitForTimeout(120);
  ok('FN5a 快捷档今日=2行', await page.locator('.b2-fin-table tbody tr').count() === 2);
  await rangeBtn('近7天').click();
  await page.waitForTimeout(120);
  await page.locator('.ib-pages .ib-pagebtn:not(.nav)').filter({ hasText: /^2$/ }).click();
  await page.waitForTimeout(120);
  ok('FN5b 第2页=4行', await page.locator('.b2-fin-table tbody tr').count() === 4);
  await page.locator('.ib-pages .ib-pagebtn:not(.nav)').filter({ hasText: /^1$/ }).click();
  await page.waitForTimeout(120);
  const [dlFn] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.b2-headacts .b2-btn:has-text("导出")').click(),
  ]);
  const csvFn = fs.readFileSync(await dlFn.path(), 'utf8');
  ok('FN6 导出CSV 14行+结算列', dlFn.suggestedFilename() === '蜜蜂投流v2-财务日报.csv' && csvFn.includes('结算成交金额') && csvFn.split('\n').length === 15);
  await shot('bee-v2-22-finance');

  /* ---------- ST 策略页定位性（预览搜索 + 日志筛选/搜索/分页 + 双卡等高） ---------- */
  await nav('停投策略');
  await waitFor('.b2-pv-card');
  const stHeights = await page.evaluate(() => {
    const cards = document.querySelectorAll('.b2-strategy > .b2-card');
    return [cards[0].getBoundingClientRect().height, cards[1].getBoundingClientRect().height];
  });
  ok('ST1 参数卡与预览卡等高拉伸', Math.abs(stHeights[0] - stHeights[1]) <= 2);
  await page.locator('.b2-pv-head .b2-isearch button').click();
  await page.locator('.b2-pv-head .b2-isearch input').fill('护膝');
  await page.waitForTimeout(120);
  ok('ST2a 预览搜索护膝=1行', await page.locator('.b2-pv-row').count() === 1 && (await page.locator('.b2-pv-row').textContent()).includes('保暖护膝'));
  await page.locator('.b2-pv-head .b2-isearch .clr').click();
  await page.waitForTimeout(120);
  ok('ST2b 清除回12行', await page.locator('.b2-pv-row').count() === 12);
  await page.locator('.b2-log-bar .bselect-trigger').click();
  await waitFor('.bselect-menu');
  await page.locator('.bselect-menu .bselect-opt').filter({ hasText: '创建计划' }).first().click();
  await page.waitForTimeout(120);
  const logActs = await page.locator('.b2-log tbody .act').allTextContents();
  ok('ST3a 日志动作筛选创建计划=3条', (await page.locator('.b2-log .ib-pageinfo').textContent()).includes('共 3 条') && logActs.length === 3 && logActs.every((a) => a === '创建计划'));
  await page.locator('.b2-log-bar .bselect-trigger').click();
  await waitFor('.bselect-menu');
  await page.locator('.bselect-menu .bselect-opt').filter({ hasText: '全部动作' }).first().click();
  await page.waitForTimeout(120);
  await page.locator('.b2-log-bar .b2-isearch button').click();
  await page.locator('.b2-log-bar .b2-isearch input').fill('手指套');
  await page.waitForTimeout(120);
  const logRows = await page.locator('.b2-log tbody tr').allTextContents();
  ok('ST3b 日志搜索手指套全命中', logRows.length > 0 && logRows.every((t) => t.includes('手指套')));
  await page.locator('.b2-log-bar .b2-isearch .clr').click();
  await page.waitForTimeout(120);
  const logTotal = parseInt((await page.locator('.b2-log .ib-pageinfo').textContent()).replace(/\D/g, ''), 10);
  ok('ST4a 日志总量>10且分页', logTotal > 10 && await page.locator('.b2-log .ib-pages .ib-pagebtn:not(.nav)').count() >= 2);
  const logFirstP1 = await page.locator('.b2-log tbody tr').first().textContent();
  await page.locator('.b2-log .ib-pages .ib-pagebtn:not(.nav)').filter({ hasText: /^2$/ }).click();
  await page.waitForTimeout(120);
  ok('ST4b 日志第2页内容不同且≤10行', await page.locator('.b2-log tbody tr').count() <= 10 && (await page.locator('.b2-log tbody tr').first().textContent()) !== logFirstP1);
  await shot('bee-v2-23-strategy-locate');

  console.log(`\nERRORS=${errors.length ? errors.join(' || ') : 'none'}`);
  console.log(fails === 0 && errors.length === 0 ? 'ALL GREEN' : `FAILURES=${fails}`);
  await browser.close();
  process.exit(fails === 0 && errors.length === 0 ? 0 : 1);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(2); });