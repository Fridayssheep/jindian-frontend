<script setup lang="ts">
import { computed } from 'vue'
import type * as apiFinanceTypes from '../../../../services/finance/types'
import type * as apiFinanceAudit from '../../../../services/finance/audit'
const props=defineProps<{record:apiFinanceTypes.InternalFinanceWorkflow;delegatedIncome:boolean;events:apiFinanceAudit.FinanceWorkflowAudit[];actions:Set<string>;decision:{approved:boolean;reason:string};confirm:{amount:number;occurredAt:string};currentActorName?:string}>()
const money=(value:unknown)=>Number(value||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const reviewHistory=computed(()=>{
  let phase=''
  const entries:Array<apiFinanceAudit.FinanceWorkflowAudit & {stage:string;result:string}>=[]
  for(const event of props.events){
    if(event.eventType==='SUBMITTED'){phase='department';continue}
    if(['INCOME_SUBMITTED_TO_FINANCE','BID_INCOME_SUBMITTED_TO_FINANCE'].includes(event.eventType)){phase='finance';continue}
    if(['FINANCE_PENDING','AWAITING_EXTERNAL_INCOME'].includes(event.eventType)&&phase!=='finance'){entries.push({...event,stage:'department',result:'通过'});phase='finance'}
    else if(event.eventType==='RETURNED'){if(phase)entries.push({...event,stage:phase,result:'退回'});phase=''}
    else if(event.eventType==='FUNDS_CONFIRMED'){entries.push({...event,stage:'finance',result:'已确认'});phase=''}
    else if(event.eventType==='COMPLETED'&&phase==='finance'){entries.push({...event,stage:'finance',result:'已确认'});phase=''}
  }
  return entries
})
const departmentHistory=computed(()=>reviewHistory.value.filter(e=>e.stage==='department'))
const showDepartmentReview=computed(()=>props.actions.has('INCOME_APPROVE')
  || props.record.status==='SUBMITTED' || departmentHistory.value.length>0)
const financeHistory=computed(()=>reviewHistory.value.filter(e=>e.stage==='finance'))
const departmentResult=computed(()=>departmentHistory.value.at(-1))
const financeResult=computed(()=>financeHistory.value.at(-1))
const auditTime=(value?:string)=>value?new Date(value).toLocaleString('zh-CN'):''
</script>
<template>
      <div v-if="showDepartmentReview" class="finance-section">
        <div class="form-divider">03 部门审核</div>
        <el-form label-position="top" class="finance-fields">
          <el-form-item label="审核人"><el-input :model-value="departmentResult?.actorName||(!departmentHistory.length?currentActorName:'')" disabled /></el-form-item>
          <el-form-item label="审核时间"><el-input :model-value="auditTime(departmentResult?.occurredAt)||(!departmentHistory.length?auditTime(new Date().toISOString()):'')" disabled /></el-form-item>
          <el-form-item label="本次审核结果"><el-input :model-value="actions.has('INCOME_APPROVE')?'通过（提交后生效）':departmentResult?.result||'待审核'" disabled /></el-form-item>
          <el-form-item label="审核意见" class="wide"><el-input v-if="actions.has('INCOME_APPROVE')" v-model="decision.reason" type="textarea" maxlength="1000" placeholder="填写本次审核意见（选填）" /><el-input v-else :model-value="departmentResult?.detail||''" type="textarea" disabled /></el-form-item>
        </el-form>
        <el-table v-if="departmentHistory.length>1||(actions.has('INCOME_APPROVE')&&departmentHistory.length>0)" :data="departmentHistory"><el-table-column prop="actorName" label="历次审核人" /><el-table-column label="审核时间"><template #default="{row}">{{auditTime(row.occurredAt)}}</template></el-table-column><el-table-column prop="result" label="结果" /><el-table-column prop="detail" label="意见" /></el-table>
      </div>
      <div class="finance-section">
        <div class="form-divider">{{ showDepartmentReview ? '04' : '03' }} {{ delegatedIncome ? '委托收款完成确认' : '财务确认' }}</div>
        <el-form label-position="top" class="finance-fields">
          <el-form-item :label="delegatedIncome ? '确认人' : '财务办理人'"><el-input :model-value="financeResult?.actorName||(delegatedIncome?record.applicantName:currentActorName)" readonly /></el-form-item>
          <el-form-item label="办理时间"><el-input :model-value="auditTime(financeResult?.occurredAt)||(!delegatedIncome&&!financeHistory.length?auditTime(new Date().toISOString()):'')" readonly /></el-form-item>
          <el-form-item label="办理结果"><el-input :model-value="financeResult?.result||'待确认'" readonly /></el-form-item>
          <template v-if="actions.has('INCOME_CONFIRM')"><el-form-item label="确认金额（元）" required><el-input-number v-model="confirm.amount" :precision="2" :step="0.01" :min="0.01" :controls="false" /></el-form-item><el-form-item label="实际到账时间" required><el-date-picker v-model="confirm.occurredAt" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" /></el-form-item></template>
        </el-form>
        <el-alert v-if="actions.has('INCOME_CONFIRM')&&record?.details.ownAccount===false" title="本笔为他方代收，确认后不计入本方银行到账。请核对代收回单及委托关系。" type="info" :closable="false" />
        <el-table v-if="financeHistory.length>1" :data="financeHistory"><el-table-column prop="actorName" :label="delegatedIncome ? '历次确认人' : '历次财务办理人'" /><el-table-column label="办理时间"><template #default="{row}">{{auditTime(row.occurredAt)}}</template></el-table-column><el-table-column prop="result" label="结果" /><el-table-column prop="detail" label="意见 / 确认金额" /></el-table>
      </div>
</template>
