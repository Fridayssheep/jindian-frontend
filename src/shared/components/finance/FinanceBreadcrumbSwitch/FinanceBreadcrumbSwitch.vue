<script setup lang="ts">
export interface FinanceBreadcrumbItem { key: string; label: string }
defineProps<{ items: FinanceBreadcrumbItem[]; active: string }>()
const emit = defineEmits<{ select: [key: string] }>()
</script>

<template>
  <nav class="finance-breadcrumb-switch" aria-label="财务功能切换">
    <ol>
      <li v-for="(item, index) in items" :key="item.key">
        <span v-if="index" class="finance-breadcrumb-switch__separator" aria-hidden="true">/</span>
        <button
          type="button"
          class="finance-breadcrumb-switch__item"
          :class="{ 'is-active': active === item.key }"
          :aria-current="active === item.key ? 'page' : undefined"
          @click="emit('select', item.key)"
        >{{ item.label }}</button>
      </li>
    </ol>
    <div class="finance-breadcrumb-switch__actions"><slot /></div>
  </nav>
</template>

<style scoped lang="scss" src="./FinanceBreadcrumbSwitch.scss"></style>
