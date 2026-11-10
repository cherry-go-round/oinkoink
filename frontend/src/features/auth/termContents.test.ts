import { formatTermEffectiveDate, TERM_CONTENTS, TERM_EFFECTIVE_DATES } from './termContents';
import type { TermContent } from './termContents';
import { TERMS } from './terms';

/** 요약·본문(표 포함)의 글자를 모두 이어 붙인다. */
function getTermText(content: TermContent): string {
  const blockTexts = content.blocks.flatMap((block) => {
    switch (block.type) {
      case 'heading':
      case 'paragraph':
        return [block.text];
      case 'list':
        return block.items;
      case 'table':
        return [...block.columns, ...block.rows.flat()];
    }
  });
  return [...content.summary, ...blockTexts].join('\n');
}

describe('약관 본문', () => {
  test.each(TERMS.map((term) => term.id))('가입 화면 약관 %s마다 요약과 본문이 있다', (termId) => {
    const content = TERM_CONTENTS[termId];
    expect(content.summary.length).toBeGreaterThan(0);
    expect(content.blocks.length).toBeGreaterThan(0);
  });

  test.each(TERMS.map((term) => term.id))(
    '%s에 초안의 [확인 필요] 표시가 남지 않았다',
    (termId) => {
      expect(getTermText(TERM_CONTENTS[termId])).not.toContain('확인 필요');
    },
  );

  test('개인정보 약관에 AWS 처리 위탁과 외부 AI 미전송이 있다', () => {
    const text = getTermText(TERM_CONTENTS.privacy);
    expect(text).toContain('Amazon Web Services, Inc. (AWS)');
    expect(text).toContain('서울 리전');
    expect(text).toContain('회원 정보는 외부 AI로 보내지 않습니다');
  });

  test('서비스 이용약관에 판정은 참고용이고 탈퇴는 운영 팀에 요청한다는 내용이 있다', () => {
    const text = getTermText(TERM_CONTENTS.service);
    expect(text).toContain('참고 정보이며, 법적 효력이 없습니다');
    expect(text).toContain('어디살까 팀에 탈퇴를 요청할 수 있습니다');
  });

  test('시행일은 BE TermType 버전과 같고 「연 월 일」로 보인다', () => {
    expect(TERM_EFFECTIVE_DATES).toEqual({
      service: '2026-11-01',
      privacy: '2026-11-10',
      sensitive: '2026-11-01',
    });
    expect(formatTermEffectiveDate(TERM_EFFECTIVE_DATES.privacy)).toBe('2026년 11월 10일');
  });

  test('개인정보 수집·이용에 출퇴근 장소와 TMAP 처리 위탁이 있다', () => {
    const text = getTermText(TERM_CONTENTS.privacy);
    expect(text).toContain('출퇴근 장소(선택)');
    expect(text).toContain('티맵모빌리티 주식회사');
    expect(text).toContain('좌표만 보내고');
    expect(text).toContain('주식회사 카카오');
    expect(text).toContain('단지에서 저장한 장소까지 대중교통 시간 안내');
    expect(getTermText(TERM_CONTENTS.service)).not.toContain('대중교통 시간 안내');
  });
});
