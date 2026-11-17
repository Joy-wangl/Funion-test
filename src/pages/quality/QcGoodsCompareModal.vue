<script setup lang="ts">
/* 商品对比弹窗（商品详情抽屉头部入口）：商品上架图 与 样品间实拍存档 两列并置供人工目视比对，
   不做一致/差异判定；两个数据源各自持有独立的图片/素材类型（非一对一配对），各列按自己的类型筛选；图片点击放大 */
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';

const props = defineProps<{
  product: {
    name: string; thumb: string; skus: string[];
    skuThumbs?: Record<string, string>;
    goodId?: string; listedAt?: string;
  };
  initialSku: string;
  onClose: () => void;
}>();

/* 左列＝商品上架图类型（电商平台发布上传口径，用户定稿七类、顺序固定、禁增删猜）；右列＝样品间实拍存档类型；两侧类型集独立、不逐行配对 */
const PROD_TYPES = ['商品主图', 'SKU主图', '3:4主图', '详情图', '白底图', '场景图', '视频'] as const;
type ProdType = (typeof PROD_TYPES)[number];
/* 比例按平台发布上传基准：主图/SKU/白底/场景 1:1（一排三张），3:4主图/详情图/视频 3:4（一排两张）；count＝该类型上架素材张数 */
const PROD_TYPE_META: Record<ProdType, { tall: boolean; count: number; cap1: string }> = {
  商品主图: { tall: false, count: 5, cap1: '上架主图' },
  SKU主图: { tall: false, count: 1, cap1: '' },
  '3:4主图': { tall: true, count: 3, cap1: '上架3:4主图' },
  详情图: { tall: true, count: 4, cap1: '商品详情图' },
  白底图: { tall: false, count: 1, cap1: '上架白底图' },
  场景图: { tall: false, count: 2, cap1: '上架场景图' },
  视频: { tall: true, count: 1, cap1: '主图视频' },
};
const SAMPLE_CATS = ['正面实拍', '侧面实拍', '细节实拍', '材质实拍', '包装实拍'] as const;
type SampleCat = (typeof SAMPLE_CATS)[number];
const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};

/* 默认跟随抽屉左轨选中 SKU；左轨为全部SKU 时取首 SKU */
const sku = ref(props.initialSku || props.product.skus[0] || '');
/* SKU 切换排：默认一排只展示放得下的 pill；排不下时行尾 +N 计数，点击向下展开多行（全展示＋收起）。
   测量行 .qc-gc-skus-m 镜像全部 pill 的单排换行几何（隐藏不交互），据此算一排溢出数 */
const skusMeasure = ref<HTMLElement | null>(null);
const skuExpanded = ref(false);
const skuFitCount = ref(props.product.skus.length);
const CHIP_W = 48; /* 行尾计数 pill 宽＋间距预留，保证计数不挤掉图片 pill */
const measureSkus = () => {
  const el = skusMeasure.value;
  if (!el) return;
  const pills = [...el.children] as HTMLElement[];
  const W = el.clientWidth;
  let k = 0;
  for (const p of pills) {
    if (p.offsetTop > 0 || p.offsetLeft + p.offsetWidth + 8 + CHIP_W > W) break;
    k++;
  }
  skuFitCount.value = k;
};
onMounted(() => {
  nextTick(measureSkus);
  window.addEventListener('resize', measureSkus);
});
onUnmounted(() => window.removeEventListener('resize', measureSkus));
const skuHidden = computed(() => Math.max(0, props.product.skus.length - skuFitCount.value));
const shownSkus = computed(() => (skuExpanded.value ? props.product.skus : props.product.skus.slice(0, skuFitCount.value)));
const prodCat = ref<'all' | ProdType>('all');
const sampleCat = ref<'all' | SampleCat>('all');
const preview = ref<{ label: string; sub: string; src: string } | null>(null);

const skuImg = computed(() => props.product.skuThumbs?.[sku.value] ?? props.product.thumb);
/* 左列按类型分节（顺序＝PROD_TYPES）；SKU主图单独成节单张，其余类型按各自比例成排；药丸筛选节 */
const prodSecs = computed(() => PROD_TYPES
  .filter((t) => prodCat.value === 'all' || prodCat.value === t)
  .map((t) => {
    const meta = PROD_TYPE_META[t];
    return {
      type: t as string,
      tall: meta.tall,
      tiles: Array.from({ length: meta.count }, (_, i) => ({
        cap: t === 'SKU主图' ? sku.value : meta.count > 1 ? `${t} ${i + 1}` : meta.cap1,
        src: t === 'SKU主图' ? skuImg.value : hash(`${props.product.goodId ?? ''}-${sku.value}-${t}-${i}`) % 2 === 0 ? props.product.thumb : skuImg.value,
      })),
    };
  }));
const sampleRows = computed(() => SAMPLE_CATS
  .filter((c) => sampleCat.value === 'all' || sampleCat.value === c)
  .map((c) => ({
    cat: c as string,
    src: hash(`${props.product.goodId ?? ''}-${sku.value}-s-${c}`) % 2 === 0 ? skuImg.value : props.product.thumb,
    note: '样品间实拍存档',
  })));
</script>

<template>
  <div class="chat-modal-mask" @click.self="props.onClose">
    <div class="chat-modal qc-gc-modal">
      <div class="chat-modal-head">
        <span class="d-title">商品对比</span>
        <span v-if="product.goodId" class="qc-gc-sub">商品ID {{ product.goodId }}</span>
        <span class="x" @click="props.onClose">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </span>
      </div>
      <!-- SKU 切换：一排只展示放得下的 pill；排不下时行尾 +N 计数、点击向下展开多行（默认跟随抽屉左轨选中 SKU） -->
      <div class="qc-gc-bar">
        <div class="qc-gc-skus" :class="{ open: skuExpanded }">
          <button
            v-for="sk in shownSkus"
            :key="sk"
            type="button"
            class="qc-gc-sku"
            :class="{ on: sk === sku }"
            :title="sk"
            @click="sku = sk"
          ><img :src="product.skuThumbs?.[sk] ?? product.thumb" alt="">{{ sk }}</button>
          <button
            v-if="skuHidden > 0"
            type="button"
            class="qc-gc-sku-more"
            :title="skuExpanded ? '收起 SKU' : `展开其余 ${skuHidden} 个 SKU`"
            @click="skuExpanded = !skuExpanded"
          >{{ skuExpanded ? '收起' : `+${skuHidden}` }}</button>
          <!-- 测量行：镜像全部 SKU pill 单排换行几何，隐藏不交互，仅算一排溢出数 -->
          <div ref="skusMeasure" class="qc-gc-skus-m" aria-hidden="true">
            <span v-for="sk in product.skus" :key="sk" class="qc-gc-sku"><img :src="product.skuThumbs?.[sk] ?? product.thumb" alt="">{{ sk }}</span>
          </div>
        </div>
      </div>
      <!-- 两数据源拼接并置（右列左缘发丝线分隔）：左＝上架图（SKU主图单独成节＋主图一排三张 1:1），右＝样品间实拍（竖 3:4）；
           比例按电商平台发布上传基准；各列头固定、内容区独立滑动（隐藏滚动条）；点击放大 -->
      <div class="qc-gc-body">
        <div class="qc-gc-col">
          <span class="qc-gc-colh">商品图片</span>
          <div class="qc-gc-cats">
            <button type="button" :class="{ active: prodCat === 'all' }" @click="prodCat = 'all'">全部</button>
            <button v-for="c in PROD_TYPES" :key="c" type="button" :class="{ active: prodCat === c }" @click="prodCat = c">{{ c }}</button>
          </div>
          <!-- 上架图按类型分节（顺序＝定稿七类）：SKU主图单独成节单张 1:1；商品主图/白底图/场景图一排三张 1:1；3:4主图/详情图/视频一排两张 3:4 -->
          <div class="qc-gc-scroll">
            <div v-for="sec in prodSecs" :key="sec.type" class="qc-gc-sec">
              <div class="qc-gc-sec-t">{{ sec.type }}</div>
              <div class="qc-gc-grid" :class="{ 'qc-gc-grid-tall': sec.tall }">
                <button
                  v-for="(tl, i) in sec.tiles"
                  :key="i"
                  type="button"
                  class="qc-gc-tile"
                  :title="`放大查看 ${tl.cap}`"
                  @click="preview = { label: `${sec.type} · ${tl.cap}`, sub: sec.type === 'SKU主图' ? '上架 SKU 图' : sec.type === '视频' ? '上架视频' : '上架图', src: tl.src }"
                >
                  <!-- 左列瓦片不带标题：类型信息由节标题承载，禁图下重复注（右列无节标题仍保留 caption） -->
                  <span class="qc-gc-tile-im"><img :src="tl.src" alt=""><i v-if="sec.type === '视频'" class="qc-gc-play"></i></span>
                </button>
              </div>
            </div>
          </div>
        </div>
        <div class="qc-gc-col qc-gc-col-r">
          <span class="qc-gc-colh">样品间图片</span>
          <div class="qc-gc-cats">
            <button type="button" :class="{ active: sampleCat === 'all' }" @click="sampleCat = 'all'">全部</button>
            <button v-for="c in SAMPLE_CATS" :key="c" type="button" :class="{ active: sampleCat === c }" @click="sampleCat = c">{{ c }}</button>
          </div>
          <div class="qc-gc-scroll">
            <div class="qc-gc-grid qc-gc-grid-tall">
              <button
                v-for="r in sampleRows"
                :key="r.cat"
                type="button"
                class="qc-gc-tile"
                :title="`放大查看 ${r.note}`"
                @click="preview = { label: `样品间 · ${r.cat}`, sub: r.note, src: r.src }"
              >
                <span class="qc-gc-tile-im"><img :src="r.src" alt=""></span>
                <span class="qc-gc-tile-cap">{{ r.cat }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      <!-- 放大预览：弹窗内覆盖层，点遮罩或关闭收回 -->
      <div v-if="preview" class="qc-gc-prev" @click.self="preview = null">
        <div class="qc-gc-prev-box">
          <span class="qc-gc-prev-t">{{ preview.label }}<i>{{ preview.sub }}</i></span>
          <img :src="preview.src" alt="">
          <button type="button" class="qc-gc-prev-x" @click="preview = null">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>
