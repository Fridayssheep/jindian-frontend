import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { listInternalTenderCaseTasks, getInternalTenderCase, getInternalTenderCaseSnapshot, getInternalTenderTask } from '../../services/task/tenderTasks'
import { type InternalTenderWorkTaskRow } from '../../services/task/tenderTaskTypes'
import { type InternalFinanceWorkflow } from '../../services/finance/types'

/** 登记列表缺失名称的按需补齐，展示适配不放入共享 UI。 */
export function useBidFinanceRelationNames(records: Readonly<Ref<InternalFinanceWorkflow[] | undefined>>) {
    type FinanceListBinding = {
        caseId?: string;
        caseName?: string;
        taskId?: string;
        taskName?: string;
        projectName?: string;
    };
    function financeListBindings(row: InternalFinanceWorkflow): FinanceListBinding[] {
        const value = row.details?.feeLines;
        if (!Array.isArray(value))
            return [];
        return value.filter((line): line is FinanceListBinding => Boolean(line && typeof line === 'object'));
    }
    function hasFinanceDisplayName(value: unknown): boolean {
        return typeof value === 'string' && value.trim().length > 0;
    }
    const relationCaseIds = computed(() => {
        const ids = new Set<string>();
        for (const row of records.value || []) {
            const details = row.details || {};
            const bindings = financeListBindings(row);
            const caseIds = [row.caseId, ...bindings.map(line => line.caseId)].filter((id): id is string => Boolean(id));
            for (const caseId of caseIds) {
                const lines = bindings.filter(line => line.caseId === caseId);
                const hasProjectName = hasFinanceDisplayName(details.projectNameSnapshot) || hasFinanceDisplayName(details.projectName)
                    || lines.some(line => hasFinanceDisplayName(line.projectName));
                const hasCaseName = hasFinanceDisplayName(details.caseNameSnapshot) || hasFinanceDisplayName(details.caseName)
                    || lines.some(line => hasFinanceDisplayName(line.caseName));
                if (!hasProjectName || !hasCaseName)
                    ids.add(caseId);
            }
        }
        return [...ids].sort();
    });
    const relationTaskIds = computed(() => {
        const ids = new Set<string>();
        for (const row of records.value || []) {
            const details = row.details || {};
            const bindings = financeListBindings(row);
            const taskIds = [row.taskId, typeof details.sourceTaskId === 'string' ? details.sourceTaskId : '', ...bindings.map(line => line.taskId)]
                .filter((id): id is string => Boolean(id));
            for (const taskId of taskIds) {
                const hasRowName = row.taskId === taskId
                    && (hasFinanceDisplayName(details.taskNameSnapshot) || hasFinanceDisplayName(details.taskName));
                const hasLineName = bindings.some(line => line.taskId === taskId && hasFinanceDisplayName(line.taskName));
                if (!hasRowName && !hasLineName)
                    ids.add(taskId);
            }
        }
        return [...ids].sort();
    });
    const relationNamesQuery = useQuery<{
        byCase: Record<string, string>;
        byCaseName: Record<string, string>;
        byTask: Record<string, string>;
        byTaskCaseName: Record<string, string>;
    }, Error>({
        queryKey: computed(() => ['internal', 'finance', 'relation-names', relationCaseIds.value.join(','), relationTaskIds.value.join(',')]),
        queryFn: async () => {
            const cases: Array<{
                caseId: string;
                projectName: string | null;
                tasks: InternalTenderWorkTaskRow[];
            }> = await Promise.all(relationCaseIds.value.map(async (caseId: string) => {
                const [caseInfo, tasks] = await Promise.all([
                    getInternalTenderCase(caseId).catch(() => null),
                    listInternalTenderCaseTasks(caseId).catch(() => [] as InternalTenderWorkTaskRow[]),
                ]);
                return { caseId, projectName: caseInfo?.projectName || tasks.find(task => task.projectName)?.projectName || null, tasks };
            }));
            const byCase: Record<string, string> = {};
            const byCaseName: Record<string, string> = {};
            const byTask: Record<string, string> = {};
            const byTaskCaseName: Record<string, string> = {};
            for (const item of cases) {
                if (item.projectName)
                    byCase[item.caseId] = item.projectName;
                const caseName = item.tasks.find(task => task.caseName)?.caseName;
                if (caseName)
                    byCaseName[item.caseId] = caseName;
                for (const task of item.tasks) {
                    byTask[task.taskId] = task.taskName;
                    if (task.caseName)
                        byTaskCaseName[task.taskId] = task.caseName;
                }
            }
            const missingTaskIds = relationTaskIds.value.filter((id: string) => !byTask[id]);
            const missingTasks = await Promise.all(missingTaskIds.map(id => getInternalTenderTask(id).catch(() => null)));
            for (const task of missingTasks)
                if (task) {
                    byTask[task.taskId] = task.taskName;
                    if (task.caseName)
                        byTaskCaseName[task.taskId] = task.caseName;
                }
            return { byCase, byCaseName, byTask, byTaskCaseName };
        },
        enabled: computed(() => hasInternalSession.value && (relationCaseIds.value.length > 0 || relationTaskIds.value.length > 0)),
        retry: false,
    });
    return { financeListBindings, relationNamesQuery }
}
