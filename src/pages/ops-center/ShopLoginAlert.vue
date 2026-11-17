<script setup lang="ts">
/* ---------- 顶栏店铺登录失效提醒：口径与账号管理一致（该店卖家账号全部离线＝掉店）；
   顶栏只展示「卖家号登录失效 N」计数芯片，点击展开面板查看具体失效店铺；
   点击店铺行走掉店桥直达账号管理的管理账号抽屉 ---------- */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { PLATFORM_LOGO } from './data';
import { amOfflineShopNames, amOfflineSellerOfShop } from '../permission/accountData';
import { requestShopAcct } from '../../components/globalMsgData';

const expired = computed(() =>
  amOfflineShopNames.value
    .map((name) => {
      const r = amOfflineSellerOfShop(name);
      return r ? { name, platform: r.platform, login: r.login, acctId: r.acctId, updatedAt: r.updatedAt } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x),
);

const root = ref<HTMLElement | null>(null);
const open = ref(false);
const toggle = () => { open.value = !open.value; };
const onDocClick = (e: MouseEvent) => {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false;
};
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false; };
onMounted(() => {
  document.addEventListener('click', onDocClick);
  window.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick);
  window.removeEventListener('keydown', onKey);
});

const go = (acctId: string) => { open.value = false; requestShopAcct(acctId); };
</script>

<template>
  <div v-if="expired.length" ref="root" class="shop-login-alert">
    <button
      type="button" class="shop-alert-trigger" :class="{ open }"
      :aria-expanded="open"
      :title="`${expired.length} 个卖家号登录失效，点击查看`"
      @click="toggle"
    >
      <i class="shop-alert-blink" aria-hidden="true" />
      <span>卖家号登录失效</span>
      <b class="n">{{ expired.length }}</b>
    </button>

    <div v-if="open" class="shop-alert-panel">
      <button
        v-for="x in expired" :key="x.name" type="button" class="shop-alert-row"
        :title="`${x.name} · ${x.login} · ${x.updatedAt} 离线`"
        @click="go(x.acctId)"
      >
        <img class="shop-alert-logo" :src="PLATFORM_LOGO[x.platform]" :alt="x.platform">
        <span class="nm">{{ x.name }}</span>
        <span class="st"><i class="shop-alert-blink" aria-hidden="true" />登录失效</span>
      </button>
    </div>
  </div>
</template>
