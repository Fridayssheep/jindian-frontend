<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{ items?: readonly string[]; actionLabel?: string }>(), { items: () => [], actionLabel: '提交' })
const title = computed(() => props.items.length ? `还差 ${props.items.length} 项才能${props.actionLabel}` : `提交条件尚未满足，请按页面必填项补齐后再${props.actionLabel}`)
</script>
<template>
  <div class="finance-form-readiness" data-testid="finance-form-readiness" role="status">
    <p class="finance-form-readiness__title">{{ title }}</p>
    <ul v-if="items.length" class="finance-form-readiness__list">
      <li v-for="item in items" :key="item">{{ item }}</li>
    </ul>
  </div>
</template>
<style scoped lang="scss" src="./FinanceFormReadiness.scss"></style>
