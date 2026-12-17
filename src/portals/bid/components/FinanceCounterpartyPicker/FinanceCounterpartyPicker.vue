<script setup lang="ts">
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { computed, watch } from 'vue'
import { useQuery } from 'vue-query'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { listFinanceCounterpartyOptions, type FinanceCounterpartyOption } from '../../services/finance/directory'
import './FinanceCounterpartyPicker.scss'
const props=withDefaults(defineProps<{modelValue:string;category:string;objectId:string;departmentId:string;name?:string;locked?:boolean;historicalName?:string}>(),{locked:false,historicalName:'',name:''})
const emit=defineEmits<{'update:modelValue':[value:string];'update:category':[value:string];'update:objectId':[value:string];'update:name':[value:string];change:[]}>()
const categories=[{value:'AGENT',label:'承揽方／品牌公司'},{value:'CUSTOMER',label:'客户'}] as const
const query=useQuery({queryKey:computed(()=>['internal','finance','counterparty-options',props.departmentId]),queryFn:async()=> (await Promise.all(categories.map(c=>listFinanceCounterpartyOptions(c.value,props.departmentId)))).flat(),enabled:computed(()=>hasInternalSession.value&&!!props.departmentId),retry:false})
const rows=computed(()=>query.data.value||[])
const options=computed(()=>rows.value.filter((o:FinanceCounterpartyOption)=>o.category===props.category))
const selected=computed(()=>rows.value.find((o:FinanceCounterpartyOption)=>o.subjectId===props.modelValue&&(!props.objectId||o.objectId===props.objectId)))
watch([()=>props.modelValue,()=>props.objectId,()=>rows.value],()=>{const matches=rows.value.filter((o:FinanceCounterpartyOption)=>o.subjectId===props.modelValue);const row=selected.value||(!props.modelValue&&props.objectId?rows.value.find((o:FinanceCounterpartyOption)=>o.objectId===props.objectId):undefined)||(matches.length===1?matches[0]:undefined);if(row){emit('update:modelValue',row.subjectId);emit('update:category',row.category);emit('update:objectId',row.objectId);emit('update:name',row.name)}},{immediate:true})
watch(()=>props.departmentId,(next,old)=>{if(old&&next!==old&&!props.locked&&props.category!=='AGENT')clear()})
function clear(){emit('update:modelValue','');emit('update:objectId','');emit('update:name','');emit('change')}
function categoryChanged(value:string){emit('update:category',value);clear()}
function objectChanged(value:string){const row=options.value.find((o:FinanceCounterpartyOption)=>o.objectId===value);emit('update:objectId',value);emit('update:modelValue',row?.subjectId||'');emit('update:name',row?.name||'');emit('change')}
</script>
<template>
  <div class="finance-counterparty-picker">
    <el-form-item label="往来对象类型" required><el-select :model-value="category" :disabled="locked||!departmentId" placeholder="选择代理机构或客户" @change="categoryChanged"><el-option v-for="c in categories" :key="c.value" :value="c.value" :label="c.label"/><el-option v-if="modelValue&&!category" value="" label="历史往来对象" disabled/></el-select></el-form-item>
    <el-form-item label="往来对象" required><el-select :model-value="objectId" filterable :disabled="locked||!category||!departmentId" :loading="query.isFetching.value" placeholder="选择往来责任对象" no-data-text="当前范围没有可选对象，请联系目录维护人员" @change="objectChanged"><el-option v-for="o in options" :key="o.objectId" :value="o.objectId" :label="`${o.name} · ${o.departmentName||'本单所属部门'}`"/><el-option v-if="modelValue&&!selected" :value="objectId" :label="historicalName||'已关联的往来对象（保留原身份）'" disabled/></el-select></el-form-item>
    <p v-if="query.error.value" class="finance-counterparty-picker__message">往来对象目录读取失败，请刷新后重试。<ActionButton @click="query.refetch()">重试</ActionButton></p>
    <p v-else-if="selected&&!selected.mapped" class="finance-counterparty-picker__message">首次使用该目录对象，正式提交时建立财务身份；保存草稿不会创建。</p>
  </div>
</template>
