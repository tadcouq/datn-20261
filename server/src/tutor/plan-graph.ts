export interface PlanNodeInput {
  key: string;
  title: string;
  dependsOn: string[];
  summary?: string;
  quizTarget?: number;
}

export const MAX_PLAN_NODES = 16;

/** Null when the plan is a valid DAG containing the goal; otherwise a Vietnamese message Claude can act on. */
export function validatePlan(nodes: PlanNodeInput[], goalKey: string): string | null {
  if (!nodes.length) return 'Kế hoạch cần ít nhất một bước.';
  if (nodes.length > MAX_PLAN_NODES) return `Kế hoạch tối đa ${MAX_PLAN_NODES} bước.`;
  const keys = new Set<string>();
  for (const node of nodes) {
    if (keys.has(node.key)) return `Khoá bước "${node.key}" bị trùng.`;
    keys.add(node.key);
  }
  for (const node of nodes) {
    for (const dependency of node.dependsOn) {
      if (!keys.has(dependency)) return `Bước "${node.key}" phụ thuộc "${dependency}" không có trong kế hoạch.`;
    }
  }
  if (!keys.has(goalKey)) return `Bước mục tiêu "${goalKey}" không có trong kế hoạch.`;

  const byKey = new Map(nodes.map((node) => [node.key, node]));
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (key: string): boolean => {
    if (state.get(key) === 'done') return false;
    if (state.get(key) === 'visiting') return true;
    state.set(key, 'visiting');
    for (const dependency of byKey.get(key)!.dependsOn) if (visit(dependency)) return true;
    state.set(key, 'done');
    return false;
  };
  for (const key of keys) if (visit(key)) return 'Kế hoạch có vòng phụ thuộc.';
  return null;
}
