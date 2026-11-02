// 근거 화면 목 데이터. 제주 청년매입 공고(2026.10.02)의 실제 조항으로 만들었다.
// 조항 id·쪽·좌표·원문은 ai/tests/fixtures/extraction_samples/jeju-youth-purchase.json에서 가져왔다.
// 샘플에 없는 모양(쪽만·표 상자·엑셀 행·이전 공고)은 같은 공고로 만든 가짜 값이라 주석을 달았다.
// TODO: A7·A8·A9를 연결하면 이 파일과 assets/mock의 PDF를 지운다.

import type { EvidenceDocument, EvidenceItem, EvidenceList, EvidenceSubject } from './types';

const NOTICE_DATE = '2026-10-02';

const NOTICE_DOCUMENT: EvidenceDocument = {
  fileId: 'DOC-b40127b8ea0f0d07',
  categoryLabel: '공고문(PDF)',
  fileName:
    '20260930(제주지역본부-제주시)청년매입임대주택예비입주자모집공고문_MyMy서비스_260918(제주시-23호).pdf',
  kind: 'NOTICE',
  format: 'PDF',
};

// 가짜 값: 제주 공고의 주택목록은 샘플에 행이 없다.
const HOUSE_LIST_DOCUMENT: EvidenceDocument = {
  fileId: 'DOC-mock-house-list',
  categoryLabel: '주택목록',
  fileName: '주택목록_제주시.xlsx',
  kind: 'HOUSE_LIST',
  format: 'XLSX',
};

/** 원문 뷰어가 열 수 있는 예시 PDF. fileId → require()한 에셋. */
export const mockDocumentSources: Record<string, number> = {
  [NOTICE_DOCUMENT.fileId]: require('@/assets/mock/jeju-youth-purchase-notice.pdf'),
};

export const mockNoticeDocument = NOTICE_DOCUMENT;

const AGE_ITEM: EvidenceItem = {
  evidenceId: 'C-b40127b8-0026',
  role: 'BODY',
  document: NOTICE_DOCUMENT,
  pageLabel: '3',
  sectionLabel: '입주자격',
  quote: '① 19세 이상 39세 이하인 사람 (1986.10.03. ~ 2007.10.02. 출생자)',
  location: { precision: 'COORDS', pageIndex: 2, highlights: [[0.0831, 0.1652, 0.8495, 0.2242]] },
  openAction: 'PDF_VIEWER',
};

function listEvidence(items: EvidenceItem[], isPreviousNotice = false): EvidenceList {
  return { noticeDate: NOTICE_DATE, isPreviousNotice, items };
}

/** 근거 시트·원문 뷰어 예시. Figma 섹션 `520:548`의 프레임과 맞춘 순서다. */
export const mockEvidenceSubjects: EvidenceSubject[] = [
  {
    // `525:640` 원문 뷰어 · 청년 자격(근거 1개, 좌표)
    subjectType: 'CONDITION',
    subjectId: 'R-M08-03',
    assessmentId: 'eval-youth-mock',
    title: '연령 · 청년 신청 자격',
    result: 'MET',
    summary: null,
    focusTexts: {
      [AGE_ITEM.evidenceId]: '① 19세 이상 39세 이하인 사람 (1986.10.03. ~ 2007.10.02. 출생자)',
    },
    evidence: listEvidence([AGE_ITEM]),
  },
  {
    // `533:811` 근거 시트(근거 여러 개), `640:772` B 선택
    subjectType: 'CONDITION',
    subjectId: 'R-M08-01',
    assessmentId: 'eval-youth-mock',
    title: '신청자 무주택',
    result: 'MET',
    summary: {
      title: '본인과 부모의 주택 기준을 함께 확인해요.',
      description: '신청자 무주택 기준과 부모 관련 예외예요.',
    },
    focusTexts: {
      'C-b40127b8-0025': '공고일 현재 무주택자인 미혼 청년으로서 소득 및 자산 기준을 충족하는',
      'C-b40127b8-0027': '부모가 주택을 소유한 경우에도 신청 가능',
    },
    evidence: listEvidence([
      {
        evidenceId: 'C-b40127b8-0025',
        role: 'BODY',
        document: NOTICE_DOCUMENT,
        pageLabel: '3',
        sectionLabel: '입주자격',
        quote: '공고일 현재 무주택자인 미혼 청년으로서 소득 및 자산 기준을 충족하는',
        location: {
          precision: 'COORDS',
          pageIndex: 2,
          highlights: [[0.0726, 0.1452, 0.7419, 0.1633]],
        },
        openAction: 'PDF_VIEWER',
      },
      {
        evidenceId: 'C-b40127b8-0027',
        role: 'FOOTNOTE',
        document: NOTICE_DOCUMENT,
        pageLabel: '3',
        sectionLabel: '부모 주택 안내',
        quote: '부모가 주택을 소유한 경우에도 신청 가능',
        location: {
          precision: 'COORDS',
          pageIndex: 2,
          highlights: [[0.0721, 0.2319, 0.8291, 0.2862]],
        },
        openAction: 'PDF_VIEWER',
      },
    ]),
  },
  {
    // `533:602` 근거 시트(근거 확인하기 누름), `525:572` 원문 뷰어 · 문구 형광펜(근거 1/2)
    subjectType: 'CONDITION',
    subjectId: 'R-M08-10',
    assessmentId: 'eval-youth-mock',
    title: '소득',
    result: 'MET',
    summary: {
      title: '소득 기준과 산정 범위를 함께 확인해요.',
      description: '판정에 적용한 근거 2개예요.',
    },
    focusTexts: {
      'C-b40127b8-0031': '본인의 월평균소득이 전년도 도시근로자 1인 가구 월평균소득의 100% 이하',
      'mock-p4-income-formula': '소득 = 근로소득 + 사업소득 + 재산소득 + 기타소득',
    },
    evidence: listEvidence([
      {
        evidenceId: 'C-b40127b8-0031',
        role: 'BODY',
        document: NOTICE_DOCUMENT,
        pageLabel: '3',
        sectionLabel: '3순위 소득 기준',
        quote: '본인의 월평균소득이 전년도 도시근로자 1인 가구 월평균소득의 100% 이하',
        location: {
          precision: 'COORDS',
          pageIndex: 2,
          highlights: [[0.058, 0.6997, 0.944, 0.8734]],
        },
        openAction: 'PDF_VIEWER',
      },
      {
        // 가짜 값: 샘플에 없는 조항이라 PDF 4쪽에서 잰 글자 묶음 좌표를 썼다.
        evidenceId: 'mock-p4-income-formula',
        role: 'BODY',
        document: NOTICE_DOCUMENT,
        pageLabel: '4',
        sectionLabel: '소득 산정',
        quote: '소득 = 근로소득 + 사업소득 + 재산소득 + 기타소득',
        location: {
          precision: 'COORDS',
          pageIndex: 3,
          highlights: [[0.0756, 0.0957, 0.8043, 0.1314]],
        },
        openAction: 'PDF_VIEWER',
      },
    ]),
  },
  {
    // `525:674` 원문 뷰어 · 표 전체 강조. 행 좌표를 못 맞춘 경우(boxSource TABLE)라 표 상자 + 'N행'.
    subjectType: 'CONDITION',
    subjectId: 'R-M08-10-table',
    assessmentId: 'eval-youth-mock',
    title: '3순위 · 소득·자산 기준',
    result: 'MET',
    summary: null,
    focusTexts: {},
    evidence: listEvidence([
      {
        evidenceId: 'C-b40127b8-0031-row4',
        role: 'BODY',
        document: NOTICE_DOCUMENT,
        pageLabel: '3',
        sectionLabel: '소득·자산 기준표',
        quote: '소득: 월 4,576,036원 이하\n총자산: 25,100만 원 이하 · 자동차: 4,542만 원 이하',
        location: {
          precision: 'TABLE_ROW',
          pageIndex: 2,
          table: {
            tableIndex: 1,
            rowIndex: 4,
            box: [0.058, 0.6997, 0.944, 0.8734],
            boxSource: 'TABLE',
          },
        },
        openAction: 'PDF_VIEWER',
      },
    ]),
  },
  {
    // `533:1023` 원문 위치 미확인, `700:703` Q&A 근거 원문 뷰어
    subjectType: 'CONDITION',
    subjectId: 'R-M08-09-scope',
    assessmentId: 'eval-youth-mock',
    title: '부모의 범위 · 첨부 Q&A 참조',
    result: 'NEEDS_REVIEW',
    summary: null,
    focusTexts: {},
    evidence: listEvidence([
      {
        evidenceId: 'C-52279bd5-0005',
        role: 'ANNEX',
        document: NOTICE_DOCUMENT,
        pageLabel: '3',
        sectionLabel: '첨부 Q&A 참조 안내 (Q&A 파일 미제공)',
        quote:
          '입주자격 검증 시 부모의 범위는 입주자모집공고문에 함께 첨부된 Q&A Ⅰ-1 참조하시기 바랍니다.',
        location: null,
        openAction: 'PDF_VIEWER',
        referenceLocation: {
          pageIndex: 2,
          box: [0.0615, 0.8777, 0.9435, 0.933],
          focusText:
            '입주자격 검증 시 부모의 범위는 입주자모집공고문에 함께 첨부된 Q&A Ⅰ-1 참조하시기 바랍니다.',
        },
      },
    ]),
  },
  {
    // `525:752` 위치 단계 3 · 쪽만 알 때 → 쪽 + 원문 카드. 가짜 값: 같은 공고의 일정표 쪽.
    subjectType: 'CONDITION',
    subjectId: 'mock-page-only',
    assessmentId: 'eval-youth-mock',
    title: '서류 제출 기한 · 쪽만 아는 근거',
    result: 'NEEDS_INPUT',
    summary: null,
    focusTexts: {},
    evidence: listEvidence([
      {
        evidenceId: 'mock-p5-schedule',
        role: 'BODY',
        document: NOTICE_DOCUMENT,
        pageLabel: '5',
        sectionLabel: '공급일정',
        quote: '대상자 서류제출 10.27(화) ~ 10.28(수) (10:00~16:00)',
        location: { precision: 'PAGE', pageIndex: 4 },
        openAction: 'PDF_VIEWER',
      },
    ]),
  },
  {
    // `525:752` 위치 단계 5 · 엑셀 첨부 → 행 카드 + 내려받기. 가짜 값.
    subjectType: 'CONDITION',
    subjectId: 'mock-sheet-row',
    assessmentId: 'eval-youth-mock',
    title: '임대조건 · 엑셀 행 근거',
    result: null,
    summary: null,
    focusTexts: {},
    evidence: listEvidence([
      {
        evidenceId: 'mock-house-row-14',
        role: 'ANNEX',
        document: HOUSE_LIST_DOCUMENT,
        pageLabel: null,
        sectionLabel: null,
        quote: '단지: 제주 노형동 A; 전용면적: 26.5㎡; 보증금 / 월임대료: 100만 원 / 11만 원',
        location: {
          precision: 'SHEET_ROW',
          sheet: {
            sheetName: '공급주택',
            rowIndex: 14,
            rowText: '단지: 제주 노형동 A; 전용면적: 26.5㎡; 보증금 / 월임대료: 100만 원 / 11만 원',
          },
        },
        openAction: 'DOWNLOAD',
      },
    ]),
  },
  {
    // `525:752` 위치 단계 6 · 이전 버전 근거 → 이전 공고 PDF + '이전 공고 기준'. 가짜 값: 같은 PDF를 이전 판으로 본다.
    subjectType: 'CONDITION',
    subjectId: 'mock-previous-notice',
    assessmentId: 'eval-youth-previous-mock',
    title: '연령 · 이전 공고 기준',
    result: 'MET',
    summary: null,
    focusTexts: {
      [AGE_ITEM.evidenceId]: '① 19세 이상 39세 이하인 사람 (1986.10.03. ~ 2007.10.02. 출생자)',
    },
    evidence: { noticeDate: '2026-09-18', isPreviousNotice: true, items: [AGE_ITEM] },
  },
];

export function findMockEvidenceSubject(subjectId: string): EvidenceSubject | undefined {
  return mockEvidenceSubjects.find((subject) => subject.subjectId === subjectId);
}
