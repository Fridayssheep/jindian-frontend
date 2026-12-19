// 测试专用：真实共享组件及定位工具，无门户、业务接口或权限替身。
import { createApp, defineComponent, h, ref } from 'vue'
import ElementPlus, { ElButton, ElForm, ElFormItem, ElInput } from 'element-plus'
import 'element-plus/dist/index.css'
import PaymentRequestFeeEditor from '../../../src/shared/components/finance/PaymentRequestForm/PaymentRequestFeeEditor/PaymentRequestFeeEditor.vue'
import { useFormSubmitValidation, type FormFieldErrors } from '../../../src/shared/composable/useFormSubmitValidation'

type Line = { remark: string; amount: number }
const scenario = new URLSearchParams(location.search).get('scenario')
const Fixture = defineComponent({
  setup() {
    const name = ref('')
    const lines = ref<Line[]>(scenario === 'horizontal' ? [{ remark: '已填说明', amount: 0 }] : [])
    const validation = useFormSubmitValidation((): FormFieldErrors => {
      const errors: Record<string, string> = {}
      if (scenario === 'details') { if (!name.value.trim()) errors.detailName = '请填写资料名称' }
      else if (!lines.value.length) errors.feeLines = '请添加费用明细'
      else lines.value.forEach((line, index) => { if (line.amount == null || line.amount <= 0) errors[`feeLines.${index}.amount`] = '金额须大于0' })
      return errors
    })
    return () => h('section', { ref: validation.formRoot, style: { width: 'min(360px, 100%)', minWidth: 0 } }, [
      h('h1', '共享表单定位验收'),
      h(ElButton, { type: 'primary', onClick: validation.validate }, () => '提交校验'),
      scenario === 'details'
        ? h('details', { style: { marginTop: '16px' } }, [h('summary', '更多资料'), h(ElForm, { labelPosition: 'top' }, () => h(ElFormItem, { label: '资料名称', error: validation.fieldErrors.value.detailName }, () => h(ElInput, { modelValue: name.value, 'onUpdate:modelValue': (value: string) => { name.value = value }, 'aria-label': '资料名称' })))])
        : h(PaymentRequestFeeEditor, {
          lines: lines.value, fieldErrors: validation.fieldErrors.value,
          feeOptions: { remarkMinWidth: 700, amountWidth: 220, fit: false },
          onAdd: () => lines.value.push({ remark: '', amount: 0 }),
          onUpdateLine: (index: number, patch: Partial<Line>) => Object.assign(lines.value[index]!, patch),
          onRemove: (index: number) => lines.value.splice(index, 1),
        }),
    ])
  },
})
createApp(Fixture).use(ElementPlus).mount('#app')
