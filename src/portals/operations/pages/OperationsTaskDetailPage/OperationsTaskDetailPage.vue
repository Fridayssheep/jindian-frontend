<script setup lang="ts">
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import ProjectOwnerDetails from '../../../../shared/components/ProjectOwnerDetails/ProjectOwnerDetails.vue'
import { getProjectOwner } from '../../services/foundation/owners'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useQuery } from 'vue-query'
import { useLoginStore } from '../../../../shared/stores/login'
import { financeWorkflowDisplayStatus, statusLabel } from '../../../../shared/labels/statusCatalog'
import PageHeading from '../../../../shared/components/PageHeading/PageHeading.vue'
import ResourceState from '../../../../shared/components/ResourceState/ResourceState.vue'
import TaskNodeSummaryTable from '../../../../shared/components/tasks/TaskNodeSummaryTable/TaskNodeSummaryTable.vue'
import { getOperationsFinanceContext, getOperationsParticipants, isOperationsBondPayment, supervisionBondTaskType, type OperationsTask, type OperationsPayment, type OperationsFinanceContext, type OperationsParticipants } from '../../services/operationsApi'
import { operationsKeys, operationsQueryOptions, useOperationsTask } from '../../services/operationsQueries'
import OperationsPaymentDetails from './OperationsPaymentDetails/OperationsPaymentDetails.vue'

const route = useRoute(), login = useLoginStore()
const id = computed(() => String(route.params.id || ''))
const query = useOperationsTask(id)
const task = computed<OperationsTask | undefined>(() => query.error.value ? undefined : query.data.value)
const participants = useQuery<OperationsParticipants, Error>({ queryKey: computed(() => operationsKeys.participants(login.authorizationKey, id.value)),
  queryFn: () => getOperationsParticipants(task.value!.project.id, id.value), enabled: computed(() => Boolean(task.value)), ...operationsQueryOptions })
const financeTaskId = ref(''), paymentId = ref('')
const taskNodeSummaryRows = computed(() => (task.value?.nodes || []).map(node => ({
  id: node.id,
  code: node.code,
  name: node.name,
  statusLabel: statusLabel('bid.tenderTask', node.status),
})))
const financeNodes = computed(() => task.value?.nodes.filter(node => node.type === supervisionBondTaskType) || [])
const canReadFinance = computed(() => task.value?.allowedActions?.includes('READ_PAYMENT_REQUESTS') === true)
watch([id, financeNodes], () => { financeTaskId.value = financeNodes.value[0]?.id || ''; paymentId.value = '' }, { immediate: true })
const finance = useQuery<OperationsFinanceContext, Error>({ queryKey: computed(() => operationsKeys.finance(login.authorizationKey, financeTaskId.value)),
  queryFn: () => getOperationsFinanceContext(financeTaskId.value),
  enabled: computed(() => Boolean(task.value && canReadFinance.value && financeTaskId.value)), ...operationsQueryOptions })
const financeData = computed<OperationsFinanceContext | undefined>(() => finance.error.value ? undefined : finance.data.value)
const payments = computed<OperationsPayment[]>(() => (financeData.value?.records || []).filter(row => isOperationsBondPayment(row, task.value?.project.id || '', financeTaskId.value)))
const message = (error: unknown) => error instanceof Error ? error.message : ''
function partyName(sourceId: string) { return task.value?.project.parties.find(party => party.sourceId === sourceId)?.name || '往来方名称未提供' }
function money(amount: number | null) { return amount == null ? '尚未确认' : amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
const projectOwner = useQuery({
  queryKey: computed(() => ['operation', 'project-owner', login.authorizationKey, task.value?.project.id || '']),
  queryFn: () => getProjectOwner(task.value?.project.id || ''), enabled: computed(() => Boolean(task.value)), retry: false,
})
</script>
<template>
  <section class="operations-real-detail">
    <PageHeading :title="task?.name || '监理任务详情'"><el-button :loading="query.isFetching.value" @click="query.refetch.value()">刷新详情</el-button></PageHeading>
    <ResourceState :loading="query.isLoading.value" :error="message(query.error.value)" @retry="query.refetch.value()">
      <template v-if="task">
        <el-descriptions :column="2" class="operations-overview">
          <el-descriptions-item label="任务编号">{{ task.task.code }}</el-descriptions-item>
          <el-descriptions-item label="项目">{{ task.project.name }}</el-descriptions-item>
          <el-descriptions-item label="业务状态">{{ statusLabel('operations.task', task.task.status) }}</el-descriptions-item>
          <el-descriptions-item label="财务结案">{{ statusLabel('operations.financeClose', task.task.financeCloseStatus) }}</el-descriptions-item>
          <el-descriptions-item label="监理协议">{{ statusLabel('operations.agreement', task.agreementStatus) }}</el-descriptions-item>
        </el-descriptions>
        <ProjectOwnerDetails :model="projectOwner.error.value ? null : projectOwner.data.value || null" :loading="projectOwner.isFetching.value" :error="projectOwner.error.value instanceof Error ? projectOwner.error.value.message : ''" @retry="projectOwner.refetch.value()" />
        <router-link :to="{ path: '/account-sets', query: { section: 'OWNER', taskId: id } }" custom v-slot="{ href, navigate }"><ActionButton tag="a" :href="href" target="_blank" rel="noopener noreferrer" @click="navigate">管理本任务公共业主资料（新标签页）</ActionButton></router-link>
        <h2>项目参与方</h2>
        <ResourceState :loading="participants.isLoading.value" :error="message(participants.error.value)" @retry="participants.refetch.value()">
          <el-table :data="participants.data.value?.items || []" empty-text="暂无项目参与方信息">
            <el-table-column prop="roleName" label="项目角色" min-width="140" />
            <el-table-column label="关联主体" min-width="200"><template #default="{ row }">{{ row.name || '待补齐' }}</template></el-table-column>
            <el-table-column label="关联状态" min-width="120"><template #default="{ row }">{{ statusLabel('foundation.projectParticipantResolution', row.resolutionStatus) }}</template></el-table-column>
          </el-table>
        </ResourceState>
        <p class="operations-hint">项目参与方当前仅支持查看，需维护时请联系管理员。</p>
        <h2>二级任务</h2>
        <TaskNodeSummaryTable :rows="taskNodeSummaryRows" layout="detail" empty-text="尚无二级任务" />
        <h2>履约保证金品牌代付</h2>
        <el-alert title="原投标主管发起并审核请款，当前监理任务负责人核实后确认委托完成；此操作不登记运营本方银行支出，也不结束一级任务。" type="info" :closable="false" />
        <p v-if="!canReadFinance" role="status">代付财务记录仅向当前监理任务负责人开放。</p>
        <p v-else-if="!financeNodes.length" role="status">当前模板没有已接入的履约保证金付款任务。</p>
        <template v-else>
          <el-select v-model="financeTaskId" aria-label="选择履约保证金任务" @change="paymentId = ''"><el-option v-for="node in financeNodes" :key="node.id" :label="`${node.code} · ${node.name}`" :value="node.id" /></el-select>
          <ResourceState :loading="finance.isLoading.value" :error="message(finance.error.value)" @retry="finance.refetch.value()">
            <el-table :data="payments" empty-text="该任务暂无可查看的品牌代付申请，请由原投标主管核对请款进度。">
              <el-table-column prop="counterpartyName" label="代付品牌" min-width="160" />
              <el-table-column label="申请金额（元）" min-width="140"><template #default="{ row }">{{ money(row.requestedAmount) }}</template></el-table-column>
              <el-table-column label="状态" min-width="180"><template #default="{ row }">{{ statusLabel('finance.payment', financeWorkflowDisplayStatus(row.status, row.executionRole)) }}</template></el-table-column>
              <el-table-column label="操作" width="140"><template #default="{ row }"><TableRowActions><ActionButton @click="paymentId = row.id">查看代付申请</ActionButton></TableRowActions></template></el-table-column>
            </el-table>
            <h3>本任务已形成的往来</h3>
            <el-table :data="finance.data.value?.ledger?.obligations || []" empty-text="暂无已形成的往来记录；项目结清状态需另行核验。">
              <el-table-column label="往来方" min-width="180"><template #default="{ row }">{{ partyName(row.counterpartyId) }}</template></el-table-column>
              <el-table-column label="方向" min-width="100"><template #default="{ row }">{{ statusLabel('finance.obligationDirection', row.direction) }}</template></el-table-column>
              <el-table-column label="原额（元）" min-width="130"><template #default="{ row }">{{ money(row.amount) }}</template></el-table-column>
              <el-table-column label="未结（元）" min-width="130"><template #default="{ row }">{{ money(row.remainingAmount) }}</template></el-table-column>
            </el-table>
          </ResourceState>
        </template>
        <el-alert title="合同与比例、开票与到款、成本、阶段结算、保证金回收及项目结束尚未接入。本页不提供模拟办理。" type="warning" :closable="false" />
      </template>
    </ResourceState>
    <OperationsPaymentDetails v-if="task && paymentId" :key="paymentId" :payment-id="paymentId" :project-id="task.project.id" :task-id="financeTaskId" @close="paymentId = ''" />
  </section>
</template>
<style scoped lang="scss" src="./OperationsTaskDetailPage.scss"></style>
