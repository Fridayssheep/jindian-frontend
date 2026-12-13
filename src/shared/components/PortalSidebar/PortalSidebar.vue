<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import * as icons from '@element-plus/icons-vue'
type MenuItem = { path: string; label: string; group?: string; icon?: string; groupIcon?: string }
const props = withDefaults(defineProps<{ title: string; menus: MenuItem[]; collapsed?: boolean }>(), { collapsed: false })
const emit = defineEmits<{ 'update:collapsed': [value: boolean] }>()
const route = useRoute()
const openGroup = ref('')
const groupIcons: Record<string, string> = { '财务协同': 'Wallet', '保证金协作': 'CreditCard' }
const groups = computed(() => {
  const result: Array<{ name: string; key: string; items: MenuItem[] }> = []
  const grouped = new Map<string, { name: string; key: string; items: MenuItem[] }>()
  for (const item of props.menus) {
    if (!item.group) { result.push({ name: '', key: item.path, items: [item] }); continue }
    const existing = grouped.get(item.group)
    if (existing) existing.items.push(item)
    else { const group = { name: item.group, key: item.path, items: [item] }; grouped.set(item.group, group); result.push(group) }
  }
  return result
})
const activeMenu = computed(() => {
  const configured = route.meta.activeMenu
  if (typeof configured === 'string' && props.menus.some(item => item.path === configured)) return configured
  return props.menus.filter(item => route.path === item.path || route.path.startsWith(`${item.path}/`))
    .sort((left, right) => right.path.length - left.path.length)[0]?.path || ''
})
watch(activeMenu, () => {
  openGroup.value = props.menus.find(item => item.path === activeMenu.value)?.group || ''
}, { immediate: true })
function active(path: string) { return activeMenu.value === path }
function icon(name?: string) { return icons[(name || 'Document') as keyof typeof icons] || icons.Document }
</script>

<template>
  <aside class="portal-sidebar" :class="{ 'is-collapsed': props.collapsed }">
    <div class="portal-brand"><div class="portal-brand-copy"><strong>{{ props.title }}</strong><small>企业业务协同平台</small></div><button class="portal-collapse" type="button" :aria-label="props.collapsed ? '展开侧栏' : '收起侧栏'" :title="props.collapsed ? '展开侧栏' : '收起侧栏'" @click="emit('update:collapsed', !props.collapsed)"><el-icon><component :is="icon('ArrowLeft')" /></el-icon></button></div>
    <el-scrollbar class="portal-navigation-scroll"><nav class="portal-nav side-nav" aria-label="主导航">
      <section v-for="group in groups" :key="group.key" class="portal-nav-section">
        <button v-if="group.name" class="portal-nav-group" :class="{ 'is-open': openGroup === group.name }" :aria-expanded="openGroup === group.name" :aria-label="group.name" :title="group.name" @click="openGroup = openGroup === group.name ? '' : group.name">
          <el-icon class="portal-nav-icon"><component :is="icon(group.items.find(item => item.groupIcon)?.groupIcon || groupIcons[group.name])" /></el-icon><span class="portal-nav-label">{{ group.name }}</span><el-icon class="portal-nav-arrow"><component :is="icon('ArrowRight')" /></el-icon>
        </button>
        <div class="portal-nav-children" :class="{ 'is-open': !group.name || openGroup === group.name }" :inert="!!group.name && openGroup !== group.name"><div class="portal-nav-children-inner">
          <router-link v-for="item in group.items" :key="item.path" :to="item.path" class="portal-nav-link" :class="{ 'is-child': !!group.name, 'is-active': active(item.path) }" :aria-label="item.label" :aria-current="active(item.path) ? 'page' : undefined" :title="item.label">
            <el-icon class="portal-nav-icon"><component :is="icon(item.icon)" /></el-icon><span class="portal-nav-label">{{ item.label }}</span>
          </router-link>
        </div></div>
      </section>
    </nav></el-scrollbar>
    <div v-if="!props.collapsed" class="portal-sidebar-bottom">内部工作空间 <span class="portal-online-dot" /></div>
  </aside>
</template>

<style scoped lang="scss" src="./PortalSidebar.scss"></style>
