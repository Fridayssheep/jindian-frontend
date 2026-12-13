<script setup lang="ts">
import TableRowActions from '../../TableRowActions/TableRowActions.vue'
import ActionButton from '../../ActionButton/ActionButton.vue'
import { toRefs, shallowReactive } from 'vue'
import DetailDrawer from '../../DetailDrawer/DetailDrawer.vue'
import { statusLabel, statusTagMeta } from '../../../labels/statusCatalog'
import type { ObligationDetailModel } from '../../../composable/finance/useObligationDetail'
import type { ObligationDetailSummary } from '../../../types/finance/SystemLedger'
const props = defineProps<{ modelValue: boolean; model: ObligationDetailModel; summary?: ObligationDetailSummary | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const { taskActionLabel, navigationError, detail, tasks, query, requestError, amount, stateLabel, counterpartyName, subjectName, departmentName, actorName, actionLabel, dispositionLabel, openTask, openSuccessor, openRequest, hasInternalSession } = toRefs(shallowReactive(props.model))
</script>
<template>
  <DetailDrawer
    :model-value="modelValue"
    title="往来责任详情"
    size="min(820px, 100%)"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-alert
      v-if="!hasInternalSession"
      class="obligation-detail__notice"
      type="error"
      title="当前登录状态不可用，请重新登录后查看往来详情。"
      :closable="false"
    />
    <el-alert
      v-else-if="query.error.value"
      class="obligation-detail__notice"
      type="error"
      :title="requestError"
      :closable="false"
    />
    <el-empty
      v-else-if="!detail"
      :description="query.isFetching.value ? '正在读取往来详情…' : '当前授权范围内未找到这条往来责任。'"
    />
    <div v-else class="obligation-detail" data-testid="obligation-detail-drawer">
      <el-alert v-if="navigationError" :title="navigationError" type="error" :closable="false" />
      <section class="obligation-detail__summary">
        <div class="obligation-detail__identity">
          <div>
            <span class="obligation-detail__eyebrow">往来责任编号</span>
            <strong>{{ detail.obligationNo || '往来编号未返回' }}</strong>
          </div>
          <el-tag :type="statusTagMeta('bid.financeObligation', detail.obligation.state).tone">
            {{ stateLabel(detail.obligation.state) }}
          </el-tag>
        </div>
        <div class="obligation-detail__facts">
          <div><span>收付方向</span><strong>{{ detail.obligation.direction === 'INCOME' ? '应收' : '应付' }}</strong></div>
          <div><span>责任金额</span><strong>{{ amount(detail.obligation.amount) }}</strong></div>
          <div><span>当前余额</span><strong>{{ amount(detail.obligation.remainingAmount) }}</strong></div>
          <div><span>核算主体</span><strong>{{ subjectName() }}</strong></div>
          <div><span>责任对方</span><strong>{{ counterpartyName() }}</strong></div>
          <div><span>所属部门</span><strong>{{ departmentName() }}</strong></div>
        </div>
      </section>

      <section class="obligation-detail__section">
        <div class="obligation-detail__section-heading">
          <h2>关联任务</h2>
          <span>{{ tasks.length }} 项</span>
        </div>
        <div v-if="tasks.length" class="obligation-detail__task-list">
          <article v-for="task in tasks" :key="task.taskId" class="obligation-detail__task">
            <div>
              <strong>{{ [task.projectName, task.taskName].filter(Boolean).join(' / ') || '关联二级任务' }}</strong>
              <span>{{ task.taskId }}</span>
            </div>
            <ActionButton @click="openTask(task.taskId)">{{ taskActionLabel }}</ActionButton>
          </article>
        </div>
        <el-empty v-else description="当前往来未返回任务归属。" :image-size="72" />
      </section>

      <section class="obligation-detail__section">
        <div class="obligation-detail__section-heading">
          <h2>关联请款申请</h2>
          <span>{{ detail.requests.length }} 条</span>
        </div>
        <el-table :data="detail.requests" size="small" empty-text="没有可明确关联到此责任的请款申请">
          <el-table-column prop="id" label="请款编号" min-width="190" />
          <el-table-column label="关联金额" min-width="120" align="right"><template #default="{ row }">{{ amount(row.linkedAmount) }}</template></el-table-column>
          <el-table-column label="申请金额" min-width="120" align="right"><template #default="{ row }">{{ amount(row.requestedAmount) }}</template></el-table-column>
          <el-table-column label="申请状态" min-width="110"><template #default="{ row }">{{ statusLabel('finance.payment', row.status) }}</template></el-table-column>
          <el-table-column label="提交时间" min-width="165"><template #default="{ row }">{{ row.occurredAt ? new Date(row.occurredAt).toLocaleString('zh-CN', { hour12: false }) : '未提交' }}</template></el-table-column>
          <el-table-column label="操作" width="100" fixed="right"><template #default="{ row }"><TableRowActions><ActionButton @click="openRequest(row.id)">查看申请</ActionButton></TableRowActions></template></el-table-column>
        </el-table>
      </section>

      <section v-if="detail.obligation.successorId" class="obligation-detail__section">
        <div class="obligation-detail__section-heading"><h2>后续净额往来</h2></div>
        <p class="obligation-detail__section-note">此责任已并入后续净额责任，来源关系保留在往来之间。</p>
        <ActionButton @click="openSuccessor(detail.obligation.successorId)">{{ detail.successorObligationNo || '查看后续净额往来' }}</ActionButton>
      </section>

      <section v-if="detail.dispositions.length" class="obligation-detail__section">
        <div class="obligation-detail__section-heading">
          <h2>所属任务的往来处置</h2>
          <span>{{ detail.dispositions.length }} 条</span>
        </div>
        <div class="obligation-detail__dispositions">
          <article v-for="item in detail.dispositions" :key="item.id" class="obligation-detail__disposition">
            <div class="obligation-detail__disposition-heading">
              <strong>{{ dispositionLabel(item.code) }}</strong>
              <el-tag size="small" :type="statusTagMeta('bid.tenderFunds', item.state).tone">{{ statusLabel('bid.tenderFunds', item.state) }}</el-tag>
            </div>
            <p>{{ item.reason }}</p>
            <small>所属任务：{{ item.taskId }}<span v-if="item.targetId"> · 后续责任：{{ item.targetId }}</span></small>
          </article>
        </div>
      </section>

      <section class="obligation-detail__section">
        <div class="obligation-detail__section-heading">
          <h2>操作历史</h2>
          <span>{{ detail.history.length }} 条</span>
        </div>
        <el-timeline v-if="detail.history.length">
          <el-timeline-item v-for="item in detail.history" :key="item.id" :timestamp="new Date(item.occurredAt).toLocaleString('zh-CN', { hour12: false })">
            <strong>{{ actionLabel(item.action) }}</strong>
            <p v-if="item.reason">{{ item.reason }}</p>
            <small>办理人：{{ actorName(item.actorId) }}</small>
          </el-timeline-item>
        </el-timeline>
        <el-empty v-else description="暂无往来操作记录。" :image-size="72" />
      </section>
    </div>
  </DetailDrawer>
</template>

<style scoped lang="scss" src="./ObligationDetailView.scss"></style>
