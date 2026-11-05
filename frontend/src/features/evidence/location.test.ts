import {
  getEvidenceChoiceLabel,
  groupEvidenceItemsBySection,
  splitEvidenceQuote,
} from './location';
import type { EvidenceItem } from './types';

const TABLE_NOTICE = '표로 된 내용이에요. 공고문에서 확인해 주세요.';

function createItem(overrides: Partial<EvidenceItem> = {}): EvidenceItem {
  return {
    evidenceId: 'C-1',
    role: 'BODY',
    document: {
      fileId: 'DOC-1',
      categoryLabel: null,
      fileName: '공고문.pdf',
      kind: 'NOTICE',
      format: 'PDF',
    },
    pageLabel: '3',
    sectionLabel: '입주자격',
    quote: '원문',
    location: null,
    openAction: 'PDF_VIEWER',
    ...overrides,
  };
}

describe('splitEvidenceQuote', () => {
  it('HTML 표를 안내 문구로 바꾸고 앞뒤 문장을 둔다', () => {
    const quote = '표 앞 문장\n|  | <table><tr><td>칸</td></tr></table>\n표 뒤 문장';

    expect(splitEvidenceQuote(quote)).toEqual([
      { text: '표 앞 문장', isTable: false },
      { text: TABLE_NOTICE, isTable: true },
      { text: '표 뒤 문장', isTable: false },
    ]);
  });

  it('닫는 태그가 없는 HTML 표도 안내 문구로 바꾼다', () => {
    expect(splitEvidenceQuote('<table><tr><td>칸')).toEqual([
      { text: TABLE_NOTICE, isTable: true },
    ]);
  });

  it('세로줄이 섞인 표 행은 칸을 줄로 나눈다', () => {
    expect(splitEvidenceQuote('무주택: 세대구성원 | 주택을 소유하지 아니할 것')).toEqual([
      { text: '무주택: 세대구성원\n주택을 소유하지 아니할 것', isTable: false },
    ]);
  });

  it('마크다운 표는 지금처럼 안내 문구로 바꾼다', () => {
    expect(splitEvidenceQuote('| 칸 | 칸 |\n| 값 | 값 |')).toEqual([
      { text: TABLE_NOTICE, isTable: true },
    ]);
  });
});

describe('getEvidenceChoiceLabel', () => {
  it('공고문은 글자와 쪽만 보여 준다', () => {
    expect(getEvidenceChoiceLabel(createItem(), 0)).toBe('A · 3쪽');
  });

  it('다른 문서는 문서 이름을 함께 보여 준다', () => {
    const document = { ...createItem().document, kind: 'APPENDIX' as const };

    expect(getEvidenceChoiceLabel(createItem({ document }), 1)).toBe('B · 별표 3쪽');
  });

  it('쪽이 없는 공고문은 문서 이름을 보여 준다', () => {
    expect(getEvidenceChoiceLabel(createItem({ pageLabel: null }), 2)).toBe('C · 공고문');
  });

  it('7번째부터도 글자로 이어지고 Z를 넘으면 숫자가 된다', () => {
    expect(getEvidenceChoiceLabel(createItem(), 6)).toBe('G · 3쪽');
    expect(getEvidenceChoiceLabel(createItem(), 25)).toBe('Z · 3쪽');
    expect(getEvidenceChoiceLabel(createItem(), 26)).toBe('27 · 3쪽');
  });
});

describe('groupEvidenceItemsBySection', () => {
  it('이웃한 같은 절을 묶고 전체 순서를 지킨다', () => {
    const items = [
      createItem({ evidenceId: 'C-1', sectionLabel: '자격' }),
      createItem({ evidenceId: 'C-2', sectionLabel: '자격' }),
      createItem({ evidenceId: 'C-3', sectionLabel: '유의사항' }),
      createItem({ evidenceId: 'C-4', sectionLabel: '자격' }),
    ];

    const groups = groupEvidenceItemsBySection(items);

    expect(groups.map((group) => group.sectionLabel)).toEqual(['자격', '유의사항', '자격']);
    expect(groups[0].entries.map((entry) => entry.index)).toEqual([0, 1]);
    expect(groups[2].entries.map((entry) => entry.index)).toEqual([3]);
  });
});
