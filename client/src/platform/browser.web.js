/**
 * Web browser adapter for page title, SPA navigation, fullscreen, and keyboard shortcuts.
 */
const pathListeners = new Set();

export function normalizeRoutePath(pathname) {
  if (!pathname || pathname === '/') return '/';
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean;
}

export function setPageTitle(title) {
  if (typeof document !== 'undefined' && title) {
    document.title = title;
  }
}

export function getCurrentPath() {
  if (typeof window === 'undefined') return '/';
  return normalizeRoutePath(window.location.pathname);
}

export function navigateToPath(nextPath) {
  const target = normalizeRoutePath(nextPath);
  if (typeof window !== 'undefined' && getCurrentPath() !== target) {
    window.history.pushState({}, '', target);
  }
  for (const listener of pathListeners) {
    listener(target);
  }
}

export function subscribeToPath(listener) {
  pathListeners.add(listener);
  const onPopState = () => listener(getCurrentPath());
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', onPopState);
  }
  return () => {
    pathListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('popstate', onPopState);
    }
  };
}

export async function toggleElementFullscreen(targetRef) {
  if (typeof document === 'undefined') return;
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (targetRef?.current?.requestFullscreen) {
      await targetRef.current.requestFullscreen();
    }
  } catch {
    // Ignore fullscreen rejections
  }
}

export function subscribeFullscreenChange(listener) {
  if (typeof document === 'undefined') return () => {};
  const handler = () => listener(Boolean(document.fullscreenElement));
  document.addEventListener('fullscreenchange', handler);
  return () => document.removeEventListener('fullscreenchange', handler);
}

export function subscribeKeyboardShortcuts({
  onMute,
  onFullscreen,
  onTheater,
  onPlayPause,
  onVolumeStep,
}) {
  if (typeof window === 'undefined') return () => {};
  const handleKeyDown = (ev) => {
    const target = ev.target;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
      return;
    }
    const key = ev.key?.toLowerCase();
    if (key === 'm') {
      onMute?.();
    } else if (key === 'f') {
      onFullscreen?.();
    } else if (key === 't') {
      onTheater?.();
    } else if (key === ' ' || key === 'k') {
      ev.preventDefault();
      onPlayPause?.();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      onVolumeStep?.(0.1);
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      onVolumeStep?.(-0.1);
    }
  };
  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}
