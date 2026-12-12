<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import Modal from '../../components/Modal.vue';
import { pushToast } from '../../components/toast';
import { kbV2Products, type KbV2Code } from '../knowledge/goodsKbV2Data';
import { KB_IMAGE_CATS, type KbImageCat } from '../knowledge/data';
import { onlineHitCats, qcShops, shopGradeOf, GRADE_COLOR } from '../quality/qcOnlineData';
import './CsWorkBoard.css';

/* ============ 客服工作台看板：三个独立入口（评分/商品·标记/图片对比）各自唤醒独立浮层面板 ============ */

/* 当前会话（父组件传入）：三面板内容随会话切换——商品·标记/图片绑定会话商品，评分绑定会话店铺 */
interface CsSession { id: number; shopId: string; plat: string; productId: string; skuName?: string; optKind: 'shop' | 'exp'; orderItemIds?: string[]; browseItemIds?: string[]; }
const props = defineProps<{ session: CsSession }>();

/* 媒体悬浮气泡：查看＝预览弹窗；发送到当前会话＝回投客服工作台聊天区（父组件监听追加卖家消息） */
const emit = defineEmits<{ (e: 'send-media', m: { kind: 'img' | 'video'; src: string; label: string }): void }>();
const preview = ref<null | { kind: 'img' | 'video'; src: string; label: string }>(null);
const openPreview = (kind: 'img' | 'video', m: { src: string; label: string }) => { preview.value = { kind, src: m.src, label: m.label }; };
const sendMedia = (kind: 'img' | 'video', m: { src: string; label: string }) => emit('send-media', { kind, src: m.src, label: m.label });

/* ---------- 两个独立入口 + 两个独立模块面板：入口列可拖动；每面板独立浮层（头部拖动、可叠放、z 随点击置顶） ---------- */
type PanelKey = 'goods' | 'img';
const PANEL_META: Record<PanelKey, { w: number; max: number; def: { x: number; y: number } }> = {
  goods: { w: 450, max: 560, def: { x: 488, y: 84 } },
  img: { w: 640, max: 340, def: { x: 958, y: 84 } },
};
const opens = ref<Record<PanelKey, boolean>>({ goods: false, img: false });
const panelPos = ref<Record<PanelKey, { x: number; y: number } | null>>({ goods: null, img: null });
const posOf = (k: PanelKey) => panelPos.value[k] ?? PANEL_META[k].def;
const onEntryClick = (k: PanelKey) => { if (!suppressClick) opens.value[k] = !opens.value[k]; };
/* z 序：最后点按的面板置顶 */
let zSeq = 600;
const panelZ = ref<Record<PanelKey, number>>({ goods: 600, img: 600 });
const raise = (k: PanelKey) => { panelZ.value = { ...panelZ.value, [k]: ++zSeq }; };
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
let headDrag: null | { k: PanelKey; sx: number; sy: number; ox: number; oy: number } = null;
const onHeadDown = (e: PointerEvent, k: PanelKey) => {
  /* 头部任何按钮（折叠/齿轮/返回）都不吃拖拽：指针捕获会吞掉按钮 click */
  if ((e.target as HTMLElement).closest('button')) return;
  raise(k);
  const p = posOf(k);
  headDrag = { k, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y };
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
};
const onHeadMove = (e: PointerEvent) => {
  if (!headDrag) return;
  panelPos.value = {
    ...panelPos.value,
    [headDrag.k]: {
      x: clamp(headDrag.ox + e.clientX - headDrag.sx, 0, window.innerWidth - 120),
      y: clamp(headDrag.oy + e.clientY - headDrag.sy, 0, window.innerHeight - 48),
    },
  };
};
const onHeadUp = () => { headDrag = null; };

/* 面板拖拽改大小：右缘/底缘隐形热区＋右下角握点；h 为 null 时高度随内容（受 max 约束），拖动纵向后转显式高度 */
const panelSize = ref<Record<PanelKey, { w: number; h: number | null }>>({
  goods: { w: PANEL_META.goods.w, h: null },
  img: { w: PANEL_META.img.w, h: null },
});
const szOf = (k: PanelKey) => panelSize.value[k];
let rzDrag: null | { k: PanelKey; dir: string; sx: number; sy: number; sw: number; sh: number } = null;
const onRzDown = (e: PointerEvent, k: PanelKey, dir: string) => {
  e.preventDefault();
  raise(k);
  const rect = (e.currentTarget as HTMLElement).closest('.cwb-panel')!.getBoundingClientRect();
  rzDrag = { k, dir, sx: e.clientX, sy: e.clientY, sw: rect.width, sh: rect.height };
  window.addEventListener('pointermove', onRzMove);
  window.addEventListener('pointerup', onRzUp);
};
const onRzMove = (e: PointerEvent) => {
  if (!rzDrag) return;
  const cur = panelSize.value[rzDrag.k];
  const p = posOf(rzDrag.k);
  const next = { w: cur.w, h: cur.h };
  if (rzDrag.dir.includes('e')) next.w = clamp(rzDrag.sw + e.clientX - rzDrag.sx, 300, window.innerWidth - 8 - p.x);
  if (rzDrag.dir.includes('s')) next.h = clamp(rzDrag.sh + e.clientY - rzDrag.sy, 180, window.innerHeight - 8 - p.y);
  panelSize.value = { ...panelSize.value, [rzDrag.k]: next };
};
const onRzUp = () => { rzDrag = null; window.removeEventListener('pointermove', onRzMove); window.removeEventListener('pointerup', onRzUp); };

/* 入口卡：评分/商品·标记/图片对比三档；整卡可拖动，点某档（非拖动）开关对应面板 */
const entriesPos = ref({ x: 344, y: Math.max(96, (typeof window !== 'undefined' ? window.innerHeight : 900) / 2 - 150) });
let entryDrag: null | { sx: number; sy: number; ox: number; oy: number; moved: boolean } = null;
let suppressClick = false;
const onEntriesDown = (e: PointerEvent) => {
  entryDrag = { sx: e.clientX, sy: e.clientY, ox: entriesPos.value.x, oy: entriesPos.value.y, moved: false };
  window.addEventListener('pointermove', onEntriesMove);
  window.addEventListener('pointerup', onEntriesUp);
};
const onEntriesMove = (e: PointerEvent) => {
  if (!entryDrag) return;
  const dx = e.clientX - entryDrag.sx;
  const dy = e.clientY - entryDrag.sy;
  if (Math.abs(dx) > 4 || Math.abs(dy) > 4) entryDrag.moved = true;
  entriesPos.value = {
    x: clamp(entryDrag.ox + dx, 8, window.innerWidth - 72),
    y: clamp(entryDrag.oy + dy, 8, window.innerHeight - 250),
  };
};
const onEntriesUp = () => {
  if (entryDrag?.moved) {
    suppressClick = true;
    window.setTimeout(() => { suppressClick = false; }, 0);
  }
  entryDrag = null;
  window.removeEventListener('pointermove', onEntriesMove);
  window.removeEventListener('pointerup', onEntriesUp);
};

/* ---------- 标记会话：标签源＝命中问题管理已推送小类（子问题弹窗「推送客服看板」开关开启者） ----------
   两级下钻：第一级列问题大类（仅含已推送小类的大类上看板）；点大类进第二级选该大类小类；可返回上一级 */
const cats = computed(() => onlineHitCats()
  .map((c) => ({ ...c, subs: c.subs.filter((s) => s.pushCs !== false) }))
  .filter((c) => c.subs.some((s) => !s.fixed)));
/* 标签·问题类型：大类各自独立收起/展开（默认收起），展开后子标签横排成整行带；点子标签即选中打标 */
const openCats = ref<string[]>([]);
const isCatOpen = (name: string) => openCats.value.includes(name);
const toggleCat = (name: string) => {
  const i = openCats.value.indexOf(name);
  if (i < 0) openCats.value.push(name); else openCats.value.splice(i, 1);
};
/* 点空白收起已展开的子标签带：子标签带/大类按钮为热区不收起，看板头部为拖拽柄亦排除；快捷键悬浮面板点外部关闭 */
const onDocClick = (e: MouseEvent) => {
  const t = e.target as HTMLElement;
  if (hotCat.value && !t.closest('.cwb-hotpal')) hotCat.value = null;
  if (!openCats.value.length) return;
  if (t.closest('.cwb-sub-row') || t.closest('.cwb-cat-tag') || t.closest('.cwb-head')) return;
  openCats.value = [];
};
onMounted(() => document.addEventListener('click', onDocClick));
onBeforeUnmount(() => document.removeEventListener('click', onDocClick));

/* 关联商品：仅保留商品编码打标，默认直接展示商品编码分组
   商品编码按所属系列编码分组展示：系列编码为组标题，组内为该系列的商品编码；组内编码数大于一时提供「全部」快选 */
const ALL_ENTRIES = kbV2Products.flatMap((p) => p.items.map((it) => ({ it, series: p })));
/* 打标目标商品：会话可能含多个商品，快捷键唤起时先选对哪个商品打标（null＝默认当前会话商品）；关联商品编码组随之切换 */
const tagItemId = ref<string | null>(null);
const sessionProduct = computed(() => kbV2Products.find((p) => p.id === props.session.productId) ?? kbV2Products[0]);
const tagSeries = computed(() => ALL_ENTRIES.find((e) => e.it.id === tagItemId.value)?.series ?? sessionProduct.value);
interface CodeGroup { key: string; title: string; codes: { value: string; label: string }[] }
const codeGroups = computed<CodeGroup[]>(() => {
  const p = tagSeries.value;
  if (!p) return [];
  return [{ key: p.id, title: p.name, codes: p.codes.map((c) => ({ value: c.code, label: `${c.code} ${c.name}` })) }];
});
const allCodesOf = (g: CodeGroup) => g.codes.map((c) => c.value);
const allCodes = () => codeGroups.value.flatMap(allCodesOf);
/* 商品编码支持多选；「全部」＝组内全选快选（选中全部时各商品编码同处选中态） */
const selCodes = ref<string[]>(allCodes());
const isAllOf = (g: CodeGroup) => allCodesOf(g).every((v) => selCodes.value.includes(v));
const toggleCode = (v: string) => {
  const i = selCodes.value.indexOf(v);
  if (i < 0) selCodes.value.push(v); else selCodes.value.splice(i, 1);
};
const pickAllOf = (g: CodeGroup) => {
  const vals = allCodesOf(g);
  selCodes.value = isAllOf(g)
    ? selCodes.value.filter((v) => !vals.includes(v))
    : [...new Set([...selCodes.value, ...vals])];
};
/* 切换打标目标商品后：选中编码重置为新系列全编码（避免残留上一系列的选中） */
watch(tagItemId, () => { selCodes.value = allCodes(); });
/* 当前打标目标：仅商品编码模式 */
const targetKeys = computed(() => codeGroups.value.flatMap((g) => g.codes.filter((c) => selCodes.value.includes(c.value)).map((c) => ({ code: c.value, title: c.value }))));

interface TagEntry { id: number; cat: string; sub: string; code: string; codeTitle: string; }
let tagSeq = 0;
/* 已打标签按会话隔离：切换会话后仅展示该会话自己的标签 */
const taggedMap = ref<Record<number, TagEntry[]>>({});
const tagged = computed(() => taggedMap.value[props.session.id] ?? []);
/* 已选标签按打标目标分组：组标题＋标签 chips（图三同款分组语言），不附其它描述文案 */
const taggedGroups = computed(() => {
  const groups: { key: string; title: string; items: TagEntry[] }[] = [];
  for (const t of tagged.value) {
    let g = groups.find((x) => x.key === t.code);
    if (!g) { g = { key: t.code, title: t.codeTitle, items: [] }; groups.push(g); }
    g.items.push(t);
  }
  return groups;
});
/* 点击子标签＝立即选中并打标到当前目标（toast 提示）；当前目标已全部持有该子标签时显选中态 */
const isSubOn = (sub: string) => {
  const keys = targetKeys.value.map((k) => k.code);
  return keys.length > 0 && keys.every((k) => tagged.value.some((t) => t.sub === sub && t.code === k));
};
const pickSub = (cat: string, sub: string) => {
  const keys = targetKeys.value;
  if (!keys.length) { pushToast('请先选择关联商品打标目标', 'warning'); return; }
  const list = (taggedMap.value[props.session.id] ??= []);
  const missing = keys.filter((k) => !list.some((t) => t.sub === sub && t.code === k.code));
  if (!missing.length) { pushToast(`已选标签：${sub}`, 'info'); return; }
  for (const k of missing) list.unshift({ id: ++tagSeq, cat, sub, code: k.code, codeTitle: k.title });
  pushToast(`已选标签：${sub}`);
};
const removeTag = (id: number) => {
  const list = taggedMap.value[props.session.id] ?? [];
  const i = list.findIndex((t) => t.id === id);
  if (i >= 0) list.splice(i, 1);
};

/* ---------- 标签快捷键：每个大类配置一枚 2-3 键组合快捷键；按下后悬浮面板列该大类小类，数字键 1-9 快速打标 ----------
   组合键须含 Ctrl/Alt（防单键误触）；数字键保留给小类快选，故组合键末位禁数字；配置入口在看板头部，二级页内逐大类捕获 */
const HOTKEY_DEFAULTS = ['alt+q', 'alt+w', 'alt+e', 'alt+r', 'alt+t', 'alt+y', 'alt+u', 'alt+i', 'alt+o'];
const catHotkeys = ref<Record<string, string>>(Object.fromEntries(cats.value.map((c, i) => [c.name, HOTKEY_DEFAULTS[i] ?? ''])));
const hotkeyOf = (name: string) => catHotkeys.value[name] ?? '';
/* 入口红点：存在未配置快捷键的大类时提示，配置齐全后消失 */
const hotkeyMissing = computed(() => cats.value.some((c) => !hotkeyOf(c.name)));
const catOfHotkey = (combo: string) => cats.value.find((c) => hotkeyOf(c.name) === combo)?.name ?? '';
const comboOfEvent = (e: KeyboardEvent) => {
  const base = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return `${e.ctrlKey ? 'ctrl+' : ''}${e.altKey ? 'alt+' : ''}${e.shiftKey ? 'shift+' : ''}${base}`;
};
const MOD_LABEL: Record<string, string> = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift' };
const fmtCombo = (combo: string) => combo.split('+').map((p) => MOD_LABEL[p] ?? (p.length === 1 ? p.toUpperCase() : p)).join(' + ');
/* 合并面板（商品·标记）双视图：tag=商品信息＋标记三块；hotkey=看板配置二级页（模块顺序＋标签快捷键） */
const tagView = ref<'tag' | 'hotkey'>('tag');
/* 三大模块顺序：配置页拖动排序，面板体按 order 落位 */
type BlockKey = 'opt' | 'kb' | 'tag';
const BLOCK_NAMES: Record<BlockKey, string> = { opt: '评分', kb: '商品信息', tag: '标签' };
const blockOrder = ref<BlockKey[]>(['opt', 'kb', 'tag']);
const blockIdx = (k: BlockKey) => blockOrder.value.indexOf(k);
let sortDrag: null | { key: BlockKey } = null;
const sortKey = ref<BlockKey | null>(null);
const onSortDown = (e: PointerEvent, key: BlockKey) => {
  e.preventDefault();
  sortDrag = { key };
  sortKey.value = key;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
};
const onSortMove = (e: PointerEvent) => {
  if (!sortDrag) return;
  const key = sortDrag.key;
  const hit = document
    .elementsFromPoint(e.clientX, e.clientY)
    .map((n) => (n as HTMLElement).closest?.('.cwb-sort-row') as HTMLElement | null)
    .find((n) => n && n.dataset.mod !== key);
  const over = hit?.dataset.mod as BlockKey | undefined;
  if (!over) return;
  const list = [...blockOrder.value];
  list.splice(list.indexOf(over), 0, list.splice(list.indexOf(key), 1)[0]);
  blockOrder.value = list;
};
const onSortUp = () => { sortDrag = null; sortKey.value = null; };
const captureCat = ref<string | null>(null);
const startCapture = (name: string) => { captureCat.value = name; };
const clearHotkey = (name: string) => { catHotkeys.value = { ...catHotkeys.value, [name]: '' }; };
const commitCapture = (combo: string) => {
  const cat = captureCat.value;
  captureCat.value = null;
  if (!cat) return;
  const parts = combo.split('+');
  const base = parts[parts.length - 1];
  if (parts.length < 2) { pushToast('快捷键需 2-3 个组合按键（如 Ctrl+Q）', 'warning'); return; }
  if (parts.length > 3) { pushToast('组合按键最多 3 个', 'warning'); return; }
  if (/^[0-9]$/.test(base)) { pushToast('数字键保留给小类快速打标', 'warning'); return; }
  const used = cats.value.find((c) => c.name !== cat && hotkeyOf(c.name) === combo);
  if (used) { pushToast(`该快捷键已配置给「${used.name}」`, 'warning'); return; }
  catHotkeys.value = { ...catHotkeys.value, [cat]: combo };
};
/* 悬浮面板：当前大类小类清单＋数字键；点行与按数字键同效；已打标签再按＝取消该标签 */
const hotCat = ref<string | null>(null);
const hotSubs = computed(() => (hotCat.value ? cats.value.find((c) => c.name === hotCat.value)?.subs.filter((x) => !x.fixed) ?? [] : []));
/* 会话内商品清单（订单口径）：悬浮面板顶部提供打标目标选择（ID→编码→标签三步），默认当前会话商品 */
const hotItems = computed(() => rawOrderEntries.value);
const hotItemIdOn = (id: string) => id === (tagItemId.value ?? sessionItemId.value);
/* 编码选择行＝「全部」＋当前系列商品编码（与面板关联商品同口径多选） */
const hotCodeItems = computed<{ all: boolean; value: string; label: string }[]>(() => [
  { all: true, value: '', label: '全部' },
  ...codeGroups.value.flatMap((g) => g.codes.map((c) => ({ all: false, value: c.value, label: c.label }))),
]);
/* 键盘光标：方向键在商品行/编码行之间与行内移动（商品行光标即选中），Enter/空格确认编码行选中 */
const hotCursor = ref<{ row: 'prod' | 'code'; i: number }>({ row: 'prod', i: 0 });
const hotCursorMove = (key: string) => {
  const c = hotCursor.value;
  const prodLen = hotItems.value.length;
  const codeLen = hotCodeItems.value.length;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const len = c.row === 'prod' ? prodLen : codeLen;
    if (!len) return;
    c.i = clamp(c.i + (key === 'ArrowRight' ? 1 : -1), 0, len - 1);
    if (c.row === 'prod') tagItemId.value = hotItems.value[c.i].it.id;
  } else if (key === 'ArrowUp' || key === 'ArrowDown') {
    if (c.row === 'prod' && codeLen) { c.row = 'code'; c.i = clamp(c.i, 0, codeLen - 1); }
    else if (c.row === 'code' && prodLen) { c.row = 'prod'; c.i = clamp(c.i, 0, prodLen - 1); tagItemId.value = hotItems.value[c.i].it.id; }
  } else if (c.row === 'code') {
    const it = hotCodeItems.value[c.i];
    if (!it) return;
    if (it.all) pickAllOf(codeGroups.value[0]); else toggleCode(it.value);
  }
};
const hotPickItem = (row: 'prod' | 'code', i: number) => {
  hotCursor.value = { row, i };
  if (row === 'prod') tagItemId.value = hotItems.value[i].it.id;
  else {
    const it = hotCodeItems.value[i];
    if (it.all) pickAllOf(codeGroups.value[0]); else toggleCode(it.value);
  }
};
/* 悬浮面板整卡可拖动：头部为拖拽柄，拖过后脱离默认居中位改显式坐标 */
const hotpalPos = ref<{ x: number; y: number } | null>(null);
let hotHeadDrag: null | { sx: number; sy: number; ox: number; oy: number } = null;
const onHotHeadDown = (e: PointerEvent) => {
  if ((e.target as HTMLElement).closest('button')) return;
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  if (!hotpalPos.value) hotpalPos.value = { x: r.left, y: r.top };
  hotHeadDrag = { sx: e.clientX, sy: e.clientY, ox: hotpalPos.value.x, oy: hotpalPos.value.y };
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
};
const onHotHeadMove = (e: PointerEvent) => {
  if (!hotHeadDrag || !hotpalPos.value) return;
  hotpalPos.value = {
    x: clamp(hotHeadDrag.ox + e.clientX - hotHeadDrag.sx, 0, window.innerWidth - 120),
    y: clamp(hotHeadDrag.oy + e.clientY - hotHeadDrag.sy, 0, window.innerHeight - 48),
  };
};
const onHotHeadUp = () => { hotHeadDrag = null; };
const hotPick = (i: number) => {
  const s = hotSubs.value[i];
  if (!s || !hotCat.value) return;
  const cat = hotCat.value;
  if (isSubOn(s.name)) {
    const keys = targetKeys.value.map((k) => k.code);
    taggedMap.value[props.session.id] = (taggedMap.value[props.session.id] ?? []).filter((t) => !(t.sub === s.name && keys.includes(t.code)));
    pushToast(`已取消标签：${s.name}`, 'info');
  } else {
    pickSub(cat, s.name);
  }
  hotCat.value = null;
};
const onHotKey = (e: KeyboardEvent) => {
  if (e.metaKey || e.repeat) return;
  const el = e.target as HTMLElement | null;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
  if (captureCat.value) {
    e.preventDefault();
    if (e.key === 'Escape') { captureCat.value = null; return; }
    if (e.key.length === 1 || /^F\d{1,2}$/.test(e.key)) commitCapture(comboOfEvent(e));
    return;
  }
  /* 快捷键打标无需展开看板：仅合并面板停在快捷键配置二级页、或预览/上传弹窗打开时阻断 */
  if ((opens.value.goods && tagView.value === 'hotkey') || preview.value || addTarget.value) return;
  if (hotCat.value) {
    if (e.key === 'Escape') { hotCat.value = null; return; }
    if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.shiftKey) { e.preventDefault(); hotPick(Number(e.key) - 1); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      hotCursorMove(e.key);
      return;
    }
  }
  const cat = catOfHotkey(comboOfEvent(e));
  if (!cat) return;
  e.preventDefault();
  const opening = hotCat.value !== cat;
  hotCat.value = opening ? cat : null;
  /* 每次唤起默认回到当前会话商品（打标目标选择重置），光标落在会话商品上 */
  if (opening) {
    tagItemId.value = null;
    const i = hotItems.value.findIndex((x) => x.it.id === sessionItemId.value);
    hotCursor.value = { row: hotItems.value.length ? 'prod' : 'code', i: i < 0 ? 0 : i };
  }
};
onMounted(() => window.addEventListener('keydown', onHotKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onHotKey));

/* ---------- 商品知识：商品ID维度（唯一维度；系列编码维度与维度切换器已按需求移除） ----------
   编辑规则：ID 维度编辑仅落本 ID 覆盖层，不回写系列编码下的商品编码 */
type BaseRow = { label: string; value: string };
const idBase = ref<Record<string, Record<string, BaseRow[]>>>({});

/* 本会话正在咨询的商品所属系列（稳定绑定 session.productId）：模块一优化提示以它为准；模块三打标跟随打标目标商品 tagSeries（默认即它） */
/* 订单商品清单（商品粒度＝ID 维度 item，非系列）：一单可含多个商品；无订单数据时为空 */
const rawOrderEntries = computed(() => (props.session.orderItemIds?.length ? props.session.orderItemIds.map((id) => ALL_ENTRIES.find((e) => e.it.id === id)).filter((e): e is NonNullable<typeof e> => !!e) : []));
const rawBrowseEntries = computed(() => (props.session.browseItemIds?.length ? props.session.browseItemIds.map((id) => ALL_ENTRIES.find((e) => e.it.id === id)).filter((e): e is NonNullable<typeof e> => !!e) : []));
const hasOrder = computed(() => rawOrderEntries.value.length > 0);
const hasBrowse = computed(() => rawBrowseEntries.value.length > 0);
/* 商品来源切换：用户订单 / 浏览足迹；缺省退化到本会话系列首商品 */
type ProdSource = 'order' | 'browse';
const prodSource = ref<ProdSource>('order');
const prodEntries = computed(() => {
  if (prodSource.value === 'browse' && hasBrowse.value) return rawBrowseEntries.value;
  if (hasOrder.value) return rawOrderEntries.value;
  if (hasBrowse.value) return rawBrowseEntries.value;
  const fallback = sessionProduct.value?.items[0];
  return fallback ? [{ it: fallback, series: sessionProduct.value }] : [];
});
/* 本会话商品＝订单清单首位（无订单时取当前来源首位）；模块二当前展示商品 selItemId 默认即它 */
const sessionItemId = computed(() => rawOrderEntries.value[0]?.it.id ?? prodEntries.value[0]?.it.id ?? '');
const selItemId = ref(sessionItemId.value);
const itemEntry = computed(() => prodEntries.value.find((e) => e.it.id === selItemId.value) ?? prodEntries.value[0]);
const item = computed(() => itemEntry.value?.it);
const selSku = ref(item.value?.skus[0]?.id ?? '');
const sku = computed(() => item.value?.skus.find((s) => s.id === selSku.value) ?? item.value?.skus[0]);
/* SKU卡默认直显4个，超出向下展开剩余；切换会话/商品后回到默认4个 */
const SKU_FOLD = 4;
const skuExpanded = ref(false);
const skusShown = computed(() => {
  const list = item.value?.skus ?? [];
  return skuExpanded.value ? list : list.slice(0, SKU_FOLD);
});
const skuRest = computed(() => Math.max(0, (item.value?.skus.length ?? 0) - SKU_FOLD));
/* 展开后新露出的卡在面板滚动折叠线之下：把收起条滚入可视区，保证展开即见剩余 */
const skuMoreEl = ref<HTMLElement | null>(null);
watch(skuExpanded, (v) => {
  if (v) nextTick(() => skuMoreEl.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
});
/* 当前会话关联 SKU（会话种子 skuName 绑定）：仅选中商品＝本会话商品时导轨挂「会话」角标，切到订单内其它商品则无 */
const sessionSkuId = computed(() => (props.session.skuName && selItemId.value === sessionItemId.value ? item.value?.skus.find((s) => s.name === props.session.skuName)?.id ?? '' : ''));
const codeChipsI = computed(() => sku.value?.codes.length ? sku.value.codes : item.value?.codes ?? []);
const selCodeI = ref(codeChipsI.value[0]?.code ?? '');
const codeI = computed(() => codeChipsI.value.find((c) => c.code === selCodeI.value) ?? codeChipsI.value[0]);
const baseI = computed(() => {
  const c = codeI.value;
  if (!c || !item.value) return [];
  return idBase.value[item.value.id]?.[c.code] ?? c.base;
});

/* 切换会话后重置各选择 ref 到新会话商品的首项（避免残留上一会话的编码/商品/SKU 选中） */
watch(() => props.session.id, () => {
  prodSource.value = hasOrder.value ? 'order' : 'browse';
  tagItemId.value = null;
  selCodes.value = allCodes();
  selItemId.value = sessionItemId.value;
  selSku.value = item.value?.skus[0]?.id ?? '';
  selCodeI.value = codeChipsI.value[0]?.code ?? '';
  skuExpanded.value = false;
  imgItemId.value = sessionItemId.value;
  imgSkuId.value = '';
  sampleMore.value = false;
});

/* 切换订单内展示商品后：重置到该商品首个 SKU/编码（避免残留上一商品的选中） */
watch(selItemId, () => {
  selSku.value = item.value?.skus[0]?.id ?? '';
  selCodeI.value = codeChipsI.value[0]?.code ?? '';
  skuExpanded.value = false;
});

/* ---------- 名称溢出气泡：仅截断时挂载自定义气泡（替代原生 title）；单例 Teleport 到 body，上下自动翻转＋视口夹取＋箭头跟随 ---------- */
const tip = ref<null | { text: string; below: boolean }>(null);
const tipStyle = ref<Record<string, string>>({});
const tipEl = ref<HTMLElement | null>(null);
const placeTip = (r: DOMRect, below: boolean, half: number) => {
  const cx = clamp(r.left + r.width / 2, 8 + half, window.innerWidth - 8 - half);
  tipStyle.value = {
    left: cx + 'px',
    top: (below ? r.bottom + 8 : r.top - 8) + 'px',
    '--ax': clamp(r.left + r.width / 2 - cx, 12 - half, half - 12) + 'px',
  };
};
const showTip = (e: MouseEvent) => {
  const el = e.currentTarget as HTMLElement;
  if (el.scrollWidth <= el.clientWidth) { tip.value = null; return; }
  const r = el.getBoundingClientRect();
  const below = r.top < 56;
  tip.value = { text: el.textContent?.trim() ?? '', below };
  placeTip(r, below, 140);
  nextTick(() => { if (tipEl.value && tip.value) placeTip(r, below, tipEl.value.offsetWidth / 2); });
};
const hideTip = () => { tip.value = null; };
watch([() => props.session.id, selItemId, selSku], hideTip);
onMounted(() => {
  window.addEventListener('scroll', hideTip, true);
  window.addEventListener('resize', hideTip);
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', hideTip, true);
  window.removeEventListener('resize', hideTip);
});

/* 基础信息编辑（ID维度草稿；保存落本ID覆盖层，不回写系列编码） */
const editing = ref<null | 'I'>(null);
const draft = ref<BaseRow[]>([]);
const startEdit = () => {
  draft.value = baseI.value.map((r) => ({ ...r }));
  editing.value = 'I';
};
const cancelEdit = () => { editing.value = null; };
const saveEdit = () => {
  const rows = draft.value.map((r) => ({ ...r }));
  const c = codeI.value;
  if (c && item.value) {
    idBase.value[item.value.id] = { ...(idBase.value[item.value.id] ?? {}), [c.code]: rows };
  }
  editing.value = null;
};

/* 图片信息页签（素材 cat 缺省归其它） */
const imgCat = ref<KbImageCat>('其它');
const imgCatOf = (m: { cat?: KbImageCat }): KbImageCat => m.cat ?? '其它';
const imagesOf = (c: KbV2Code | undefined) => (c ? c.images.filter((m) => imgCatOf(m) === imgCat.value) : []);
const imgCount = (c: KbV2Code | undefined, cat: KbImageCat) => (c ? c.images.filter((m) => imgCatOf(m) === cat).length : 0);

/* ---------- 新增素材（编辑态「新增」瓦片可点击）：点开上传弹窗，选文件后确认写入当前编码对应素材数组 ----------
   图片落 code.images（归属当前图片信息页签 imgCat）；商品视频落 code.videos；安装/使用视频落 code.guides。 */
interface AddTarget { kind: 'img' | 'video'; list: 'images' | 'videos' | 'guides'; }
const addTarget = ref<AddTarget | null>(null);
const addFile = ref<{ name: string; url: string } | null>(null);
const addInput = ref<HTMLInputElement | null>(null);
const openAdd = (kind: 'img' | 'video', list: AddTarget['list']) => {
  addTarget.value = { kind, list };
  addFile.value = null;
};
const closeAdd = () => { addTarget.value = null; addFile.value = null; };
const onPickAddFile = (e: Event) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  addFile.value = { name: f.name, url: URL.createObjectURL(f) };
};
const confirmAdd = () => {
  const t = addTarget.value;
  const code = codeI.value;
  if (!t || !code || !addFile.value) return;
  const base = addFile.value.name.replace(/\.[^.]+$/, '') || '新素材';
  const entry = {
    label: base,
    src: addFile.value.url,
    name: addFile.value.name,
    scenes: [],
    questions: [],
    keywords: [],
    ...(t.list === 'images' ? { cat: imgCat.value } : {}),
  };
  (code[t.list] as typeof code.images).push(entry as (typeof code.images)[number]);
  closeAdd();
};

/* 编辑态行取草稿、只读态行取数据源 */
const rowsI = computed(() => (editing.value === 'I' ? draft.value : baseI.value));

/* ---------- 图片信息对比面板：商品切换（默认当前会话商品；会话订单可能含多个商品）＋SKU 切换（SKU 主图随 SKU 不同，商品主图/详情图为商品粒度公用）；
   左＝商品图片（SKU主图/商品主图/详情图），右＝样品间图片（默认前三张，点击展开更多） ---------- */
/* 商品切换清单＝本会话订单所含商品；无订单时退化到本会话系列首商品 */
const imgProds = computed(() => {
  if (rawOrderEntries.value.length) return rawOrderEntries.value;
  const fb = sessionProduct.value?.items[0];
  return fb ? [{ it: fb, series: sessionProduct.value }] : [];
});
const imgItemId = ref(sessionItemId.value);
const imgItem = computed(() => imgProds.value.find((e) => e.it.id === imgItemId.value)?.it ?? imgProds.value[0]?.it);
/* SKU 切换：选中商品＝会话商品时默认会话关联 SKU，否则首 SKU；切商品后重置 */
const imgSkuId = ref('');
const imgSku = computed(() => {
  const skus = imgItem.value?.skus ?? [];
  const sess = props.session.skuName && imgItemId.value === sessionItemId.value ? skus.find((s) => s.name === props.session.skuName)?.id ?? '' : '';
  return skus.find((s) => s.id === (imgSkuId.value || sess)) ?? skus[0];
});
watch(imgItemId, () => { imgSkuId.value = ''; });
/* 详情图＝商品下各编码素材图（商品粒度公用，不随 SKU 变化） */
const imgDetails = computed(() => (imgItem.value?.codes ?? []).flatMap((c) => c.images.map((m) => ({ label: m.label, src: m.src }))));

/* 样品间图片：白底/场景/测量/细节/包装/配件六类实物拍摄存档（原型期以当前商品主图与 SKU 图代样张）；默认前三张 */
const sampleRooms = computed(() => {
  const it = imgItem.value;
  const fb = it?.img ?? '/products/main.png';
  const s0 = it?.skus[0]?.img ?? fb;
  const s1 = it?.skus[1]?.img ?? s0;
  return [
    { label: '白底图', src: fb },
    { label: '场景图', src: s0 },
    { label: '测量图', src: s1 },
    { label: '细节特写', src: s1 },
    { label: '包装图', src: s0 },
    { label: '配件展示', src: fb },
  ];
});
const sampleMore = ref(false);
const sampleShown = computed(() => (sampleMore.value ? sampleRooms.value : sampleRooms.value.slice(0, 3)));

/* ---------- 优化提示（评分面板）：品控中心发起优化任务后，接待人在此看到店铺/商品分值与放宽售后阶段，据此放宽售后等处置 ----------
   店铺分对齐品控-线上监控店铺（店铺体验分/商品体验分/物流分/服务分）；放宽售后阶段＝优化任务下发的处置口径与结束方式。
   看板无实时会话→店铺/商品绑定，固定当前会话关联店铺与商品作静态呈现。 */
const optShop = computed(() => qcShops.value.find((s) => s.id === props.session.shopId) ?? qcShops.value[0]);
/* 悬浮球展示当前会话关联店铺的体验分评级（阈值同品控 SHOP_GRADE_CFG），球色随档位（GRADE_COLOR 单一出口） */
const ballGrade = computed(() => {
  const s = optShop.value;
  return s.isNew ? '新' : shopGradeOf(s.platform, s.score);
});
const ballColor = computed(() => GRADE_COLOR[ballGrade.value] ?? '#86909c');
/* 店铺分对齐品控-线上监控店铺；拼多多店铺额外带「发货体验分」维度 */
const optShopScores = computed(() => {
  const s = optShop.value;
  const arr = [
    { k: '店铺体验分', v: s.score },
    { k: '商品体验分', v: s.goods },
    { k: '物流分', v: s.logistics },
    { k: '服务分', v: s.service },
  ];
  if (s.deliver != null) arr.push({ k: '发货体验分', v: s.deliver });
  return arr;
});
/* 放宽售后阶段按店铺区分：达到指标后结束（目标分值，开放式无结束日）／周期内优化（固定起止周期）；active=false 时该店铺未处于放宽售后阶段 */
const SHOP_LOOSE: Record<string, { active: boolean; plan: string; endMode: string; metric: string; target: number; start: string; end?: string }> = {
  'PDD-6033': { active: true, plan: '放宽售后', endMode: '达到指标后结束', metric: '店铺体验分', target: 4.6, start: '2026-05-06' },
  'TB-2063': { active: true, plan: '放宽售后', endMode: '周期内优化', metric: '店铺体验分', target: 4.6, start: '2026-10-01', end: '2026-11-30' },
  'KS-5036': { active: true, plan: '放宽售后', endMode: '达到指标后结束', metric: '物流分', target: 4.6, start: '2026-09-01' },
  'TB-2088': { active: true, plan: '放宽售后', endMode: '达到指标后结束', metric: '服务分', target: 4.4, start: '2026-08-12' },
};
const optLoose = computed(() => SHOP_LOOSE[optShop.value.id] ?? { active: false, plan: '', endMode: '', metric: '', target: 0, start: '' });
/* 商品分 + 商品雷点按商品区分（该商品命中的高频问题类型，接待时优先规避/安抚）；商品名取当前会话关联商品 */
const GOODS_EXP: Record<string, { expScore: number; grade: string; mines: { name: string; n: number }[] }> = {
  K001: { expScore: 4.3, grade: 'B', mines: [ { name: '色差/与描述不符', n: 12 }, { name: '承重/结构问题', n: 8 }, { name: '物流破损', n: 5 }, { name: '安装困难', n: 3 } ] },
  K002: { expScore: 4.6, grade: 'A', mines: [ { name: '尺码偏小', n: 9 }, { name: '开胶/脱线', n: 4 } ] },
  K003: { expScore: 4.1, grade: 'C', mines: [ { name: '开胶/脱线', n: 14 }, { name: '色差/与描述不符', n: 7 }, { name: '尺码偏小', n: 6 } ] },
  K004: { expScore: 4.8, grade: 'A', mines: [ { name: '过敏/刺激', n: 3 } ] },
  K005: { expScore: 4.5, grade: 'B', mines: [ { name: '油腻/闷痘', n: 5 }, { name: '香味过重', n: 2 } ] },
  K006: { expScore: 4.2, grade: 'B', mines: [ { name: '偏重/脚感硬', n: 8 }, { name: '色差/与描述不符', n: 5 } ] },
};
const optGoods = computed(() => ({ name: sessionProduct.value?.name ?? '', ...(GOODS_EXP[props.session.productId] ?? GOODS_EXP.K001) }));
/* 商品优化阶段：与店铺放宽售后条同源的两种结束样式——达标后优化结束（开放式目标分）／周期内优化（固定起止）；
   按商品事实展示（不随会话优化类型隐藏），active=false 即该商品无在途商品优化任务 */
const GOODS_OPT: Record<string, { active: boolean; plan: string; endMode: string; metric: string; target: number; start: string; end?: string }> = {
  K001: { active: true, plan: '放宽售后', endMode: '达标后优化结束', metric: '商品体验分', target: 4.6, start: '2026-05-06' },
  K002: { active: true, plan: '商品优化', endMode: '周期内优化', metric: '商品体验分', target: 0, start: '2026-10-12', end: '2026-12-10' },
  K003: { active: true, plan: '商品优化', endMode: '周期内优化', metric: '商品体验分', target: 0, start: '2026-10-01', end: '2026-11-30' },
  K006: { active: true, plan: '放宽售后', endMode: '达标后优化结束', metric: '商品体验分', target: 4.5, start: '2026-09-15' },
};
const optGoodsStage = computed(() => GOODS_OPT[props.session.productId] ?? { active: false, plan: '', endMode: '', metric: '', target: 0, start: '' });
const cycleDays = (start: string, end: string) => Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1;
/* 评分段默认折叠（上午定稿口径）：收起仅留店铺分标签行＋徽章＋前两枚分值卡，展开还原阶段条与商品分全量 */
const optExpanded = ref(false);
const optShownScores = computed(() => (optExpanded.value ? optShopScores.value : optShopScores.value.slice(0, 2)));
</script>

<template>
  <!-- 单一入口卡（竖排白卡两档 icon+label、档间发丝线）：整卡可拖动；点某档（非拖动）开关对应独立面板，多面板可同屏共存 -->
  <div class="cwb-entries" :style="{ left: entriesPos.x + 'px', top: entriesPos.y + 'px' }" @pointerdown="onEntriesDown">
    <!-- 评分·商品信息·标记合并单入口：icon 直接展示评级字母（评分一眼可见），红点提示快捷键未配置 -->
    <button type="button" class="cwb-entry-wrap" :class="{ on: opens.goods }" :title="hotkeyMissing ? '评分·商品信息·标记（有大类未配置标签快捷键）' : '评分·商品信息·标记'" @click="onEntryClick('goods')">
      <span class="cwb-entry-ic grade" :style="{ '--gc': ballColor }">{{ ballGrade }}</span>
      <i v-if="hotkeyMissing" class="cwb-entry-dot"></i>
      <span class="cwb-entry-lb">商品·标记</span>
    </button>
    <button type="button" class="cwb-entry-wrap" :class="{ on: opens.img }" title="图片信息对比" @click="onEntryClick('img')">
      <span class="cwb-entry-ic">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
      </span>
      <span class="cwb-entry-lb">图片对比</span>
    </button>
  </div>

  <!-- ============ 面板一：评分·商品信息·标记（三模块顺序由配置页拖动决定；评分段默认折叠；编辑/保存/取消在商品信息模块标题行；齿轮进看板配置二级页） ============ -->
  <aside v-if="opens.goods" class="cwb-panel" :style="{ left: posOf('goods').x + 'px', top: posOf('goods').y + 'px', width: szOf('goods').w + 'px', height: szOf('goods').h ? szOf('goods').h + 'px' : 'auto', maxHeight: szOf('goods').h ? 'none' : PANEL_META.goods.max + 'px', zIndex: panelZ.goods }" @pointerdown="raise('goods')">
    <div class="cwb-head" @pointerdown="onHeadDown($event, 'goods')" @pointermove="onHeadMove" @pointerup="onHeadUp">
      <button v-if="tagView === 'hotkey'" type="button" class="cwb-fold back" title="返回评分·商品信息·标记" @click="tagView = 'tag'">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 6 9 12 15 18" /></svg>
      </button>
      <span class="cwb-head-t">{{ tagView === 'hotkey' ? '看板配置' : '评分·商品信息·标记' }}</span>
      <!-- 看板配置入口：二级页拖动排序三大模块＋逐大类配置标签快捷键 -->
      <button v-if="tagView === 'tag'" type="button" class="cwb-fold" title="看板配置" @click="tagView = 'hotkey'">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82v-.01a1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33h.01a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h.01a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a2 2 0 01-.33 1.82v.01a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" /></svg>
      </button>
      <button type="button" class="cwb-fold" title="收起" @click="opens.goods = false">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 6 9 12 15 18" /></svg>
      </button>
    </div>
    <div v-if="tagView === 'tag'" class="cwb-body">
      <!-- 评分（店铺·商品分）：默认折叠仅留店铺分行＋徽章＋前两枚分值卡，箭头展开还原阶段条与商品分全量 -->
      <section data-mod="opt" :style="{ order: blockIdx('opt') }">
        <div class="cwb-sec">
          <div class="cwb-sec-t cwb-opt-sec-t">
            <span>店铺分</span>
            <!-- 放宽售后徽章＝店铺优化任务处置状态（不常驻：仅有店铺优化任务时展示） -->
            <template v-if="session.optKind === 'shop'">
              <span v-if="optLoose.active" class="cwb-opt-badge">放宽售后中</span>
              <span v-else class="cwb-opt-badge off">未放宽</span>
            </template>
            <button type="button" class="cwb-opt-fold" :class="{ open: optExpanded }" :title="optExpanded ? '收起评分' : '展开评分'" @click="optExpanded = !optExpanded">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
            </button>
          </div>
          <div class="cwb-opt-metrics">
            <div v-for="m in optShownScores" :key="m.k" class="cwb-opt-metric">
              <div class="k">{{ m.k }}</div>
              <div class="v">{{ m.v.toFixed(2) }}</div>
            </div>
          </div>
          <!-- 放宽售后阶段＝店铺优化任务下发的处置口径（不常驻）；周期态换琥珀色带起止周期 -->
          <div v-if="optExpanded && session.optKind === 'shop' && optLoose.active" class="cwb-opt-loose" :class="{ cycle: !!optLoose.end }">
            <div class="cwb-opt-loose-h">{{ optLoose.plan }}阶段 · {{ optLoose.endMode }}</div>
            <div v-if="optLoose.end" class="cwb-opt-loose-b">优化周期 {{ optLoose.start }} ~ {{ optLoose.end }} · 共 {{ cycleDays(optLoose.start, optLoose.end) }} 天</div>
            <div v-else class="cwb-opt-loose-b">目标 {{ optLoose.metric }} ≥ {{ optLoose.target.toFixed(2) }} 分 · {{ optLoose.start }} 起至今</div>
          </div>
        </div>

        <!-- 商品分：当前会话关联商品的分值与档位（折叠时隐藏） -->
        <div v-if="optExpanded" class="cwb-sec">
          <div class="cwb-sec-t">商品分</div>
          <div class="cwb-opt-goods">
            <div class="cwb-opt-goods-score">{{ optGoods.expScore.toFixed(1) }}</div>
            <div class="cwb-opt-goods-grade">{{ optGoods.grade }}</div>
          </div>
          <!-- 商品优化阶段：达标后优化结束（绿·开放式目标分）／周期内优化（琥珀·固定起止），仅有在途商品优化任务时展示 -->
          <div v-if="optGoodsStage.active" class="cwb-opt-loose" :class="{ cycle: !!optGoodsStage.end }">
            <div class="cwb-opt-loose-h">{{ optGoodsStage.plan }}阶段 · {{ optGoodsStage.endMode }}</div>
            <div v-if="optGoodsStage.end" class="cwb-opt-loose-b">优化周期 {{ optGoodsStage.start }} ~ {{ optGoodsStage.end }} · 共 {{ cycleDays(optGoodsStage.start, optGoodsStage.end) }} 天</div>
            <div v-else class="cwb-opt-loose-b">目标 {{ optGoodsStage.metric }} ≥ {{ optGoodsStage.target.toFixed(2) }} 分 · {{ optGoodsStage.start }} 起至今</div>
          </div>
          <!-- 安抚提示＋商品雷点＝体验分优化任务的接待指引（不常驻） -->
          <template v-if="session.optKind === 'exp'">
            <div class="cwb-opt-goods-tip solo">分值偏低，接待时优先安抚并主动给出售后方案</div>
            <div class="cwb-opt-mine-t">商品雷点</div>
            <div class="cwb-opt-mines">
              <span v-for="mn in optGoods.mines" :key="mn.name" class="cwb-opt-mine">{{ mn.name }}<b>{{ mn.n }}</b></span>
            </div>
          </template>
        </div>
      </section>
      <section data-mod="kb" :style="{ order: blockIdx('kb') }">
        <!-- 模块标题行：编辑/取消/保存归属商品信息模块（不放面板头部） -->
        <div class="cwb-mod-h">
          <span class="cwb-mod-h-t">商品信息</span>
          <span class="cwb-kb-acts">
            <template v-if="!editing">
              <button type="button" class="cwb-kb-link" @click="startEdit">编辑</button>
            </template>
            <template v-else>
              <button type="button" class="cwb-kb-foot-btn ghost" @click="cancelEdit">取消</button>
              <button type="button" class="cwb-kb-foot-btn primary" @click="saveEdit">保存</button>
            </template>
          </span>
        </div>
        <!-- 多商品来源切换条：用户订单 / 浏览足迹；等宽两列不裁切；单商品来源不渲染 -->
        <div v-if="hasOrder && hasBrowse" class="cwb-prod-source-tabs">
          <button type="button" :class="{ on: prodSource === 'order' }" @click="prodSource = 'order'">用户订单</button>
          <button type="button" :class="{ on: prodSource === 'browse' }" @click="prodSource = 'browse'">浏览足迹</button>
        </div>
        <div v-if="prodEntries.length > 1" class="cwb-prod-cards">
          <button
            v-for="e in prodEntries"
            :key="e.it.id"
            type="button"
            class="cwb-prod-card"
            :class="{ on: e.it.id === (item?.id ?? '') }"
            @click="selItemId = e.it.id"
          >
            <img class="cwb-prod-card-img" :src="e.it.img" alt="">
            <span class="cwb-prod-card-info">
              <span class="cwb-prod-card-name" @mouseenter="showTip" @mouseleave="hideTip">{{ e.it.name }}</span>
              <span class="cwb-prod-card-id">商品ID {{ e.it.id }}</span>
            </span>
            <i v-if="e.it.id === sessionItemId" class="cwb-prod-card-sess">本会话</i>
          </button>
        </div>
        <!-- 商品ID维度（唯一维度：系列编码维度与维度切换器已按需求移除） -->
        <div class="cwb-id-cols">
          <div class="cwb-id-main">
            <!-- SKU信息：SKU直显卡片（用户订单卡同款卡语言、暖橙区分；内容=SKU图/名称）；默认4个，超出向下展开剩余 -->
            <div class="cwb-kb-sec">
              <div class="cwb-kb-sec-t">SKU信息</div>
              <div class="cwb-sku-cards">
                <div
                  v-for="s in skusShown"
                  :key="s.id"
                  role="button"
                  tabindex="0"
                  class="cwb-sku-card"
                  :class="{ on: s.id === (sku?.id ?? '') }"
                  @click="selSku = s.id; selCodeI = s.codes[0]?.code ?? ''"
                  @keydown.enter="selSku = s.id; selCodeI = s.codes[0]?.code ?? ''"
                >
                  <img class="cwb-sku-card-img" :src="s.img" alt="">
                  <span class="cwb-sku-card-name" @mouseenter="showTip" @mouseleave="hideTip">{{ s.name }}</span>
                  <i v-if="s.id === sessionSkuId" class="cwb-sku-card-sess">会话</i>
                </div>
              </div>
              <button v-if="skuRest > 0" ref="skuMoreEl" type="button" class="cwb-sku-more" :class="{ open: skuExpanded }" @click="skuExpanded = !skuExpanded">
                {{ skuExpanded ? '收起' : `展开更多(${skuRest})` }}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
              </button>
            </div>

            <div class="cwb-code-chips">
              <button
                v-for="c in codeChipsI"
                :key="c.code"
                type="button"
                class="cwb-code-chip slim"
                :class="{ on: c.code === (codeI?.code ?? '') }"
                @click="selCodeI = c.code"
              >
                <b>{{ c.code }}</b>
                <span>{{ c.name }}</span>
              </button>
            </div>

            <div class="cwb-kb-sec">
              <div class="cwb-kb-sec-t">
                基础信息
                <!-- 查看态不挂动作钮（编辑/新增仅编辑态展示）；进入编辑态入口在底部固定栏 -->
                <template v-if="editing === 'I'">
                  <button type="button" class="cwb-edit" @click="saveEdit">保存</button>
                  <button type="button" class="cwb-edit cancel" @click="cancelEdit">取消</button>
                </template>
              </div>
              <div class="cwb-base-grid">
                <div v-for="r in rowsI" :key="r.label" class="cwb-base-cell">
                  <span class="k">{{ r.label }}</span>
                  <input v-if="editing === 'I'" v-model="r.value" class="cwb-base-inp">
                  <span v-else class="v">{{ r.value }}</span>
                </div>
              </div>
            </div>

            <div class="cwb-kb-sec cwb-kb-media">
              <div class="cwb-kb-sec-t">图片信息</div>
              <div class="cwb-img-tabs">
                <button v-for="cat in KB_IMAGE_CATS" :key="cat" type="button" :class="{ on: imgCat === cat }" @click="imgCat = cat">
                  {{ cat }}({{ imgCount(codeI, cat) }})
                </button>
              </div>
              <div class="cwb-media-row">
                <div v-for="m in imagesOf(codeI)" :key="m.label" class="cwb-media">
                  <span class="cwb-media-img"><img :src="m.src" alt=""></span>
                  <span class="cwb-media-t">{{ m.label }}</span>
                  <div class="cwb-media-ops">
                    <button type="button" @click="openPreview('img', m)">查看</button>
                    <button type="button" @click="sendMedia('img', m)">发送到当前会话</button>
                  </div>
                </div>
                <div v-if="editing === 'I'" class="cwb-media add" title="新增图片" @click="openAdd('img', 'images')"><span class="cwb-media-img plus">＋</span><span class="cwb-media-t">新增</span></div>
              </div>
            </div>

            <div class="cwb-kb-sec cwb-kb-media">
              <div class="cwb-kb-sec-t">商品视频</div>
              <div class="cwb-media-row">
                <div v-for="m in codeI?.videos ?? []" :key="m.label" class="cwb-media">
                  <span class="cwb-media-img video"><img :src="m.src" alt=""><i class="cwb-play">▶</i></span>
                  <span class="cwb-media-t">{{ m.label }}</span>
                  <div class="cwb-media-ops">
                    <button type="button" @click="openPreview('video', m)">查看</button>
                    <button type="button" @click="sendMedia('video', m)">发送到当前会话</button>
                  </div>
                </div>
                <div v-if="editing === 'I'" class="cwb-media add" title="新增视频" @click="openAdd('video', 'videos')"><span class="cwb-media-img plus">＋</span><span class="cwb-media-t">新增</span></div>
              </div>
            </div>

            <div class="cwb-kb-sec cwb-kb-media">
              <div class="cwb-kb-sec-t">商品安装/使用视频</div>
              <div class="cwb-media-row">
                <div v-for="m in codeI?.guides ?? []" :key="m.label" class="cwb-media">
                  <span class="cwb-media-img video"><img :src="m.src" alt=""><i class="cwb-play">▶</i></span>
                  <span class="cwb-media-t">{{ m.label }}</span>
                  <div class="cwb-media-ops">
                    <button type="button" @click="openPreview('video', m)">查看</button>
                    <button type="button" @click="sendMedia('video', m)">发送到当前会话</button>
                  </div>
                </div>
                <div v-if="editing === 'I'" class="cwb-media add" title="新增视频" @click="openAdd('video', 'guides')"><span class="cwb-media-img plus">＋</span><span class="cwb-media-t">新增</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 打标签块（原独立标记面板并入本面板，叠于商品信息之下）：关联商品 → 已选标签 → 标签·问题类型 -->
      <section data-mod="tag" :style="{ order: blockIdx('tag') }">
        <div class="cwb-sec">
          <div class="cwb-sec-t">关联商品</div>
          <!-- 商品编码按系列编码分组：系列编码为组标题，组内为该系列商品编码；组内编码数大于一时提供「全部」 -->
          <div class="cwb-code-groups">
            <div v-for="g in codeGroups" :key="g.key" class="cwb-code-group">
              <div class="cwb-code-gt" :title="g.title">{{ g.title }}</div>
              <div class="cwb-code-tags">
                <button
                  v-if="g.codes.length > 1"
                  type="button"
                  class="cwb-code-tag cwb-code-all"
                  :class="{ on: isAllOf(g) }"
                  title="选择该系列编码下全部商品编码"
                  @click="pickAllOf(g)"
                >全部</button>
                <button
                  v-for="c in g.codes"
                  :key="c.value"
                  type="button"
                  class="cwb-code-tag"
                  :class="{ on: selCodes.includes(c.value) }"
                  :title="c.label"
                  @click="toggleCode(c.value)"
                >{{ c.value }}</button>
              </div>
            </div>
          </div>
        </div>

        <div class="cwb-sec">
          <div class="cwb-sec-t">已选标签</div>
          <!-- 已选标签按商品编码分组：组标题＋标签 chips，点 × 快速清除；无其它描述文案 -->
          <div v-for="g in taggedGroups" :key="g.key" class="cwb-sel-group">
            <div class="cwb-code-gt" :title="g.title">{{ g.title }}</div>
            <div class="cwb-sel-tags">
              <span v-for="t in g.items" :key="t.id" class="cwb-sel-tag" :title="`${t.cat}·${t.sub}`">
                {{ t.sub }}
                <button type="button" class="cwb-tag-x" title="清除该标签" @click="removeTag(t.id)">×</button>
              </span>
            </div>
          </div>
        </div>

        <div class="cwb-sec">
          <div class="cwb-sec-t">标签 · 问题类型</div>
          <!-- 大类每行三枚等长；各大类独立收起/展开（默认收起），展开后子标签横排成整行带；点子标签即选中打标 -->
          <div class="cwb-cat-tags">
            <template v-for="c in cats" :key="c.name">
              <button type="button" class="cwb-cat-tag" :class="{ shut: !isCatOpen(c.name) }" :title="c.name" @click="toggleCat(c.name)">
                <span class="cwb-cat-name">{{ c.name }}</span>
                <svg class="cwb-cat-caret" :class="{ shut: !isCatOpen(c.name) }" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
              </button>
              <div v-if="isCatOpen(c.name)" class="cwb-sub-row">
                <button
                  v-for="s in c.subs.filter((x) => !x.fixed)"
                  :key="s.id"
                  type="button"
                  class="cwb-sub"
                  :class="{ on: isSubOn(s.name) }"
                  :title="s.name"
                  @click="pickSub(c.name, s.name)"
                >{{ s.name }}</button>
              </div>
            </template>
          </div>
        </div>
      </section>
    </div>

    <!-- 二级页：看板配置（模块顺序拖动排序＋每个大类一枚标签快捷键） -->
    <div v-else class="cwb-body">
      <section>
        <div class="cwb-sec-t">模块顺序</div>
        <div class="cwb-sort-list">
          <div
            v-for="k in blockOrder"
            :key="k"
            class="cwb-sort-row"
            :class="{ drag: sortKey === k }"
            :data-mod="k"
            title="拖动调整模块顺序"
            @pointerdown="onSortDown($event, k)"
            @pointermove="onSortMove"
            @pointerup="onSortUp"
            @pointercancel="onSortUp"
          >
            <i class="cwb-sort-grip">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>
            </i>
            <span class="cwb-sort-name">{{ BLOCK_NAMES[k] }}</span>
            <span class="cwb-sort-idx">{{ blockIdx(k) + 1 }}</span>
          </div>
        </div>
      </section>
      <section>
        <div class="cwb-sec-t">标签快捷键</div>
        <div class="cwb-hot-list">
          <div v-for="c in cats" :key="c.name" class="cwb-hot-row">
            <span class="cwb-hot-name" :title="c.name">{{ c.name }}</span>
            <button
              type="button"
              class="cwb-hot-key"
              :class="{ empty: !hotkeyOf(c.name), cap: captureCat === c.name }"
              :title="captureCat === c.name ? '按下组合键录入，Esc 取消' : '点击修改快捷键'"
              @click="startCapture(c.name)"
            >{{ captureCat === c.name ? '按下组合键' : (hotkeyOf(c.name) ? fmtCombo(hotkeyOf(c.name)) : '未配置') }}</button>
            <button v-if="hotkeyOf(c.name) && captureCat !== c.name" type="button" class="cwb-hot-x" title="清除快捷键" @click="clearHotkey(c.name)">×</button>
          </div>
        </div>
      </section>
    </div>
    <i class="cwb-rz e" @pointerdown="onRzDown($event, 'goods', 'e')"></i>
    <i class="cwb-rz s" @pointerdown="onRzDown($event, 'goods', 's')"></i>
    <i class="cwb-rz se" @pointerdown="onRzDown($event, 'goods', 'se')"></i>
  </aside>

  <!-- ============ 面板三：图片信息对比（商品详情图片 vs 样品间图片，独立浮层） ============ -->
  <aside v-if="opens.img" class="cwb-panel" :style="{ left: posOf('img').x + 'px', top: posOf('img').y + 'px', width: szOf('img').w + 'px', height: szOf('img').h ? szOf('img').h + 'px' : 'auto', maxHeight: szOf('img').h ? 'none' : PANEL_META.img.max + 'px', zIndex: panelZ.img }" @pointerdown="raise('img')">
    <div class="cwb-head" @pointerdown="onHeadDown($event, 'img')" @pointermove="onHeadMove" @pointerup="onHeadUp">
      <span class="cwb-head-t">图片信息对比</span>
      <button type="button" class="cwb-fold" title="收起" @click="opens.img = false">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 6 9 12 15 18" /></svg>
      </button>
    </div>
    <div class="cwb-body cwb-body-img">
      <!-- 商品切换：会话订单所含商品（会话商品带角标、默认选中）；多商品时在此切换 -->
      <div class="cwb-imgcmp-bar">
        <div class="cwb-imgcmp-prods">
          <button
            v-for="e in imgProds"
            :key="e.it.id"
            type="button"
            class="cwb-imgcmp-prod"
            :class="{ on: e.it.id === (imgItem?.id ?? '') }"
            :title="e.it.name"
            @click="imgItemId = e.it.id"
          >
            <img class="cwb-imgcmp-prod-img" :src="e.it.img" alt="">
            <span class="cwb-imgcmp-prod-n">{{ e.it.name }}</span>
            <i v-if="e.it.id === sessionItemId" class="cwb-prod-card-sess">会话</i>
          </button>
        </div>
        <!-- SKU 切换：SKU 主图随 SKU 不同；商品主图/详情图为商品粒度公用不随 SKU 变 -->
        <div class="cwb-imgcmp-skus">
          <button
            v-for="s in imgItem?.skus ?? []"
            :key="s.id"
            type="button"
            class="cwb-imgcmp-sku"
            :class="{ on: s.id === imgSku?.id }"
            :title="s.name"
            @click="imgSkuId = s.id"
          ><img :src="s.img" alt=""><span>{{ s.name }}</span></button>
        </div>
      </div>
      <div class="cwb-imgcmp">
        <!-- 左：商品图片（SKU主图随切换变化；商品主图/详情图公用） -->
        <div class="cwb-imgcmp-l">
          <div class="cwb-sec-t">SKU主图 · {{ imgSku?.name ?? '' }}</div>
          <div class="cwb-media-row">
            <div v-if="imgSku" class="cwb-media">
              <span class="cwb-media-img"><img :src="imgSku.img" alt=""></span>
              <div class="cwb-media-ops">
                <button type="button" @click="openPreview('img', { label: imgSku.name, src: imgSku.img })">查看</button>
                <button type="button" @click="sendMedia('img', { label: imgSku.name, src: imgSku.img })">发送到当前会话</button>
              </div>
            </div>
          </div>
          <div class="cwb-sec-t">商品主图</div>
          <div class="cwb-media-row">
            <div v-if="imgItem" class="cwb-media">
              <span class="cwb-media-img"><img :src="imgItem.img" alt=""></span>
              <div class="cwb-media-ops">
                <button type="button" @click="openPreview('img', { label: '商品主图', src: imgItem.img })">查看</button>
                <button type="button" @click="sendMedia('img', { label: '商品主图', src: imgItem.img })">发送到当前会话</button>
              </div>
            </div>
          </div>
          <div class="cwb-sec-t">详情图</div>
          <div class="cwb-media-row">
            <div v-for="m in imgDetails" :key="m.label" class="cwb-media">
              <span class="cwb-media-img"><img :src="m.src" alt=""></span>
              <div class="cwb-media-ops">
                <button type="button" @click="openPreview('img', m)">查看</button>
                <button type="button" @click="sendMedia('img', m)">发送到当前会话</button>
              </div>
            </div>
          </div>
        </div>
        <!-- 右：样品间图片，默认前三张，点击展开更多 -->
        <div class="cwb-imgcmp-r">
          <div class="cwb-sec-t">样品间图片</div>
          <div class="cwb-sample-row">
            <div v-for="m in sampleShown" :key="m.label" class="cwb-media">
              <span class="cwb-media-img"><img :src="m.src" alt=""></span>
              <span class="cwb-media-t">{{ m.label }}</span>
              <div class="cwb-media-ops">
                <button type="button" @click="openPreview('img', m)">查看</button>
                <button type="button" @click="sendMedia('img', m)">发送到当前会话</button>
              </div>
            </div>
          </div>
          <button v-if="sampleRooms.length > 3" type="button" class="cwb-imgcmp-more" @click="sampleMore = !sampleMore">{{ sampleMore ? '收起' : `展开更多(${sampleRooms.length - 3})` }}</button>
        </div>
      </div>
    </div>
    <i class="cwb-rz e" @pointerdown="onRzDown($event, 'img', 'e')"></i>
    <i class="cwb-rz s" @pointerdown="onRzDown($event, 'img', 's')"></i>
    <i class="cwb-rz se" @pointerdown="onRzDown($event, 'img', 'se')"></i>
  </aside>

  <!-- 预览/新增素材弹窗：独立于面板渲染（样式作用域 .cwb-modalwrap） -->
  <div class="cwb-modalwrap">
    <Modal v-if="preview" :title="preview.kind === 'video' ? '视频预览' : '图片预览'" :sub="preview.label" size="md" @close="preview = null">
      <div class="cwb-preview">
        <img :src="preview.src" alt="">
        <i v-if="preview.kind === 'video'" class="cwb-preview-play">▶</i>
      </div>
    </Modal>

    <!-- 新增素材上传弹窗：点「新增」瓦片打开，选文件预览后确认写入 -->
    <Modal v-if="addTarget" :title="addTarget.kind === 'video' ? '新增视频' : '新增图片'" size="md" @close="closeAdd">
      <input ref="addInput" type="file" :accept="addTarget.kind === 'video' ? 'video/*' : 'image/*'" hidden @change="onPickAddFile">
      <div class="cwb-add-drop" @click="addInput?.click()">
        <template v-if="addFile">
          <img v-if="addTarget.kind === 'img'" class="cwb-add-prev" :src="addFile.url" alt="">
          <video v-else class="cwb-add-prev" :src="addFile.url" />
          <span class="cwb-add-name">{{ addFile.name }}</span>
        </template>
        <template v-else>
          <span class="cwb-add-plus">＋</span>
          <span class="cwb-add-hint">点击选择{{ addTarget.kind === 'video' ? '视频' : '图片' }}文件</span>
        </template>
      </div>
      <template #foot>
        <button type="button" class="cwb-kb-foot-btn ghost" @click="closeAdd">取消</button>
        <button type="button" class="cwb-kb-foot-btn primary" :disabled="!addFile" @click="confirmAdd">确认</button>
      </template>
    </Modal>
  </div>

  <!-- 快捷键悬浮面板：头部可拖动；商品(ID)→商品编码→数字键打标三步；方向键切换选择、Enter/空格确认编码 -->
  <div v-if="hotCat" class="cwb-hotpal" :style="hotpalPos ? { left: hotpalPos.x + 'px', top: hotpalPos.y + 'px', transform: 'none' } : null">
    <div class="cwb-hotpal-h" @pointerdown="onHotHeadDown" @pointermove="onHotHeadMove" @pointerup="onHotHeadUp">
      <span class="cwb-hotpal-t">{{ hotCat }}</span>
      <kbd>{{ fmtCombo(hotkeyOf(hotCat)) }}</kbd>
    </div>
    <!-- 第一步：选商品 ID（等宽卡片，默认当前会话商品带「会话」角标） -->
    <div v-if="hotItems.length" class="cwb-hotpal-sec">
      <div class="cwb-hotpal-sec-t">商品</div>
      <div class="cwb-hotpal-prods">
        <button
          v-for="(e, i) in hotItems"
          :key="e.it.id"
          type="button"
          class="cwb-hotpal-prod"
          :class="{ on: hotItemIdOn(e.it.id), cur: hotCursor.row === 'prod' && hotCursor.i === i }"
          :title="e.it.name"
          @click="hotPickItem('prod', i)"
        >
          <img :src="e.it.img" alt="">
          <span>{{ e.it.name }}</span>
          <i v-if="e.it.id === sessionItemId" class="cwb-hotpal-sess">会话</i>
        </button>
      </div>
    </div>
    <!-- 第二步：选商品编码（与面板关联商品同口径：全部＋编码多选） -->
    <div v-if="codeGroups.length" class="cwb-hotpal-sec">
      <div class="cwb-hotpal-sec-t">商品编码</div>
      <div class="cwb-hotpal-codes">
        <button
          v-for="(c, i) in hotCodeItems"
          :key="c.all ? 'all' : c.value"
          type="button"
          class="cwb-hotpal-code"
          :class="{ all: c.all, on: c.all ? isAllOf(codeGroups[0]) : selCodes.includes(c.value), cur: hotCursor.row === 'code' && hotCursor.i === i }"
          :title="c.label"
          @click="hotPickItem('code', i)"
        ><b>{{ c.all ? '全部' : c.value }}</b><span v-if="!c.all">{{ c.label.split(' ').slice(1).join(' ') }}</span></button>
      </div>
    </div>
    <!-- 第三步：数字键/点行打标 -->
    <div class="cwb-hotpal-subs">
      <button
        v-for="(s, i) in hotSubs"
        :key="s.id"
        type="button"
        class="cwb-hotpal-row"
        :class="{ on: isSubOn(s.name) }"
        :title="s.name"
        @click="hotPick(i)"
      ><kbd>{{ i + 1 }}</kbd><span class="cwb-hotpal-name">{{ s.name }}</span></button>
    </div>
  </div>
  <!-- 名称溢出气泡：单例挂 body，避免被面板 overflow 裁切 -->
  <Teleport to="body">
    <Transition name="cwb-tip">
      <div v-if="tip" ref="tipEl" class="cwb-tip" :class="{ below: tip.below }" :style="tipStyle">{{ tip.text }}</div>
    </Transition>
  </Teleport>
</template>
