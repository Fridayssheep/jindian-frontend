<script setup lang="ts">defineProps<{ title: string; caption?: string; number?: string }>()</script>
<template><div class="section-heading"><div><span v-if="number" class="section-number">{{ number }}</span><h2>{{ title }}</h2></div><slot /></div></template>
