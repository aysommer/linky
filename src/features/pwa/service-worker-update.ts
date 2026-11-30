function waitForInstallation(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve, reject) => {
    function handleStateChange() {
      if (worker.state === 'parsed' || worker.state === 'installing') return;
      worker.removeEventListener('statechange', handleStateChange);
      if (worker.state === 'redundant') {
        reject(new Error('The service worker failed to install.'));
      } else {
        resolve();
      }
    }

    worker.addEventListener('statechange', handleStateChange);
    handleStateChange();
  });
}

export async function checkForUpdate(registration: ServiceWorkerRegistration): Promise<boolean> {
  if (registration.waiting) return true;
  await registration.update();
  if (registration.installing) await waitForInstallation(registration.installing);
  return registration.waiting !== null;
}

export function activateUpdate(
  worker: ServiceWorker,
  serviceWorkers: ServiceWorkerContainer,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      finish(new Error('The updated service worker did not take control.'));
    }, 15_000);

    function finish(error?: Error) {
      clearTimeout(timeout);
      serviceWorkers.removeEventListener('controllerchange', onControllerChange);
      worker.removeEventListener('statechange', onWorkerStateChange);
      if (error) reject(error);
      else resolve();
    }

    function onControllerChange() {
      if (serviceWorkers.controller === worker) finish();
    }

    function onWorkerStateChange() {
      if (worker.state === 'redundant') finish(new Error('The update is no longer available.'));
    }

    serviceWorkers.addEventListener('controllerchange', onControllerChange);
    worker.addEventListener('statechange', onWorkerStateChange);
    if (serviceWorkers.controller === worker) {
      finish();
      return;
    }
    try {
      worker.postMessage({ type: 'SKIP_WAITING' });
      onWorkerStateChange();
    } catch (error) {
      finish(error instanceof Error ? error : new Error('The update could not be activated.'));
    }
  });
}
