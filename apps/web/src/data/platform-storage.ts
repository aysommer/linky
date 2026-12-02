type NativeRequest =
  | { action: 'set'; key: string; value: string | null; silent?: boolean }
  | { action: 'openBackup' }
  | { action: 'saveBackup'; contents: string };

type NativeWindow = Window & {
  linkyDesktop?: { values: Record<string, string>; version: string; recovery: boolean };
  webkit?: { messageHandlers?: { linkyDesktop?: { postMessage: (request: NativeRequest) => Promise<unknown> } } };
};

function desktopWindow(): NativeWindow | undefined {
  return typeof window === 'undefined' ? undefined : window as NativeWindow;
}

export function desktopVersion(): string | undefined {
  return desktopWindow()?.linkyDesktop?.version;
}

async function request<T>(message: NativeRequest): Promise<T> {
  const handler = desktopWindow()?.webkit?.messageHandlers?.linkyDesktop;
  if (!handler) throw new Error('The Linky desktop bridge is unavailable.');
  return await handler.postMessage(message) as T;
}

export const platformStorage = {
  getItem(key: string): string | null {
    const current = desktopWindow();
    const desktop = current?.linkyDesktop;
    if (desktop && Object.hasOwn(desktop.values, key)) return desktop.values[key];
    if (desktop?.recovery) return null;
    try {
      const value = current?.localStorage.getItem(key) ?? null;
      if (desktop && value !== null) platformStorage.setItem(key, value);
      return value;
    } catch {
      return null;
    }
  },

  setItem(key: string, value: string): void {
    const desktop = desktopWindow()?.linkyDesktop;
    if (desktop) {
      if (desktop.values[key] === value) return;
      desktop.values[key] = value;
      // The desktop shell reports write errors and keeps the previous file.
      void request({ action: 'set', key, value }).catch(() => {
        if (desktop.values[key] === value) delete desktop.values[key];
      });
    } else {
      desktopWindow()?.localStorage.setItem(key, value);
    }
  },

  removeItem(key: string): void {
    const current = desktopWindow();
    if (current?.linkyDesktop) {
      delete current.linkyDesktop.values[key];
      void request({ action: 'set', key, value: null }).catch(() => {});
    } else {
      current?.localStorage.removeItem(key);
    }
  },
};

export async function commitDesktopValue(key: string, value: string): Promise<void> {
  const desktop = desktopWindow()?.linkyDesktop;
  if (!desktop) return;

  await request({ action: 'set', key, value, silent: true });
  desktop.values[key] = value;
  desktop.recovery = false;
}

export function openDesktopBackup() {
  return request<{ name: string; contents: string } | null>({ action: 'openBackup' });
}

export function saveDesktopBackup(contents: string) {
  return request<boolean>({ action: 'saveBackup', contents });
}
