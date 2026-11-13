// Pure layered layout for the tutor roadmap graph. Coordinates are in points, x/y = top-left.

export interface PlanLayout {
  nodes: { key: string; layer: number; x: number; y: number }[]; // input order
  edges: { from: string; to: string }[]; // from = dependency, to = dependent
  width: number;
  height: number;
}
export const NODE_W = 168, NODE_H = 56, GAP_X = 24, GAP_Y = 56, PAD = 16;

export function layoutPlan(input: { key: string; dependsOn: string[] }[]): PlanLayout {
  if (!input.length) return { nodes: [], edges: [], width: 0, height: 0 };
  const keys = new Set(input.map((node) => node.key));
  const parents = new Map<string, string[]>(input.map((node) => [node.key, [...new Set(node.dependsOn)].filter((dep) => keys.has(dep))]));
  const edges = input.flatMap((node) => parents.get(node.key)!.map((from) => ({ from, to: node.key })));

  const layer = new Map<string, number>();
  let cyclic = false;
  const visiting = new Set<string>();
  const depth = (key: string): number => {
    const known = layer.get(key);
    if (known !== undefined) return known;
    if (visiting.has(key)) { cyclic = true; return 0; }
    visiting.add(key);
    const value = Math.max(-1, ...parents.get(key)!.map(depth)) + 1;
    visiting.delete(key);
    layer.set(key, value);
    return value;
  };
  for (const node of input) depth(node.key);
  if (cyclic) for (const node of input) layer.set(node.key, 0);

  const count = Math.max(...layer.values()) + 1;
  const rows: string[][] = Array.from({ length: count }, () => []);
  for (const node of input) rows[layer.get(node.key)!]!.push(node.key);

  const children = new Map<string, string[]>(input.map((node) => [node.key, []]));
  for (const edge of edges) children.get(edge.from)!.push(edge.to);
  const indexIn = (row: string[]) => new Map(row.map((key, i) => [key, i]));
  const sweep = (target: number, source: number, neighbours: Map<string, string[]>) => {
    const position = indexIn(rows[source]!);
    const current = indexIn(rows[target]!);
    const score = (key: string) => {
      const around = (neighbours.get(key) ?? []).filter((other) => position.has(other));
      return around.length ? around.reduce((sum, other) => sum + position.get(other)!, 0) / around.length : current.get(key)!;
    };
    rows[target] = [...rows[target]!].sort((a, b) => score(a) - score(b)); // Array#sort is stable
  };
  const down = () => { for (let l = 1; l < count; l++) sweep(l, l - 1, parents); };
  const up = () => { for (let l = count - 2; l >= 0; l--) sweep(l, l + 1, children); };
  down(); up(); down();

  const rowWidth = (n: number) => n * NODE_W + (n - 1) * GAP_X;
  const maxRow = Math.max(...rows.map((row) => rowWidth(row.length)));
  const placed = new Map<string, { x: number; y: number }>();
  rows.forEach((row, l) => row.forEach((key, i) => placed.set(key, {
    x: PAD + (maxRow - rowWidth(row.length)) / 2 + i * (NODE_W + GAP_X),
    y: PAD + l * (NODE_H + GAP_Y)
  })));
  return {
    nodes: input.map((node) => ({ key: node.key, layer: layer.get(node.key)!, ...placed.get(node.key)! })),
    edges,
    width: 2 * PAD + maxRow,
    height: 2 * PAD + count * NODE_H + (count - 1) * GAP_Y
  };
}
