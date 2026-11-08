import { z } from 'zod';
import { MAX_PLAN_NODES } from './plan-graph';

export type TutorToolName = 'probe' | 'probe_done' | 'plan_init' | 'explain' | 'quiz' | 'mark_node' | 'finish';

export interface TutorTool {
  name: TutorToolName;
  /** Waits for a learner answer before returning to Claude. */
  waits: boolean;
  description: string;
  jsonSchema: Record<string, unknown>;
  parse(args: unknown): { ok: true; value: any } | { ok: false; error: string };
}

const key = z.string().regex(/^[a-z0-9_-]{1,40}$/);
const text = (max: number) => z.string().trim().min(1).max(max);
const options = z.array(text(300)).min(2).max(5);
const withChoices = <T extends { format: 'free' | 'choice'; options?: string[] }>(value: T, ctx: z.RefinementCtx) => {
  if (value.format === 'choice' && !value.options) ctx.addIssue({ code: 'custom', path: ['options'], message: 'format choice cần options' });
  if (value.format === 'free' && value.options) ctx.addIssue({ code: 'custom', path: ['options'], message: 'format free không có options' });
};

const schemas: Record<TutorToolName, z.ZodType> = {
  probe: z.strictObject({ question: text(1000), format: z.enum(['free', 'choice']), options: options.optional(), nodeHint: text(200).optional() }).superRefine(withChoices),
  probe_done: z.strictObject({ summary: text(2000), known: z.array(text(200)).max(20), gaps: z.array(text(200)).max(20) }),
  plan_init: z.strictObject({
    nodes: z.array(z.strictObject({ key, title: text(200), dependsOn: z.array(key).max(MAX_PLAN_NODES) })).min(1).max(MAX_PLAN_NODES),
    goalKey: key
  }),
  explain: z.strictObject({ nodeKey: key, markdown: text(4000), sources: z.array(z.string().regex(/^(slide|capture):\d{1,4}$/)).max(10) }),
  quiz: z.strictObject({
    nodeKey: key,
    kind: z.enum(['predict', 'check']),
    question: text(1000),
    format: z.enum(['free', 'choice']),
    options: options.optional(),
    answerKey: text(1000).optional()
  }).superRefine(withChoices),
  mark_node: z.strictObject({ nodeKey: key, status: z.enum(['UNKNOWN', 'SHAKY', 'KNOWN', 'TAUGHT', 'CHECKED']), note: text(500).optional() }),
  finish: z.strictObject({ recap: text(3000), nextSteps: z.array(text(300)).max(10) })
};

const descriptions: Record<TutorToolName, [boolean, string]> = {
  probe: [true, 'Hỏi một câu thăm dò ngắn để biết người học hiểu tới đâu. Chờ câu trả lời, mức tự tin 1-4 và suy nghĩ của người học.'],
  probe_done: [false, 'Kết thúc pha thăm dò: tóm tắt điều người học đã biết và lỗ hổng.'],
  plan_init: [false, 'Lập kế hoạch học: các bước (tối đa 12) và phụ thuộc giữa chúng, cùng bước mục tiêu.'],
  explain: [false, 'Giảng một bước của kế hoạch bằng markdown ngắn, có trích nguồn slide:N hoặc capture:N.'],
  quiz: [true, 'Hỏi người học về một bước: predict (đoán trước khi giảng) hoặc check (kiểm tra sau khi giảng). answerKey chỉ dành cho bạn, người học không thấy.'],
  mark_node: [false, 'Cập nhật mức hiểu của người học với một bước.'],
  finish: [false, 'Kết thúc buổi học với phần tổng kết và gợi ý bước tiếp theo.']
};

const toJsonSchema = (schema: z.ZodType): Record<string, unknown> => {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  return json;
};

export const TUTOR_TOOLS: TutorTool[] = (Object.keys(schemas) as TutorToolName[]).map((name) => ({
  name,
  waits: descriptions[name][0],
  description: descriptions[name][1],
  jsonSchema: toJsonSchema(schemas[name]),
  parse: (args) => {
    const result = schemas[name].safeParse(args);
    return result.success
      ? { ok: true, value: result.data }
      : { ok: false, error: result.error.issues.map((issue) => `${issue.path.join('.') || 'args'}: ${issue.message}`).join('; ') };
  }
}));

export function toolByName(name: string): TutorTool | undefined {
  return TUTOR_TOOLS.find((tool) => tool.name === name);
}

/** What the learner's app may see of a tool call: never the quiz answer key. */
export function publicView(toolName: string, args: any): any {
  if (toolName !== 'quiz' || !args || typeof args !== 'object') return args;
  const { answerKey: _hidden, ...visible } = args;
  return visible;
}
