export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.fullscreenElement);
}

export async function enterFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (document.fullscreenElement) return;
  const el = document.documentElement;
  if (typeof el.requestFullscreen === 'function') {
    try {
      await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
    } catch {
      // Some browsers (e.g. iOS Safari or blocked permissions) disallow fullscreen
    }
  }
}

export async function toggleFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return false;
    }
    await enterFullscreen();
    return Boolean(document.fullscreenElement);
  } catch {
    return Boolean(document.fullscreenElement);
  }
}
