import { useEffect, useRef, useState } from 'react';

import { activateUpdate, checkForUpdate } from './service-worker-update';

type UpdateStatus =
  | 'initializing'
  | 'unavailable'
  | 'idle'
  | 'checking'
  | 'current'
  | 'available'
  | 'applying'
  | 'error';

export function usePwaUpdate() {
  const [status, setStatus] = useState<UpdateStatus>('initializing');
  const registration = useRef<ServiceWorkerRegistration | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (import.meta.env.MODE === 'macos' || !import.meta.env.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) {
      setStatus('unavailable');
      return;
    }

    let disposed = false;
    let cleanup = () => {};

    async function register() {
      try {
        const current = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
        if (disposed) return;
        registration.current = current;

        let installing: ServiceWorker | null = null;
        function announceWaiting() {
          if (current.waiting && !busy.current) setStatus('available');
        }

        function watchInstallation() {
          installing?.removeEventListener('statechange', announceWaiting);
          installing = current.installing;
          installing?.addEventListener('statechange', announceWaiting);
          announceWaiting();
        }

        setStatus(current.waiting ? 'available' : 'idle');
        current.addEventListener('updatefound', watchInstallation);
        navigator.serviceWorker.addEventListener('controllerchange', announceWaiting);
        watchInstallation();

        cleanup = () => {
          current.removeEventListener('updatefound', watchInstallation);
          navigator.serviceWorker.removeEventListener('controllerchange', announceWaiting);
          installing?.removeEventListener('statechange', announceWaiting);
          registration.current = null;
        };
      } catch {
        if (!disposed) setStatus('unavailable');
      }
    }

    void register();
    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  async function check() {
    const current = registration.current;
    if (!current || busy.current) return;
    busy.current = true;
    setStatus('checking');
    try {
      setStatus(await checkForUpdate(current) ? 'available' : 'current');
    } catch {
      setStatus(current.waiting ? 'available' : 'error');
    } finally {
      busy.current = false;
    }
  }

  async function apply() {
    const current = registration.current;
    if (!current || busy.current) return;
    const worker = current.waiting;
    if (!worker) {
      window.location.reload();
      return;
    }

    busy.current = true;
    setStatus('applying');
    try {
      await activateUpdate(worker, navigator.serviceWorker);
      window.location.reload();
    } catch {
      setStatus('error');
    } finally {
      busy.current = false;
    }
  }

  return { status, check, apply };
}

export type PwaUpdate = ReturnType<typeof usePwaUpdate>;
