<script setup lang="ts">
import { financePartyName } from '../../../mappings/financePartyPresentation'
import ActionButton from '../../../components/ActionButton/ActionButton.vue'
import { shallowReactive, toRefs } from 'vue'
import { InfoFilled, Refresh } from '@element-plus/icons-vue'
import { ListSearchPanel } from '../../../search'
import { counterpartySelectionValue, useLedgerSearchPanels } from './ledgerSearch'
import FinanceLedgerView from '../FinanceLedgerView/FinanceLedgerView.vue'
import TableRowActions from '../../../components/TableRowActions/TableRowActions.vue'
import FinanceLedgerDetailDrawer from './FinanceLedgerDetailDrawer/FinanceLedgerDetailDrawer.vue'
import { statusLabel as lookupStatusLabel, statusTagMeta } from '../../../labels/statusCatalog'
import type { SystemLedgerWorkspaceModel } from '../../../composable/finance/useSystemLedgerWorkspace'
import type { ObligationCounterpartyOption } from '../../../types/finance/SystemLedger'
const props = defineProps<{ model: SystemLedgerWorkspaceModel }>()
const { accountDropdownOpen, accountOptions, visibleAccountOptions, accountOptionsEmptyText } = props.model
const { actualCashAccount } = props.model
const { obligationNumberError, obligationDateError, obligationRetryable, eventTraceEnabled, eventTrace, eventTraceFor, openSource, canOpenSource, route, router, active, flowColumns, obligationColumns, flowSummaryCards, obligationSummaryCards, ledgerWorkspace, formError, identityKey, enabled, obligationCounterpartySelected, obligationsEnabled, obligationFilterRequestIdentity, obligationListRequestIdentity, obligationViewRequestIdentity, obligationView, obligationPageQuery, visibleObligationCounterparties, flowFilterRequestIdentity, flowListRequestIdentity, flowViewRequestIdentity, ledgerView, ledgerPage, dictionaries, ledgerStatusOptionsByKind, currentLedgerViewOptions, hasCombinedStatusOptions, ledgerOptions, visibleLedgerOptions, flowCategoryOptions, flowSubcategoryOptions, flowCategorySelection, flowCategoryTitle, flowSubcategoryTitle, obligationCategoryOptions, obligationSubcategoryOptions, obligationCategorySelection, obligationCategoryTitle, obligationSubcategoryTitle, visibleData, visibleSummary, visibleObligations, visibleObligationSummary, visibleCounterpartySummary, obligationError, rows, obligationTotal, total, error, flowState, obligationState, selected, drawer, selectedObligationId, selectedObligationContext, routeObligationId, visibleObligationDetailId, selectedLinkedEvents, selectedEventIds, selectedEventRequestIdentity, selectedEvent, visibleSelectedEvents, eventDetailsById, eventDetailErrorsById, hasEventDetailErrors, search, clearFlowFilters, refreshLedger, detail, eventDetailError, eventDetailFor, eventBankStatusLabel, linkedEventBankStatusCode, linkedEventBankStatusLabel, linkedEventBankStatusTone, retryEventDetails, setCategorySelection, openObligation, closeObligationDetail, systemLedgerRow, obligationLedgerRow, dateText, money, summaryText, statusLabel, flowTypeLabel, flowAmount, flowAccount, flowStatusLabel, flowStatusCode, flowCategoryLabel, flowApplicationNumber, linkedEventText, account, bankStatusLabel, obligationMoney, obligationCurrencyAmount, obligationStateLabel, obligationSummaryText, signedMoney, obligationSettlementValue, obligationSettlementText, counterpartySettlementValue, counterpartySettlementText, counterpartySettlementTone, obligationCategoryLabel, obligationTaskLabels, obligationTaskSummary, obligationTaskTooltip, obligationQueryParams, counterpartyKindLabel, applyObligationFilters, obligationSearch, clearObligationFilters, filters, obligationFilters, applied, page, pageSize, appliedObligationFilters, obligationPage, obligationPageSize, taskLabel } = toRefs(shallowReactive(props.model))
const ledgerEventLabel = (code: string) => lookupStatusLabel('finance.eventType', code, '其他财务事件')
const ledgerDirectionLabel = (code: string) => lookupStatusLabel('finance.direction', code, '其他财务事实')

const { obligationFields, obligationDraft, obligationApplied, editObligation, clearObligation,
  flowFields, flowDraft, flowApplied, editFlow, clearFlow } = useLedgerSearchPanels(props.model)

function filterByCounterparty(party: ObligationCounterpartyOption) {
  const counterpartySelection = counterpartySelectionValue(party.counterpartyKind, party.counterpartyId)
  props.model.obligationFilters.counterpartySelection = counterpartySelection
  props.model.applyObligationFilters({ ...props.model.appliedObligationFilters.value, counterpartySelection })
}
</script>
<template>
  <div class="finance-page system-ledger-page" data-testid="system-ledger-page">
    <div v-if="active === 'entries'" class="ledger-content">
      <FinanceLedgerView title="主体账户往来" :rows="visibleObligations?.items || []" :columns="obligationColumns" :summary-cards="obligationSummaryCards" :state="obligationState" :error="obligationError" :retryable="obligationRetryable" :loading="obligationView.isFetching.value || obligationPageQuery.isFetching.value" :total="obligationTotal" :page="obligationPage" :page-size="obligationPageSize" row-key="obligation.id" empty-text="当前授权范围内暂无主体往来责任。" @retry="refreshLedger" @page="obligationPage = $event" @update:page-size="obligationPageSize = $event" @open="openObligation(obligationLedgerRow($event))">
        <template #heading-actions>
          <TableRowActions :actions="[{ key: 'refresh', label: '刷新', tone: 'info', icon: Refresh, disabled: !obligationsEnabled, loading: obligationView.isFetching.value || obligationPageQuery.isFetching.value || dictionaries.query.isFetching.value || dictionaries.paymentCategories.isFetching.value }]" @select="refreshLedger" />
        </template>
        <template #filters>
          <ListSearchPanel class="ledger-obligation-search" namespace="ledger-obligations" label="主体账户往来筛选"
            :fields="obligationFields" :draft="obligationDraft" :applied="obligationApplied"
            :errors="{ obligationNo: obligationNumberError, createdDates: obligationDateError }"
            :loading="obligationView.isFetching.value || obligationPageQuery.isFetching.value"
            @edit="editObligation" @query="obligationSearch" @reset="clearObligationFilters" @clear="clearObligation" />
        </template>
        <template #before-table>
          <section v-if="!obligationCounterpartySelected" class="ledger-records ledger-counterparty-summary">
            <div class="ledger-table-heading"><h2>按往来主体汇总</h2></div>
            <el-table :data="visibleCounterpartySummary" stripe empty-text="当前筛选结果暂无往来主体汇总。" @row-click="filterByCounterparty">
              <el-table-column label="往来主体" min-width="230"><template #default="{row}">{{ row.counterpartyName || '主体档案不可用' }}<small>{{ counterpartyKindLabel(row.counterpartyKind,row.counterpartyType) }}</small></template></el-table-column>
              <el-table-column label="未结清应收总额" min-width="150" align="right"><template #default="{row}">{{ obligationCurrencyAmount(row.openReceivable) }}</template></el-table-column>
              <el-table-column label="未结清应付总额" min-width="150" align="right"><template #default="{row}">{{ obligationCurrencyAmount(row.openPayable) }}</template></el-table-column>
              <el-table-column label="待结算额" min-width="150" align="right"><template #default="{row}"><span :class="counterpartySettlementTone(row)">{{ counterpartySettlementText(row) }}</span></template></el-table-column>
            </el-table>
          </section>
        </template>
        <template #cell-obligationNo="{ row }">{{ obligationLedgerRow(row).obligationNo || '往来编号未返回' }}</template>
        <template #cell-createdAt="{ row }">{{ dateText(obligationLedgerRow(row).obligation.createdAt, 'Asia/Shanghai') }}</template>
        <template #cell-subjectName="{ row }">{{ financePartyName(obligationLedgerRow(row).subjectDisplay) }}</template>
        <template #cell-counterpartyName="{ row }">{{ financePartyName(obligationLedgerRow(row).counterpartyDisplay) }}<small>{{ counterpartyKindLabel(obligationLedgerRow(row).obligation.counterpartyKind, obligationLedgerRow(row).counterpartyType) }}</small></template>
        <template #cell-taskSummary="{ row }"><span>{{ obligationTaskSummary(obligationLedgerRow(row)) }}</span><el-tooltip v-if="obligationTaskLabels(obligationLedgerRow(row)).length > 1" :content="obligationTaskTooltip(obligationLedgerRow(row))" placement="top"><el-icon class="ledger-task-info"><InfoFilled /></el-icon></el-tooltip></template>
        <template #cell-category="{ row }">{{ obligationCategoryLabel(obligationLedgerRow(row)) }}</template>
        <template #cell-direction="{ row }"><span :class="obligationLedgerRow(row).obligation.direction === 'INCOME' ? 'receivable' : 'payable'">{{ obligationLedgerRow(row).obligation.direction === 'INCOME' ? '应收' : '应付' }}</span></template>
        <template #cell-amount="{ row }">{{ obligationMoney(obligationLedgerRow(row).obligation.amount) }}</template>
        <template #cell-remainingAmount="{ row }">{{ obligationMoney(obligationLedgerRow(row).obligation.remainingAmount) }}</template>
        <template #cell-state="{ row }">
          <el-tag :type="statusTagMeta('bid.financeObligation', obligationLedgerRow(row).obligation.state).tone">
            {{ obligationStateLabel(obligationLedgerRow(row).obligation.state) }}
          </el-tag>
        </template>
      </FinanceLedgerView>
    </div>
    <div v-else class="ledger-content">
      <FinanceLedgerView title="系统流水" :rows="rows" :columns="flowColumns" :summary-cards="flowSummaryCards" :state="flowState" :error="error" :loading="ledgerView.isFetching.value || ledgerPage.isFetching.value" :total="total" :page="page" :page-size="pageSize" row-key="rowId" empty-text="当前授权范围内暂无符合条件的财务申请或已确认资金事实。" @retry="refreshLedger" @page="page = $event" @update:page-size="pageSize = $event" @open="detail(systemLedgerRow($event))">
        <template #heading-actions>
          <TableRowActions :actions="[{ key: 'refresh', label: '刷新', tone: 'info', icon: Refresh, disabled: !enabled, loading: ledgerView.isFetching.value || ledgerPage.isFetching.value || ledgerOptions.isFetching.value || dictionaries.query.isFetching.value || dictionaries.paymentCategories.isFetching.value }]" @select="refreshLedger" />
        </template>
        <template #filters>
          <ListSearchPanel namespace="ledger-flows" label="系统流水筛选"
            :fields="flowFields" :draft="flowDraft" :applied="flowApplied" :errors="{ applicationDates: formError }"
            :loading="ledgerView.isFetching.value || ledgerPage.isFetching.value"
            @edit="editFlow" @query="search" @reset="clearFlowFilters" @clear="clearFlow">
            <template #field-accountSelection="{ id, field }">
              <el-select :id="id" v-model="filters.accountSelection" :aria-label="field.label" clearable filterable
                placeholder="选择实际收付款账户" :loading="accountOptions.isFetching.value" loading-text="正在加载账户…"
                :no-data-text="accountOptionsEmptyText" no-match-text="没有匹配的账户" @visible-change="accountDropdownOpen = $event">
                <el-option v-for="item in visibleAccountOptions?.accounts" :key="item" :label="item" :value="item" />
              </el-select>
            </template>
            <template #field-receiptAccountSelection="{ id, field }">
              <el-select :id="id" v-model="filters.receiptAccountSelection" :aria-label="field.label" clearable filterable
                placeholder="选择登记收款账户" :loading="accountOptions.isFetching.value" loading-text="正在加载账户…"
                :no-data-text="accountOptionsEmptyText" no-match-text="没有匹配的账户" @visible-change="accountDropdownOpen = $event">
                <el-option v-for="item in visibleAccountOptions?.receiptAccounts" :key="item" :label="item" :value="item" />
              </el-select>
            </template>
          </ListSearchPanel>
        </template>
        <template #cell-applicationNumber="{ row }"><el-button link type="primary" @click="detail(systemLedgerRow(row))">{{ flowApplicationNumber(systemLedgerRow(row)) }}</el-button><small v-if="systemLedgerRow(row).rowKind === 'WORKFLOW' && systemLedgerRow(row).linkedEvents?.length">{{ linkedEventText(systemLedgerRow(row)) }}</small></template>
        <template #cell-kind="{ row }">{{ flowTypeLabel(systemLedgerRow(row).ledgerKind, systemLedgerRow(row).eventDirection) }}</template>
        <template #cell-applicationAt="{ row }">{{ systemLedgerRow(row).applicationAt ? dateText(systemLedgerRow(row).applicationAt) : '未关联申请' }}</template>
        <template #cell-amount="{ row }">{{ flowAmount(systemLedgerRow(row)) }}</template>
        <template #cell-paymentAccount="{ row }">{{ systemLedgerRow(row).registeredPaymentAccount || '未记录' }}</template>
        <template #cell-receiptAccount="{ row }">{{ systemLedgerRow(row).registeredReceiptAccount || '未记录' }}</template>
        <template #cell-actualCashAccount="{ row }">{{ actualCashAccount(systemLedgerRow(row)) }}</template>
        <template #cell-taskName="{ row }">{{ systemLedgerRow(row).taskName || '未关联任务' }}</template>
        <template #cell-category="{ row }">{{ flowCategoryLabel(systemLedgerRow(row)) }}</template>
        <template #cell-status="{ row }"><el-tag :type="statusTagMeta('finance.ledger', systemLedgerRow(row).workflowStatus || (systemLedgerRow(row).eventId ? 'CONFIRMED' : systemLedgerRow(row).eventStatus)).tone">{{ flowStatusLabel(systemLedgerRow(row)) }}</el-tag></template>
      </FinanceLedgerView>
    </div>
    <FinanceLedgerDetailDrawer v-model="drawer" title="系统流水详情" size="min(820px, 100%)" destroy-on-close>
      <div v-if="selected" class="system-ledger-detail" data-testid="system-ledger-detail-drawer">
        <section class="system-ledger-detail__summary">
          <div class="system-ledger-detail__identity">
            <div>
              <span>流水编号</span>
              <strong>{{ flowApplicationNumber(selected) }}</strong>
            </div>
            <el-tag :type="statusTagMeta('finance.ledger', flowStatusCode(selected)).tone">
              {{ flowStatusLabel(selected) }}
            </el-tag>
          </div>
          <div class="system-ledger-detail__facts">
            <div><span>业务类型</span><strong>{{ flowTypeLabel(selected.ledgerKind, selected.eventDirection) }}</strong></div>
            <div><span>申请金额 / 事件金额</span><strong>{{ flowAmount(selected) }}</strong></div>
            <div><span>申请时间</span><strong>{{ selected.applicationAt ? dateText(selected.applicationAt) : '未关联申请' }}</strong></div>
            <div><span>申请人账号</span><strong>{{ selected.applicantAccountId || '未提供' }}</strong></div>
            <div><span>记账主体</span><strong>{{ selected.subjectName || '未提供' }}</strong></div>
            <div><span>款项类型</span><strong>{{ flowCategoryLabel(selected) }}</strong></div>
            <div><span>项目 / {{ taskLabel }}</span><strong>{{ [selected.projectName, selected.taskName].filter(Boolean).join(' / ') || '未关联' }}</strong></div>
            <div><span>登记付款账户</span><strong>{{ selected.registeredPaymentAccount || '未记录' }}</strong></div>
            <div><span>登记收款账户</span><strong>{{ selected.registeredReceiptAccount || '未记录' }}</strong></div>
            <div><span>实际收付款账户</span><strong>{{ actualCashAccount(selected) }}</strong></div>
            <div><span>来源单据</span><strong>{{ selected.sourceId || selected.workflowId || '未提供' }}</strong><ActionButton v-if="canOpenSource"   @click="openSource">查看来源登记</ActionButton></div>
          </div>
        </section>

        <section class="system-ledger-detail__section">
          <div class="system-ledger-detail__section-heading">
            <h2>关联财务事件</h2>
            <span>{{ selectedLinkedEvents.length }} 条</span>
            <ActionButton v-if="hasEventDetailErrors"   @click="retryEventDetails">重试</ActionButton>
          </div>
          <el-empty v-if="!selectedLinkedEvents.length" description="这条记录尚未关联财务事件。" :image-size="72" />
          <article v-for="event in selectedLinkedEvents" :key="event.eventId" class="system-ledger-detail__event">
            <div class="system-ledger-detail__event-heading">
              <strong>{{ event.eventId }}</strong>
              <el-tag size="small" :type="linkedEventBankStatusTone(event)">
                {{ linkedEventBankStatusLabel(event) }}
              </el-tag>
            </div>
            <div class="system-ledger-detail__facts system-ledger-detail__facts--event">
              <div><span>事件类型</span><strong>{{ ledgerEventLabel(event.eventType) }}</strong></div>
              <div><span>收付方向</span><strong>{{ ledgerDirectionLabel(event.eventDirection) }}</strong></div>
              <div><span>事件金额</span><strong>{{ money(event.eventAmount) }}</strong></div>
              <div><span>发生时间</span><strong>{{ dateText(event.occurredAt) }}</strong></div>
              <div><span>账户快照</span><strong>{{ flowAccount([event.accountName, event.maskedAccountNumber, event.bankName]) }}</strong></div>
            </div>

            <template v-if="eventDetailFor(event.eventId)">
              <div class="system-ledger-detail__facts system-ledger-detail__facts--event-meta">
                <div><span>确认时间</span><strong>{{ dateText(eventDetailFor(event.eventId)?.confirmedAt || null) }}</strong></div>
                <div><span>确认人账号</span><strong>{{ eventDetailFor(event.eventId)?.confirmedByAccountId || '未提供' }}</strong></div>
                <div><span>银行流水状态</span><strong>{{ eventBankStatusLabel(event.eventId) }}</strong></div>
                <div><span>事件凭证</span><strong>{{ eventDetailFor(event.eventId)?.evidenceAttachmentIds?.length || 0 }} 份</strong></div>
                <div><span>事件业务对方</span><strong>{{ eventDetailFor(event.eventId)?.counterpartyName || '未提供' }}</strong></div>
              </div>
              <div class="system-ledger-detail__bank-heading">
                <h3>实际银行流水</h3>
                <span>{{ eventDetailFor(event.eventId)?.bankTransactions?.length || 0 }} 笔</span>
              </div>
              <div v-if="eventDetailFor(event.eventId)?.bankTransactions?.length" class="system-ledger-detail__bank-list">
                <article v-for="transaction in eventDetailFor(event.eventId)?.bankTransactions" :key="transaction.bankTransactionId" class="system-ledger-detail__bank-item">
                  <div class="system-ledger-detail__event-heading">
                    <strong>第 {{ transaction.lineNo }} 笔 · {{ money(transaction.amount) }}</strong>
                    <el-tag size="small" type="info">{{ transaction.accountSource === 'OWN' ? '本方账户' : '其他账户' }}</el-tag>
                  </div>
                  <div class="system-ledger-detail__facts system-ledger-detail__facts--event">
                    <div><span>账户</span><strong>{{ [transaction.accountName, transaction.maskedAccountNumber, transaction.bankName].filter(Boolean).join(' / ') || '未提供' }}</strong></div>
                    <div><span>发生时间</span><strong>{{ dateText(transaction.occurredAt) }}</strong></div>
                    <div><span>银行流水号</span><strong>{{ transaction.bankTransactionReference || '未提供' }}</strong></div>
                    <div><span>对方户名</span><strong>{{ transaction.counterpartyName || '未提供' }}</strong></div>
                    <div><span>对方账号</span><strong>{{ transaction.counterpartyMaskedAccountNumber || '未提供' }}</strong></div>
                    <div><span>银行凭证</span><strong>{{ transaction.evidenceAttachmentIds?.length || 0 }} 份</strong></div>
                    <div v-if="transaction.otherAccountReason"><span>其他账户原因</span><strong>{{ transaction.otherAccountReason }}</strong></div>
                  </div>
                </article>
              </div>
              <el-empty v-else description="这笔财务事件没有登记银行流水明细。" :image-size="64" />
            </template>
            <el-skeleton v-else-if="selectedEvent.isFetching.value" :rows="2" animated />
            <el-alert v-else-if="eventDetailError(event.eventId)" :title="eventDetailError(event.eventId)" type="error" :closable="false" />
            <el-empty v-else description="当前授权范围内没有这笔事件的详细信息。" :image-size="64" />
            <section v-if="eventTraceEnabled" class="system-ledger-detail__trace">
              <h3>往来分配</h3>
              <el-skeleton v-if="eventTrace.isFetching.value && !eventTraceFor(event.eventId)" :rows="2" animated />
              <el-alert v-else-if="eventTrace.error.value || eventTraceFor(event.eventId)?.allocationError" :title="eventTraceFor(event.eventId)?.allocationError || '往来分配暂时无法读取，请重试。'" type="error" :closable="false" />
              <el-table v-else-if="eventTraceFor(event.eventId)?.allocations?.length" :data="eventTraceFor(event.eventId)?.allocations" size="small">
                <el-table-column prop="counterpartyName" label="往来方" min-width="130" />
                <el-table-column label="往来责任编号" min-width="180"><template #default="{ row }">{{ row.obligationNo || '往来编号未返回' }}</template></el-table-column>
                <el-table-column label="核销金额" width="125"><template #default="{ row }">{{ money(row.amount) }}</template></el-table-column>
              </el-table>
              <el-empty v-else description="该系统流水没有明确的往来分配记录。" :image-size="64" />
              <h3>审计记录</h3>
              <el-alert v-if="eventTrace.error.value || eventTraceFor(event.eventId)?.historyError" :title="eventTraceFor(event.eventId)?.historyError || '审计记录暂时无法读取，请重试。'" type="error" :closable="false" />
              <el-timeline v-else-if="eventTraceFor(event.eventId)?.history?.length"><el-timeline-item v-for="item in eventTraceFor(event.eventId)?.history" :key="item.auditEventId" :timestamp="dateText(item.occurredAt)">{{ ledgerEventLabel(item.eventType) }}<small>办理账号：{{ item.actorAccountId || '系统' }}</small><p v-if="item.detail">{{ item.detail }}</p></el-timeline-item></el-timeline>
              <el-empty v-else description="暂无审计记录。" :image-size="64" />
              <ActionButton v-if="eventTrace.error.value || eventTraceFor(event.eventId)?.historyError || eventTraceFor(event.eventId)?.allocationError"   @click="retryEventDetails">重试关联记录</ActionButton>
            </section>
          </article>
        </section>
      </div>
    </FinanceLedgerDetailDrawer>
    <slot name="obligation-detail" :id="visibleObligationDetailId" :summary="routeObligationId ? null : selectedObligationContext" :close="closeObligationDetail" />
  </div>
</template>
<style scoped lang="scss" src="./SystemLedgerWorkspaceView.scss"></style>
