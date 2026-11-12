import { ADDITIONAL_FIELDS } from '@/features/profile/additionalFields';

import { canAnswerUnknown } from './unknownPolicy';

// 「잘 모르겠어요」를 두지 않는 질문(unknownPolicy.ts의 목록과 같다)
const NO_UNKNOWN_CODES = ['Q02-1', 'Q04-2', 'Q08-1', 'Q08-2'];

describe('「잘 모르겠어요」를 두지 않는 질문', () => {
  it('서버가 허용해도 목록에 있으면 숨긴다', () => {
    NO_UNKNOWN_CODES.forEach((code) => expect(canAnswerUnknown(code, true)).toBe(false));
    expect(canAnswerUnknown('Q17-2', true)).toBe(true);
  });

  it('서버가 허용하지 않으면 목록과 상관없이 숨긴다', () => {
    expect(canAnswerUnknown('Q17-2', false)).toBe(false);
  });

  it('목록의 질문은 모두 내 정보 표에 있다', () => {
    const codes = Object.values(ADDITIONAL_FIELDS).map((field) => field.questionCode);

    NO_UNKNOWN_CODES.forEach((code) => expect(codes).toContain(code));
  });
});
