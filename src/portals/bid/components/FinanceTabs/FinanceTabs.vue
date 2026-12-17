<script setup lang="ts">
withDefaults(defineProps<{ title?: string; active: string; tabs?: { key: string; label: string }[] }>(), { tabs: () => [{ key: 'form', label: '\u586b\u5199\u8868\u5355' }, { key: 'data', label: '\u6570\u636e\u7ba1\u7406' }] })
const emit=defineEmits<{ change:[value:any] }>()
</script>
<template><div class="finance-head"><nav class="finance-tabs"><button v-for="tab in tabs" :key="tab.key" :class="{active:active===tab.key}" @click="emit('change',tab.key)">{{tab.label}}</button></nav></div></template>
