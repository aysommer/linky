import assert from 'node:assert/strict';
import test from 'node:test';

import { activateUpdate, checkForUpdate } from '../src/features/pwa/service-worker-update.ts';

class Worker extends EventTarget {
  state = 'installing';
  messages = [];

  changeState(state) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }

  postMessage(message) {
    this.messages.push(message);
  }
}

test('reuses a waiting update and reports when there is no newer version', async () => {
  const waiting = new Worker();
  const current = { waiting, installing: null, update: () => assert.fail('Unexpected update check') };
  assert.equal(await checkForUpdate(current), true);

  const upToDate = { waiting: null, installing: null, update: async () => {} };
  assert.equal(await checkForUpdate(upToDate), false);
});

test('awaits download completion before making the update available', async () => {
  const installing = new Worker();
  const registration = { waiting: null, installing, update: async () => {} };
  const checking = checkForUpdate(registration);
  await Promise.resolve();
  registration.waiting = installing;
  registration.installing = null;
  installing.changeState('installed');
  assert.equal(await checking, true);
});

test('reports an unsuccessful download instead of claiming there is no update', async () => {
  const installing = new Worker();
  const registration = { waiting: null, installing, update: async () => {} };
  const checking = checkForUpdate(registration);
  await Promise.resolve();
  installing.changeState('redundant');
  await assert.rejects(checking, /failed to install/);
});

test('requests activation and waits for the selected worker to control the page', async () => {
  const worker = new Worker();
  worker.state = 'installed';
  const container = new EventTarget();
  container.controller = null;
  let completed = false;
  const activation = activateUpdate(worker, container).then(() => { completed = true; });

  assert.deepEqual(worker.messages, [{ type: 'SKIP_WAITING' }]);
  container.dispatchEvent(new Event('controllerchange'));
  await Promise.resolve();
  assert.equal(completed, false);

  container.controller = worker;
  container.dispatchEvent(new Event('controllerchange'));
  await activation;
  assert.equal(completed, true);
});

test('rejects activation if the selected update becomes redundant', async () => {
  const worker = new Worker();
  const container = new EventTarget();
  const activation = activateUpdate(worker, container);
  worker.changeState('redundant');
  await assert.rejects(activation, /no longer available/);
});
