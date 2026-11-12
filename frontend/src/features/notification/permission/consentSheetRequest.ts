// 신청 기록 등록 성공 → 신청 관리 탭으로 돌아가는 사이에 「동의 시트를 띄워 달라」를 넘긴다.
// 앱 메모리에만 둔다. 주소 매개변수로 넘기면 웹 새로고침 때 다시 뜰 수 있다.

let isConsentSheetPending = false;

export function setIsConsentSheetPending(value: boolean): void {
  isConsentSheetPending = value;
}

export function getIsConsentSheetPending(): boolean {
  return isConsentSheetPending;
}
