// 웹 빌드용 저장소. SecureStore가 웹을 지원하지 않아 localStorage에 둔다(팀 내부 확인용 웹).
// 앱과 같이 실패하면 오류를 던진다. 사생활 보호 모드 등에서 localStorage가 막히면 여기서 오류가 난다.

export async function getStoredValue(key: string): Promise<string | null> {
  return window.localStorage.getItem(key);
}

export async function setStoredValue(key: string, value: string): Promise<void> {
  window.localStorage.setItem(key, value);
}

export async function deleteStoredValue(key: string): Promise<void> {
  window.localStorage.removeItem(key);
}
