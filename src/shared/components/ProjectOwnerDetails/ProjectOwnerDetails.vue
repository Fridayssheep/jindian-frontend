<script setup lang="ts">
import type { ProjectOwnerView } from '../../types/OwnerDirectoryTypes'
import { InfoFilled } from '@element-plus/icons-vue'
import { statusLabel, statusTagMeta } from '../../labels/statusCatalog'
import ResourceState from '../ResourceState/ResourceState.vue'
import './ProjectOwnerDetails.scss'
defineProps<{ model: ProjectOwnerView | null; loading: boolean; error: string }>()
defineEmits<{ retry: [] }>()
</script>
<template>
  <section class="project-owner-details" data-testid="project-owner-details">
    <header class="project-owner-details__heading">
      <h2>项目业主资料</h2>
      <el-tag v-if="model && !loading && !error" :type="statusTagMeta('foundation.projectOwnerResolution', model.resolutionStatus).tone" size="small" effect="plain">{{ statusLabel('foundation.projectOwnerResolution', model.resolutionStatus) }}</el-tag>
    </header>
    <ResourceState :loading="loading" :error="error" @retry="$emit('retry')">
      <template v-if="model">
        <div class="project-owner-details__columns">
          <article data-testid="owner-current">
            <header class="project-owner-details__card-heading"><h3>当前公共资料</h3><span>公共目录最新信息</span></header>
            <template v-if="model.currentUnit">
              <div class="project-owner-details__name"><strong>{{ model.currentUnit.name }}</strong><el-tag :type="statusTagMeta('finance.accountDirectory', model.currentUnit.status).tone" size="small" effect="plain">{{ statusLabel('finance.accountDirectory', model.currentUnit.status) }}</el-tag></div>
              <dl class="project-owner-details__fields"><div v-for="contact in model.currentContacts" :key="contact.id"><dt>联系人</dt><dd><span>{{ contact.name }}</span><span class="project-owner-details__contact">{{ contact.phone || contact.email || '未登记联系方式' }}</span></dd></div></dl>
              <p v-if="!model.currentContacts.length" class="project-owner-details__empty">暂无有效联系人</p>
            </template>
            <p v-else class="project-owner-details__empty">尚未关联公共目录，可先查看来源业务快照。</p>
          </article>
          <article class="project-owner-details__source" data-testid="owner-source">
            <header class="project-owner-details__card-heading"><h3>来源业务快照</h3></header>
            <div class="project-owner-details__name"><strong>{{ model.source.nameSnapshot || '来源未记录单位' }}</strong></div>
            <dl class="project-owner-details__fields"><div><dt>联系人</dt><dd><span>{{ model.source.contactNameSnapshot || '未记录联系人' }}</span><span class="project-owner-details__contact">{{ model.source.contactDetailSnapshot || '未记录联系方式' }}</span></dd></div></dl>
          </article>
        </div>
        <p class="project-owner-details__note"><el-icon><InfoFilled /></el-icon><span>公共目录展示最新资料；来源快照保留当时信息，不随目录修改。</span></p>
      </template>
      <el-empty v-else-if="!loading && !error" description="尚无业主资料" :image-size="64" />
    </ResourceState>
  </section>
</template>
