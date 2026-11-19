// Layered layout for the tutor roadmap graph. Coordinates are SVG units, x/y = top-left of a node.
// server/src/tutor/plan-layout.ts and client/src/domain/plan-layout.ts are byte-identical; a server test checks it.

export interface PlanLayout {
  nodes: { key: string; layer: number; x: number; y: number }[]; // input order
  /** from = dependency, to = dependent; `path` is the SVG `d` from the bottom of `from` to the top of `to`. */
  edges: { from: string; to: string; path: string }[];
  width: number;
  height: number;
}

export const NODE_W = 200, NODE_H = 76, GAP_X = 24, GAP_Y = 56, PAD = 16;

export function layoutPlan(input: { key: string; dependsOn: string[] }[]): PlanLayout {
  if (!input.length) return { nodes: [], edges: [], width: 0, height: 0 };
  const keys = new Set(input.map((node) => node.key));
  const parents = new Map(input.map((node) => [node.key, [...new Set(node.dependsOn)].filter((dep) => keys.has(dep) && dep !== node.key)]));
  const links = input.flatMap((node) => parents.get(node.key)!.map((from) => ({ from, to: node.key })));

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
  if (cyclic) for (const node of input) layerOf.set(node.key, 0);

  const count = Math.max(...layerOf.values()) + 1;
  const rows: string[][] = Array.from({ length: count }, () => []);
  for (const node of input) rows[layerOf.get(node.key)!]!.push(node.key);

  const children = new Map(input.map((node) => [node.key, [] as string[]]));
  for (const link of links) children.get(link.from)!.push(link.to);
  const indexIn = (row: string[]) => new Map(row.map((key, i) => [key, i]));
  const sweep = (target: number, source: number, neighbours: Map<string, string[]>) => {
    const position = indexIn(rows[source]!);
    const current = indexIn(rows[target]!);
    const score = (key: string) => {
      const around = neighbours.get(key)!.filter((other) => position.has(other));
      return around.length ? around.reduce((sum, other) => sum + position.get(other)!, 0) / around.length : current.get(key)!;
    };
    rows[target] = [...rows[target]!].sort((a, b) => score(a) - score(b)); // Array#sort is stable
  };
  const down = () => { for (let l = 1; l < count; l++) sweep(l, l - 1, parents); };
  const up = () => { for (let l = count - 2; l >= 0; l--) sweep(l, l + 1, children); };
  down(); up(); down();

  const rowWidth = (n: number) => n * NODE_W + (n - 1) * GAP_X;
  const maxRow = Math.max(...rows.map((row) => rowWidth(row.length)));
  const top = (layer: number) => PAD + layer * (NODE_H + GAP_Y);
  const placed = new Map<string, { x: number; y: number }>();
  rows.forEach((row, l) => row.forEach((key, i) => placed.set(key, { x: PAD + (maxRow - rowWidth(row.length)) / 2 + i * (NODE_W + GAP_X), y: top(l) })));
  // Centre of each free gap in a row: left of the first node, between nodes, right of the last.
  const gaps = (layer: number) => {
    const xs = rows[layer]!.map((key) => placed.get(key)!.x).sort((a, b) => a - b);
    return [xs[0]! - GAP_X / 2, ...xs.map((x) => x + NODE_W + GAP_X / 2)];
  };

  const edges = links.map(({ from, to }) => {
    const a = placed.get(from)!, b = placed.get(to)!;
    const start = { x: a.x + NODE_W / 2, y: a.y + NODE_H }, end = { x: b.x + NODE_W / 2, y: b.y };
    const fromLayer = layerOf.get(from)!, toLayer = layerOf.get(to)!;
    // An edge that skips rows runs straight down a gap of each row it crosses, the one nearest its line.
    const runs: { x: number; y1: number; y2: number }[] = [];
    for (let l = fromLayer + 1; l < toLayer; l++) {
      const along = start.x + ((end.x - start.x) * (l - fromLayer)) / (toLayer - fromLayer);
      const x = gaps(l).reduce((best, gap) => (Math.abs(gap - along) < Math.abs(best - along) ? gap : best));
      runs.push({ x, y1: top(l), y2: top(l) + NODE_H });
    }
    let path = `M${start.x},${start.y}`;
    let at = start;
    const curve = (x: number, y: number) => {
      const mid = (at.y + y) / 2;
      path += ` C${at.x},${mid} ${x},${mid} ${x},${y}`;
      at = { x, y };
    };
    for (const run of runs) {
      curve(run.x, run.y1);
      path += ` L${run.x},${run.y2}`;
      at = { x: run.x, y: run.y2 };
    }
    curve(end.x, end.y);
    return { from, to, path };
  });
  return {
    nodes: input.map((node) => ({ key: node.key, layer: layerOf.get(node.key)!, ...placed.get(node.key)! })),
    edges,
    width: 2 * PAD + maxRow,
    height: 2 * PAD + count * NODE_H + (count - 1) * GAP_Y
  };
}
