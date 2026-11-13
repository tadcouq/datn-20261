import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { layoutPlan } from './plan-layout';

const at = (layout: ReturnType<typeof layoutPlan>, key: string) => layout.nodes.find((node) => node.key === key)!;

describe('layoutPlan', () => {
  it('lays out a diamond by dependency depth', () => {
    const layout = layoutPlan([{ key: 'a', dependsOn: [] }, { key: 'b', dependsOn: ['a'] }, { key: 'c', dependsOn: ['a'] }, { key: 'd', dependsOn: ['b', 'c'] }]);
    assert.deepEqual(layout.nodes.map((node) => node.layer), [0, 1, 1, 2]);
    assert.equal(layout.width, 392);
    assert.equal(layout.height, 312);
    assert.deepEqual([at(layout, 'a').x, at(layout, 'a').y], [112, 16]);
    assert.deepEqual([at(layout, 'b').x, at(layout, 'b').y], [16, 128]);
    assert.deepEqual([at(layout, 'c').x, at(layout, 'c').y], [208, 128]);
    assert.deepEqual([at(layout, 'd').x, at(layout, 'd').y], [112, 240]);
    assert.equal(layout.edges.length, 4);
    assert.deepEqual(layout.edges[0], { from: 'a', to: 'b' });
  });

  it('returns an empty layout for no nodes', () => {
    assert.deepEqual(layoutPlan([]), { nodes: [], edges: [], width: 0, height: 0 });
  });

  it('drops edges to unknown keys', () => {
    const layout = layoutPlan([{ key: 'a', dependsOn: ['ghost'] }, { key: 'b', dependsOn: ['a'] }]);
    assert.deepEqual(layout.edges, [{ from: 'a', to: 'b' }]);
    assert.deepEqual(layout.nodes.map((node) => node.layer), [0, 1]);
  });

  it('puts every node on layer 0 when there is a cycle', () => {
    const layout = layoutPlan([{ key: 'a', dependsOn: ['b'] }, { key: 'b', dependsOn: ['a'] }]);
    assert.deepEqual(layout.nodes.map((node) => node.layer), [0, 0]);
  });

  it('reorders a layer by the mean position of its parents', () => {
    const layout = layoutPlan([
      { key: 'p', dependsOn: [] }, { key: 'q', dependsOn: [] },
      { key: 'x', dependsOn: ['q'] }, { key: 'y', dependsOn: ['p'] }
    ]);
    assert.ok(at(layout, 'y').x < at(layout, 'x').x);
    assert.deepEqual(layout.nodes.map((node) => node.key), ['p', 'q', 'x', 'y']); // output keeps input order
  });

  it('keeps a 16-node single layer wide enough to scroll', () => {
    const layout = layoutPlan(Array.from({ length: 16 }, (_, i) => ({ key: `n${i}`, dependsOn: [] })));
    assert.equal(layout.width, 2 * 16 + 16 * 168 + 15 * 24);
    assert.equal(layout.width, 3080);
    assert.equal(layout.height, 88);
  });
});
