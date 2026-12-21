export const HAS_LOGGED_IN_STORAGE_KEY = 'ttw_has_logged_in';

export function readHasLoggedInBefore(): boolean {
  try {
    return window.localStorage.getItem(HAS_LOGGED_IN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markHasLoggedInBefore(): void {
  try {
    window.localStorage.setItem(HAS_LOGGED_IN_STORAGE_KEY, 'true');
  } catch {
    return;
  }
}
