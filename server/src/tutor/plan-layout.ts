export interface PlanLayout {
  nodes: { key: string; layer: number; x: number; y: number }[];
  edges: { from: string; to: string }[];
  width: number;
  height: number;
}

export const NODE_W = 168, NODE_H = 56, GAP_X = 24, GAP_Y = 56, PAD = 16;

/** Layered DAG layout; the client keeps an identical copy and both assert the same test vector. */
export function layoutPlan(input: { key: string; dependsOn: string[] }[]): PlanLayout {
  if (!input.length) return { nodes: [], edges: [], width: 0, height: 0 };
  const keys = new Set(input.map((node) => node.key));
  const parents = new Map(input.map((node) => [node.key, [...new Set(node.dependsOn)].filter((dependency) => keys.has(dependency) && dependency !== node.key)]));
  const edges = input.flatMap((node) => parents.get(node.key)!.map((from) => ({ from, to: node.key })));

  const layerOf = new Map<string, number>();
  const visiting = new Set<string>();
  let cyclic = false;
  const depth = (key: string): number => {
    const known = layerOf.get(key);
    if (known !== undefined) return known;
    if (visiting.has(key)) { cyclic = true; return 0; }
    visiting.add(key);
    const layer = Math.max(-1, ...parents.get(key)!.map(depth)) + 1;
    visiting.delete(key);
    layerOf.set(key, layer);
    return layer;
  };
  for (const node of input) depth(node.key);
  if (cyclic || input.some((node) => parents.get(node.key)!.includes(node.key))) for (const node of input) layerOf.set(node.key, 0);

  const count = Math.max(...layerOf.values()) + 1;
  const layers: string[][] = Array.from({ length: count }, () => []);
  for (const node of input) layers[layerOf.get(node.key)!]!.push(node.key);

  const children = new Map(input.map((node) => [node.key, [] as string[]]));
  for (const edge of edges) children.get(edge.from)!.push(edge.to);
  const indexIn = (layer: string[]) => new Map(layer.map((key, i) => [key, i]));
  const sweep = (layer: string[], neighbours: Map<string, string[]>, reference: string[]) => {
    const refIndex = indexIn(reference);
    const current = indexIn(layer);
    const score = (key: string) => {
      const found = neighbours.get(key)!.filter((other) => refIndex.has(other)).map((other) => refIndex.get(other)!);
      return found.length ? found.reduce((a, b) => a + b, 0) / found.length : current.get(key)!;
    };
    const scores = new Map(layer.map((key) => [key, score(key)]));
    layer.sort((a, b) => scores.get(a)! - scores.get(b)!);
  };
  const down = () => { for (let i = 1; i < count; i++) sweep(layers[i]!, parents, layers[i - 1]!); };
  down();
  for (let i = count - 2; i >= 0; i--) sweep(layers[i]!, children, layers[i + 1]!);
  down();

  const rowWidth = (n: number) => n * NODE_W + (n - 1) * GAP_X;
  const maxRow = Math.max(...layers.map((layer) => rowWidth(layer.length)));
  const position = new Map<string, { x: number; y: number }>();
  layers.forEach((layer, l) => layer.forEach((key, i) => position.set(key, { x: PAD + (maxRow - rowWidth(layer.length)) / 2 + i * (NODE_W + GAP_X), y: PAD + l * (NODE_H + GAP_Y) })));
  return {
    nodes: input.map((node) => ({ key: node.key, layer: layerOf.get(node.key)!, ...position.get(node.key)! })),
    edges,
    width: 2 * PAD + maxRow,
    height: 2 * PAD + count * NODE_H + (count - 1) * GAP_Y
  };
}
