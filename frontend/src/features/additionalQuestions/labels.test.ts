import { getSheetEyebrow, getVisibleReason } from './labels';

describe('추가 질문 시트 문구', () => {
  it('머리말은 여러 질문일 때 순서만 보인다', () => {
    expect(getSheetEyebrow(3, 10)).toBe('4 / 10');
    expect(getSheetEyebrow(0, 1)).toBeNull();
  });

  it('서버 기본 이유 문구는 보이지 않는다', () => {
    expect(getVisibleReason('판정 조건을 확인할 때 사용해요.')).toBeNull();
    expect(getVisibleReason('무주택 여부를 확인할 때 사용해요.')).toBeNull();
  });

  it('답하는 방법을 알려 주는 문구는 남긴다', () => {
    expect(getVisibleReason('두 분이면 합쳐서 적어 주세요.')).toBe('두 분이면 합쳐서 적어 주세요.');
  });
});
