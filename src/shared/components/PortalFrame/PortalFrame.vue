<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import { usePortalShellStore } from '../../stores/portalShell'
import PortalBackButton from '../PortalBackButton/PortalBackButton.vue'
import PortalSidebar from '../PortalSidebar/PortalSidebar.vue'

const props = withDefaults(defineProps<{
  title: string
  menus: Array<{ path: string; label: string; group?: string; icon?: string; groupIcon?: string }>
  homePath?: string
}>(), { homePath: '/dashboard' })
const route = useRoute()
const { collapsed } = storeToRefs(usePortalShellStore())
const activeTitle = computed(() => String(route.meta.title || props.menus.find(item =>
  route.path === item.path || route.path.startsWith(`${item.path}/`))?.label || '工作台'))
</script>

<template>
  <div class="portal-shell" :class="{ 'is-collapsed': collapsed }">
    <PortalSidebar :title="title" :menus="menus" :collapsed="collapsed" @update:collapsed="collapsed = $event" />
    <div class="portal-main">
      <header class="portal-topbar">
        <div class="portal-location">
          <PortalBackButton />
          <nav aria-label="当前位置"><router-link :to="homePath">{{ title }}</router-link><span aria-hidden="true">/</span><span :title="activeTitle" aria-current="page">{{ activeTitle }}</span></nav>
        </div>
        <div v-if="$slots.context" class="portal-context" aria-label="当前业务上下文"><slot name="context" /></div>
        <div class="portal-session"><slot name="session" /></div>
      </header>
      <slot name="notice" />
      <main class="portal-workspace"><div class="portal-workspace-content"><slot><router-view /></slot></div></main>
      <footer class="portal-footer"><slot name="footer">今典 · 业务协同</slot></footer>
    </div>
  </div>
</template>

<style lang="scss" src="../PortalShell/PortalShell.scss"></style>
