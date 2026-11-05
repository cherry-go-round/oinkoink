// 웹 빌드용 저장소. SecureStore가 웹을 지원하지 않아 localStorage에 둔다(팀 내부 확인용 웹).
// 사생활 보호 모드 등에서 localStorage가 막히면 저장 없이 동작한다(새로고침하면 로그아웃).

export async function getStoredValue(key: string): Promise<string | null> {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setStoredValue(key: string, value: string): Promise<void> {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 저장하지 못해도 이번 실행 동안은 메모리 토큰으로 동작한다.
  }
}

export async function deleteStoredValue(key: string): Promise<void> {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // 지울 수 없으면 이미 저장도 못 한 상태다.
  }
}
