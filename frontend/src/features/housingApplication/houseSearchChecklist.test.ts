import { getChecklistStorageKey, parseChecklist, toggleChecklist } from './houseSearchChecklist';

describe('물색형 할 일 체크 저장', () => {
  test('기록마다 키가 다르다', () => {
    expect(getChecklistStorageKey('mock-record-2')).toBe('task.check.mock-record-2');
  });

  test('저장한 목록을 읽는다', () => {
    expect(parseChecklist('["NOTICE:house-search","NOTICE:contract"]')).toEqual([
      'NOTICE:house-search',
      'NOTICE:contract',
    ]);
  });

  test('값이 없거나 깨졌으면 체크가 없는 것으로 본다', () => {
    expect(parseChecklist(null)).toEqual([]);
    expect(parseChecklist('{')).toEqual([]);
    expect(parseChecklist('"문자열"')).toEqual([]);
    expect(parseChecklist('[1, "NOTICE:a", null]')).toEqual(['NOTICE:a']);
  });

  test('체크를 켜면 뒤에 붙이고 끄면 뺀다', () => {
    expect(toggleChecklist([], 'a')).toEqual(['a']);
    expect(toggleChecklist(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleChecklist(['a', 'b'], 'a')).toEqual(['b']);
  });

  test('원래 목록을 바꾸지 않는다', () => {
    const checked = ['a'];
    toggleChecklist(checked, 'b');
    expect(checked).toEqual(['a']);
  });
});
