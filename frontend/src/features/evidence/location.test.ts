import { getEvidenceOpenPlan } from './hooks/useEvidenceOpener';
import {
  getEvidenceChoiceLabel,
  getEvidenceSourceLabel,
  getViewerTarget,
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

describe('getEvidenceSourceLabel(-813)', () => {
  it('공고문은 파일 이름 없이 쪽과 절만 쓴다', () => {
    expect(getEvidenceSourceLabel(createItem())).toBe('3쪽 · 입주자격');
  });

  it('다른 파일은 파일 이름을 남긴다', () => {
    const document = { ...createItem().document, kind: 'APPENDIX' as const };
    expect(
      getEvidenceSourceLabel(createItem({ document, pageLabel: null, sectionLabel: '소득기준표' })),
    ).toBe('별표 · 소득기준표');
  });

  it('쪽을 모르는 공고문은 파일 이름을 쓴다', () => {
    expect(getEvidenceSourceLabel(createItem({ pageLabel: null }))).toBe('공고문 · 입주자격');
  });
});

describe('getViewerTarget(-813)', () => {
  it('표 전체가 해당 부분이어도 「N행」 이름표를 붙이지 않는다', () => {
    const target = getViewerTarget(
      createItem({
        location: {
          precision: 'TABLE_ROW',
          pageIndex: 2,
          table: { tableIndex: 1, box: [0.1, 0.5, 0.9, 0.7], boxSource: 'TABLE', rowIndex: 3 },
        },
      }),
    );
    expect(target.highlight).toEqual({
      pageIndex: 2,
      boxes: [[0.1, 0.5, 0.9, 0.7]],
      focusText: null,
    });
  });
});

describe('getViewerTarget · 위치 못 찾음(-813)', () => {
  it('참조 문장만 있으면 그 쪽으로만 옮기고 가리지 않는다', () => {
    const target = getViewerTarget(
      createItem({
        referenceLocation: { pageIndex: 2, box: [0.1, 0.2, 0.9, 0.3], focusText: '참조' },
      }),
    );
    expect(target).toEqual({ pageIndex: 2, highlight: null });
  });
});

describe('getEvidenceOpenPlan(-813)', () => {
  const sheetRowItem = createItem({
    document: { ...createItem().document, format: 'XLSX', kind: 'HOUSE_LIST' },
    openAction: 'DOWNLOAD',
  });

  it('공고문(PDF)에 있는 관련 내용은 공고문을 바로 연다', () => {
    const item = createItem();
    expect(getEvidenceOpenPlan([sheetRowItem, item])).toEqual({ kind: 'viewer', item });
  });

  it('관련 내용이 없거나 받지 못하면 공고문을 처음부터 연다', () => {
    expect(getEvidenceOpenPlan([])).toEqual({ kind: 'notice' });
    expect(getEvidenceOpenPlan(null)).toEqual({ kind: 'notice' });
  });

  it('앱에서 못 여는 파일의 근거만 있으면 근거 시트', () => {
    expect(getEvidenceOpenPlan([sheetRowItem])).toEqual({ kind: 'sheet' });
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
