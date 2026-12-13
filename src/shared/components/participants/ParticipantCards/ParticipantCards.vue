<script setup lang="ts" generic="Item extends ParticipantDisplayItem">
import type { ParticipantDisplayItem } from '../../../types/participants/ParticipantDisplayTypes'
withDefaults(defineProps<{ items: Item[]; emptyText?: string }>(), { emptyText: '暂无参与方信息。' })
</script>
<template>
  <div class="participant-cards" data-testid="shared-participant-cards">
    <p v-if="!items.length">{{ emptyText }}</p>
    <article v-for="item in items" :key="item.id" :data-testid="`project-participant-${item.id}`">
      <header><strong>{{ item.roleLabel }}</strong><el-tag v-if="item.statusLabel" :type="item.statusTone" size="small">{{ item.statusLabel }}</el-tag></header>
      <p>{{ item.name }}</p>
      <small v-if="item.description">{{ item.description }}</small>
      <div v-if="$slots.edit" class="participant-cards__edit"><slot name="edit" :item="item" /></div>
      <div v-if="$slots.actions" class="participant-cards__actions"><slot name="actions" :item="item" /></div>
    </article>
  </div>
</template>
<style scoped lang="scss" src="./ParticipantCards.scss"></style>
