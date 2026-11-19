import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { GAP_X, NODE_H, NODE_W, layoutPlan } from './plan-layout';

describe('layoutPlan', () => {
  it('lays out a diamond', () => {
    const layout = layoutPlan([
      { key: 'a', dependsOn: [] },
      { key: 'b', dependsOn: ['a'] },
      { key: 'c', dependsOn: ['a'] },
      { key: 'd', dependsOn: ['b', 'c'] }
    ]);
    assert.deepEqual(layout.nodes.map((n) => n.layer), [0, 1, 1, 2]);
    assert.equal(layout.width, 456);
    assert.equal(layout.height, 372);
    assert.deepEqual(layout.nodes.map((n) => [n.key, n.x, n.y]), [['a', 128, 16], ['b', 16, 148], ['c', 240, 148], ['d', 128, 280]]);
    assert.equal(layout.edges.length, 4);
    assert.deepEqual(layout.edges[0], { from: 'a', to: 'b', path: 'M228,92 C228,120 116,120 116,148' });
  });

  it('is empty for no nodes', () => {
    assert.deepEqual(layoutPlan([]), { nodes: [], edges: [], width: 0, height: 0 });
  });

  it('drops edges to unknown keys and to the node itself', () => {
    const layout = layoutPlan([{ key: 'a', dependsOn: ['zz', 'a'] }, { key: 'b', dependsOn: ['a'] }]);
    assert.deepEqual(layout.edges.map((e) => [e.from, e.to]), [['a', 'b']]);
    assert.deepEqual(layout.nodes.map((n) => n.layer), [0, 1]);
  });

  it('puts every node of a cycle on layer 0', () => {
    const layout = layoutPlan([{ key: 'a', dependsOn: ['b'] }, { key: 'b', dependsOn: ['a'] }]);
    assert.deepEqual(layout.nodes.map((n) => n.layer), [0, 0]);
  });

  it('routes an edge that skips layers through the gaps, never across a node', () => {
    const layout = layoutPlan([
      { key: 'a', dependsOn: [] },
      { key: 'b', dependsOn: ['a'] },
      { key: 'c', dependsOn: ['b'] },
      { key: 'd', dependsOn: ['a', 'c'] }
    ]);
    const long = layout.edges.find((e) => e.from === 'a' && e.to === 'd')!;
    // Two straight runs, one through each row the edge crosses, in the gap left of the node there.
    assert.equal(long.path, 'M116,92 C116,120 4,120 4,148 L4,224 C4,252 4,252 4,280 L4,356 C4,384 116,384 116,412');
    for (const placed of layout.nodes.filter((n) => n.layer === 1 || n.layer === 2)) {
      const runs = [...long.path.matchAll(/L(\d+),/g)].map((m) => Number(m[1]));
      for (const x of runs) assert.ok(x < placed.x || x > placed.x + NODE_W, `${x} crosses ${placed.key}`);
    }
    assert.equal(layout.edges.find((e) => e.from === 'b')!.path.includes('L'), false);
    assert.ok(GAP_X > 0 && NODE_H > 0);
  });

  it('is byte-identical to the client copy', () => {
    const read = (path: string) => readFileSync(join(__dirname, path), 'utf8');
    assert.equal(read('plan-layout.ts'), read('../../../client/src/domain/plan-layout.ts'));
  });

  it('is 3592 wide for 16 independent nodes', () => {
    const layout = layoutPlan(Array.from({ length: 16 }, (_, i) => ({ key: `n${i}`, dependsOn: [] })));
    assert.equal(layout.width, 3592);
    assert.equal(layout.height, 108);
  });
});
