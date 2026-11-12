// 웹 앱은 푸시를 받지 않아 등록하지 않는다.

export async function registerPushDevice(): Promise<boolean> {
  return false;
}
