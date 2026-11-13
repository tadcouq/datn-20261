import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { layoutPlan } from './plan-layout';

describe('layoutPlan', () => {
  it('lays out a diamond', () => {
    const layout = layoutPlan([
      { key: 'a', dependsOn: [] },
      { key: 'b', dependsOn: ['a'] },
      { key: 'c', dependsOn: ['a'] },
      { key: 'd', dependsOn: ['b', 'c'] }
    ]);
    assert.deepEqual(layout.nodes.map((n) => n.layer), [0, 1, 1, 2]);
    assert.equal(layout.width, 392);
    assert.equal(layout.height, 312);
    assert.deepEqual(layout.nodes.map((n) => [n.key, n.x, n.y]), [['a', 112, 16], ['b', 16, 128], ['c', 208, 128], ['d', 112, 240]]);
    assert.equal(layout.edges.length, 4);
    assert.deepEqual(layout.edges[0], { from: 'a', to: 'b' });
  });

  it('is empty for no nodes', () => {
    assert.deepEqual(layoutPlan([]), { nodes: [], edges: [], width: 0, height: 0 });
  });

  it('drops edges to unknown keys', () => {
    const layout = layoutPlan([{ key: 'a', dependsOn: ['zz'] }]);
    assert.deepEqual(layout.edges, []);
    assert.equal(layout.nodes[0]!.layer, 0);
  });

  it('puts every node of a cycle on layer 0', () => {
    const layout = layoutPlan([{ key: 'a', dependsOn: ['b'] }, { key: 'b', dependsOn: ['a'] }]);
    assert.deepEqual(layout.nodes.map((n) => n.layer), [0, 0]);
  });

  it('is 3080 wide for 16 independent nodes', () => {
    const layout = layoutPlan(Array.from({ length: 16 }, (_, i) => ({ key: `n${i}`, dependsOn: [] })));
    assert.equal(layout.width, 3080);
    assert.equal(layout.height, 88);
  });
});
