import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { parseBackup, serializeBackup } from '../src/data/relationship-backup.ts';
import { createRelationshipGraph } from '../src/features/graph/relationship-graph.ts';

const people = [
  { id: 'one', displayName: 'Alex', category: 'relative', kinshipLabel: 'Cousin' },
  { id: 'two', displayName: 'Sam', category: 'friend' },
  { id: 'three', displayName: 'Taylor', category: 'acquaintance' },
];

test('round-trips an entire graph and an empty graph', () => {
  const restored = parseBackup(serializeBackup(people));

  assert.deepEqual(restored, people);
  assert.deepEqual(createRelationshipGraph(restored), createRelationshipGraph(people));
  assert.deepEqual(parseBackup(serializeBackup([])), []);
});

test('rejects malformed or unsupported backups with actionable errors', () => {
  assert.throws(() => parseBackup('{'), /valid JSON/);
  assert.throws(() => parseBackup('{}'), /missing its version/);
  assert.throws(() => parseBackup('{"version":99,"people":[]}'), /unsupported/);
  assert.throws(() => parseBackup('{"version":1,"people":{}}'), /people array/);
});

test('rejects duplicate IDs, invalid required fields, and invalid kinship labels', () => {
  assert.throws(() => parseBackup(serializeBackup([people[0], people[0]])), /duplicate ID/);
  assert.throws(() => parseBackup(serializeBackup([{ ...people[0], id: '' }])), /ID and display name/);
  assert.throws(() => parseBackup(serializeBackup([{ ...people[0], displayName: ' ' }])), /ID and display name/);
  assert.throws(() => parseBackup(serializeBackup([{ ...people[0], category: 'other' }])), /must be a relative/);
  assert.throws(() => parseBackup(serializeBackup([{ ...people[0], kinshipLabel: 1 }])), /invalid kinship/);
  assert.throws(() => parseBackup(serializeBackup([{ ...people[1], kinshipLabel: 'Cousin' }])), /Only relatives/);
});

test('preserves new fields and keeps earlier free-form kinship labels', () => {
  const current = [
    { ...people[0], kinshipType: 'Grandmother' },
    { ...people[1], meetingYear: 2005 },
    { ...people[2], meetingYear: 2020 },
  ];

  assert.deepEqual(parseBackup(serializeBackup(current)), current);
  assert.deepEqual(parseBackup(JSON.stringify({ version: 1, people })), people);
  assert.throws(() => parseBackup(serializeBackup([{ ...people[1], meetingYear: 900 }])), /invalid meeting year/);
  assert.throws(() => parseBackup(serializeBackup([
    { ...people[0], kinshipType: 'Father' },
    { ...people[0], id: 'four', kinshipType: 'Father' },
  ])), /more than one father/);
});

test('reads the fixtures shared with WinUI and preserves their version 3 payloads', () => {
  for (const version of [1, 2, 3]) {
    const file = new URL(`../../../shared/contracts/backup/fixtures/v${version}.json`, import.meta.url);
    const input = readFileSync(file, 'utf8');
    assert.deepEqual(JSON.parse(serializeBackup(parseBackup(input))), {
      version: 3,
      people: JSON.parse(input).people,
    });
  }
});
