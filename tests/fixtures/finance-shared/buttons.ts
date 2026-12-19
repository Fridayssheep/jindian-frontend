import { createApp, defineComponent, h, ref } from 'vue'
import ElementPlus, { ElButton } from 'element-plus'
import { Delete } from '@element-plus/icons-vue'
import 'element-plus/dist/index.css'
import '../../../src/shared/styles/buttons.scss'
import ActionButton from '../../../src/shared/components/ActionButton/ActionButton.vue'
import TableRowActions from '../../../src/shared/components/TableRowActions/TableRowActions.vue'

const theme = new URLSearchParams(location.search).get('theme') || 'bid'
const themes: Record<string, () => Promise<unknown>> = {
  bid: () => import('../../../apps/bid/src/styles/theme.scss'),
  admin: () => import('../../../apps/admin/src/styles.scss'),
  brand: () => import('../../../src/portals/brand/styles.scss'),
  public: () => import('../../../apps/public/src/styles.scss'),
  operation: () => import('../../../apps/operation/src/styles.scss'),
}
await themes[theme]?.()

const Fixture = defineComponent({ setup() {
  const rowClicks = ref(0), selected = ref('')
  const actions = [
    { key: 'view', label: '查看任务' },
    { key: 'handle', label: '办理', emphasis: 'outline' as const },
    { key: 'delete', label: '删除', tone: 'danger' as const },
    { key: 'disabled', label: '不可操作', disabled: true, title: '当前记录只读' },
    { key: 'loading', label: '正在办理', loading: true },
  ]
  return () => h('main', { style: 'padding:24px;background:#fff;max-width:1000px;margin:24px auto' }, [
    h('h1', { style: 'font-size:20px;margin-bottom:20px' }, `按钮规范：${theme}`),
    h('div', { 'data-testid': 'row', onClick: () => rowClicks.value++ }, [
      h(TableRowActions, { actions, onSelect: action => { selected.value = action.key } }, {
        extra: () => h(ActionButton, { onClick: () => { selected.value = 'more' } }, () => '更多'),
      }),
    ]),
    h('p', { 'data-testid': 'events', style: 'margin:16px 0' }, `行点击 ${rowClicks.value}；按钮 ${selected.value || '未点击'}`),
    h('section', { class: 'button-group', style: 'margin:20px 0' }, [
      h(ElButton, { type: 'primary' }, () => '查询'),
      h(ElButton, {}, () => '重置'),
    ]),
    h('section', { 'data-testid': 'narrow-actions', style: 'width:180px;border:1px solid #dce3eb;padding:12px' }, [
      h(TableRowActions, {}, () => [
        h(ActionButton, {}, () => '查看申请'),
        h(ActionButton, { type: 'warning' }, () => '修复申请人'),
        h(ActionButton, { iconOnly: true, icon: Delete, type: 'danger', 'aria-label': '删除明细' }),
      ]),
    ]),
  ])
} })
createApp(Fixture).use(ElementPlus).mount('#app')
