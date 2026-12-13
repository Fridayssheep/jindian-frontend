import { computed } from 'vue'
import { useListSearch, type SearchField } from '../../search'

const fields = [
  { key: 'name', label: '人员', type: 'text', placeholder: '姓名或人员编号' },
  { key: 'status', label: '状态', type: 'select', placeholder: '全部状态', options: [
    { value: 'ACTIVE', label: '在职' }, { value: 'INACTIVE', label: '离职/停用' },
  ] },
  { key: 'position', label: '职位', type: 'text', advanced: true, placeholder: '职位' },
] satisfies readonly SearchField[]

export const departmentPeoplePageSize = 20

export function useDepartmentPeopleSearch() {
  const search = useListSearch({
    fields,
    pagination: { defaultPageSize: departmentPeoplePageSize, pageSizes: [departmentPeoplePageSize] },
  })
  const name = computed(() => String(search.applied.value.name ?? ''))
  const position = computed(() => String(search.applied.value.position ?? ''))
  const status = computed(() => String(search.applied.value.status ?? ''))
  return { fields, search, name, position, status }
}
