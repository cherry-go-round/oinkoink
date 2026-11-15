// 물색형 할 일 체크(S15P31A303-804). 주택 물색 → 권리분석 → 계약을 체크리스트로 보이고,
// 체크한 것을 기기에 저장한다.
//
// 서버에 올리지 않는 이유: B17은 「저장하지 않고 조회할 때마다 계산한다」이고,
// 명세의 「공고 할 일 완료 체크 저장(PROCEDURE)」은 담당 티켓이 아직 미정이다.
// API가 생기면 읽기·쓰기 두 함수만 갈아 끼운다.

import { getStoredValue, setStoredValue } from '@/storage/deviceStorage';

/** SecureStore 키. 영문·숫자·`.`·`-`·`_`만 쓸 수 있다. */
export function getChecklistStorageKey(applicationId: string): string {
  return `task.check.${applicationId}`;
}

/** 저장한 글자 → 체크한 할 일 키 목록. 값이 없거나 깨졌으면 빈 목록이다. */
export function parseChecklist(raw: string | null): string[] {
  if (raw === null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

/** 한 할 일의 체크를 뒤집는다. 순서는 건드리지 않고 켜면 뒤에 붙인다. */
export function toggleChecklist(checked: readonly string[], taskKey: string): string[] {
  return checked.includes(taskKey)
    ? checked.filter((key) => key !== taskKey)
    : [...checked, taskKey];
}

/** 기기에서 읽는다. 읽지 못하면 체크가 없는 것으로 본다(화면은 그대로 보인다). */
export async function readChecklist(applicationId: string): Promise<string[]> {
  try {
    return parseChecklist(await getStoredValue(getChecklistStorageKey(applicationId)));
  } catch {
    return [];
  }
}

/** 기기에 쓴다. 실패는 부르는 쪽이 다룬다. */
export function writeChecklist(applicationId: string, checked: readonly string[]): Promise<void> {
  return setStoredValue(getChecklistStorageKey(applicationId), JSON.stringify(checked));
}
