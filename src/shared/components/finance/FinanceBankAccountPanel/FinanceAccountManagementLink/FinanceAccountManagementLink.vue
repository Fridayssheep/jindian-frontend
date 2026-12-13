<script setup lang="ts">
import ActionButton from '../../../ActionButton/ActionButton.vue'
import { RouterLink } from 'vue-router'

withDefaults(defineProps<{ to?: string; label?: string; newTab?: boolean }>(), {
  to: '/account-sets',
  label: '前往账套管理',
})
</script>

<template>
  <div class="finance-account-management-link full-row">
    <RouterLink :to="to" custom v-slot="{ href, navigate }">
      <ActionButton tag="a" :href="href" :target="newTab ? '_blank' : undefined"
        :rel="newTab ? 'noopener noreferrer' : undefined" @click="navigate">{{ label }}</ActionButton>
    </RouterLink>
  </div>
</template>

<style scoped lang="scss" src="./FinanceAccountManagementLink.scss"></style>
