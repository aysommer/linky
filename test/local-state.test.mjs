import assert from 'node:assert/strict';
import test from 'node:test';

import { parseBackup, serializeBackup } from '../src/data/relationship-backup.ts';
import { applySystemTheme } from '../src/theme/system-theme.ts';
import { layerForCategory } from '../src/features/relationships/relationships.ts';

test('persists a confirmed replacement and keeps it after a rejected import', async () => {
  const values = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  };
  const { useRelationshipStore } = await import('../src/data/relationship-store.ts?profile=1');
  const getState = useRelationshipStore.getState;
  getState().addPerson({ displayName: 'Existing', category: 'friend' });

  const replacement = [
    { id: 'imported', displayName: 'Alex', category: 'relative', kinshipLabel: 'Cousin' },
  ];
  getState().replacePeople(parseBackup(serializeBackup(replacement)));
  assert.deepEqual(getState().people, replacement);

  assert.throws(() => getState().replacePeople(parseBackup('{"version":99}')));
  assert.deepEqual(getState().people, replacement);

  const reopened = await import('../src/data/relationship-store.ts?profile=2');
  assert.deepEqual(reopened.useRelationshipStore.getState().people, replacement);
});

test('applies system theme on launch and responds to live changes', () => {
  const classes = new Set();
  const preference = new EventTarget();
  preference.matches = true;
  globalThis.window = {
    matchMedia: (query) => {
      assert.equal(query, '(prefers-color-scheme: dark)');
      return preference;
    },
  };
  globalThis.document = {
    documentElement: {
      classList: {
        toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
      },
    },
  };

  const stop = applySystemTheme();
  assert.deepEqual([...classes], ['dark']);
  preference.matches = false;
  preference.dispatchEvent(new Event('change'));
  assert.deepEqual([...classes], ['light']);
  stop();
  preference.matches = true;
  preference.dispatchEvent(new Event('change'));
  assert.deepEqual([...classes], ['light']);
});

test('keeps only one assigned father and mother and allows multiple grandparents', async () => {
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} } };
  const { useRelationshipStore } = await import('../src/data/relationship-store.ts?profile=3');
  const { addPerson, updatePerson, replacePeople } = useRelationshipStore.getState();
  replacePeople([{ id: 'legacy', displayName: 'Alex', category: 'relative', kinshipLabel: 'Father' }]);
  addPerson({ displayName: 'Other', category: 'relative', kinshipType: 'Father' });
  assert.equal(useRelationshipStore.getState().people.length, 1);

  updatePerson('legacy', { displayName: 'Alex', category: 'relative', kinshipType: 'Father' });
  addPerson({ displayName: 'Jo', category: 'relative', kinshipType: 'Mother' });
  addPerson({ displayName: 'Other', category: 'relative', kinshipType: 'Mother' });
  addPerson({ displayName: 'Lee', category: 'relative', kinshipType: 'Grandmother' });
  addPerson({ displayName: 'Sam', category: 'relative', kinshipType: 'Grandmother' });
  assert.deepEqual(useRelationshipStore.getState().people.map(({ kinshipType }) => kinshipType),
    ['Father', 'Mother', 'Grandmother', 'Grandmother']);
});

test('places relatives on a separate layer from friends and acquaintances', () => {
  assert.equal(layerForCategory('relative'), 'family');
  assert.equal(layerForCategory('friend'), 'social');
  assert.equal(layerForCategory('acquaintance'), 'social');
});
