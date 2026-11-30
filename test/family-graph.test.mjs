import assert from 'node:assert/strict';
import test from 'node:test';

import { parseBackup, serializeBackup } from '../src/data/relationship-backup.ts';
import { createFamilyGraph } from '../src/features/graph/relationship-graph.ts';

function relative(id, kinshipType, lineageViaId) {
  return { id, displayName: id, category: 'relative', kinshipType, ...(lineageViaId ? { lineageViaId } : {}) };
}

const family = [
  relative('maternal-grandfather', 'Grandfather', 'mother'),
  relative('mother', 'Mother'),
  relative('father', 'Father'),
  relative('paternal-grandmother', 'Grandmother', 'father'),
  relative('paternal-grandfather', 'Grandfather', 'father'),
  relative('daughter', 'Daughter'),
  relative('grandson', 'Grandson', 'daughter'),
  relative('sister', 'Sister'),
  { id: 'legacy', displayName: 'Legacy', category: 'relative', kinshipLabel: ' Grandmother ' },
];

test('lays out known branches in their generation and keeps collateral relatives beside Me', () => {
  const { nodes, edges } = createFamilyGraph(family);
  const position = (id) => nodes.find((node) => node.id === id).position;
  const edge = (id) => edges.find((item) => item.id === `person:${id}`);
  const me = position('me');
  assert.ok(position('person:maternal-grandfather').y < position('person:mother').y);
  assert.ok(position('person:mother').y < me.y);
  assert.ok(position('person:daughter').y > me.y);
  assert.ok(position('person:grandson').y > position('person:daughter').y);
  assert.equal(position('person:sister').y, me.y);
  assert.equal(position('person:maternal-grandfather').x, position('person:mother').x);
  assert.notEqual(position('person:paternal-grandmother').x, position('person:paternal-grandfather').x);
  assert.equal(edge('maternal-grandfather').target, 'person:mother');
  assert.equal(edge('grandson').source, 'person:daughter');
  assert.equal(edge('legacy').target, 'me');
  assert.ok(edge('legacy').style.strokeDasharray);
});

test('round-trips branch assignments and rejects links to the wrong generation', () => {
  assert.deepEqual(parseBackup(serializeBackup(family)), family);
  assert.throws(() => parseBackup(serializeBackup([
    relative('grandson', 'Grandson', 'mother'),
    relative('mother', 'Mother'),
  ])), /invalid family branch/);
});
