const KEY = 'notification.consent-sheet-shown.v1';

export async function readConsentSheetShown(): Promise<boolean> {
  return window.localStorage.getItem(KEY) === 'true';
}

export async function writeConsentSheetShown(): Promise<void> {
  window.localStorage.setItem(KEY, 'true');
}
