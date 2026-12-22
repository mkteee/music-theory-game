/**
 * Asks the browser not to clear the saved progress when space runs low. It may refuse, so nothing
 * relies on it. Only done in the installed app: there iOS decides silently, while in a normal
 * browser tab Firefox would show a permission prompt.
 */
export async function protectStorage(): Promise<void> {
  if (!window.matchMedia('(display-mode: standalone)').matches) return;
  try {
    if (!(await isStorageProtected())) await navigator.storage.persist();
  } catch {
    // Not supported: progress is still saved, just without the extra protection.
  }
}

export async function isStorageProtected(): Promise<boolean> {
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}
