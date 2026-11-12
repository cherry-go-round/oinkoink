// 근거 화면이 쓰는 데이터 타입. 모양은 docs/api/notice-analysis-api.md의 A7·A8(11장)·A9(12장)를 따른다.
// 응답 모양이 바뀌면 이 파일만 바꾸고, 화면 컴포넌트는 이 파일의 타입만 바라보게 유지한다.

import type { DateKey } from '@/utils/date';

/** 조건 판정 결과(명세 14장). 시트 머리의 배지가 된다. */
export type ConditionResult = 'MET' | 'NOT_MET' | 'NEEDS_INPUT' | 'NEEDS_REVIEW' | 'NOT_APPLICABLE';

/** 쪽 왼쪽 위 기준 0~1 비율 좌표 [x0, y0, x1, y1]. */
export type EvidenceBox = readonly [number, number, number, number];

/** 문서 종류. 추출 코드 `DocumentKind`와 같다(명세 A7 / A8 공통 Response). 화면 이름은 FE가 붙인다. */
export type DocumentKind =
  'NOTICE' | 'APPENDIX' | 'QNA' | 'CHANGE_NOTE' | 'HOUSE_LIST' | 'FORM' | 'OTHER';

export interface EvidenceDocument {
  fileId: string;
  categoryLabel: string | null; // 기관이 붙인 분류 라벨 원문. 예: '공고문(PDF)'. 없을 수 있다
  fileName: string;
  kind: DocumentKind;
  format: 'PDF' | 'HWP' | 'HWPX' | 'XLS' | 'XLSX' | 'ZIP' | 'OTHER';
}

/**
 * 근거 위치. 정확도(precision)에 따라 모양이 다르다. 위치를 모르면 EvidenceItem.location이 null이다.
 * BE(-301)는 추출 위치에 값이 없으면 칸을 null로 준다(쪽 번호·표 상자·행 번호·시트 이름).
 */
export type EvidenceLocation =
  | { precision: 'COORDS'; pageIndex: number | null; highlights: readonly EvidenceBox[] }
  | {
      precision: 'TABLE_ROW';
      pageIndex: number | null;
      table: {
        tableIndex: number | null; // 1부터
        rowIndex: number | null; // 1부터, 머리글 행 포함
        box: EvidenceBox | null;
        boxSource: 'WORDS' | 'TABLE' | null; // WORDS: 행 상자, TABLE: 행을 못 맞춰 표 전체 상자
      };
    }
  | { precision: 'PAGE'; pageIndex: number | null }
  | {
      precision: 'SHEET_ROW';
      // rowText: "머리글: 값; 머리글: 값"
      sheet: { sheetName: string | null; rowIndex: number | null; rowText: string };
    };

export interface EvidenceItem {
  evidenceId: string;
  role: 'BODY' | 'ANNEX' | 'FOOTNOTE';
  document: EvidenceDocument;
  pageLabel: string | null; // 인쇄 쪽 번호. 없으면 pageIndex + 1. 2-up이면 '22-23'
  sectionLabel: string | null;
  quote: string; // 원문 인용 그대로
  location: EvidenceLocation | null;
  openAction: 'PDF_VIEWER' | 'DOWNLOAD' | 'EXTERNAL_LINK';
  /**
   * 명세에 없는 칸(mock만 채운다). 실데이터에는 없어서 조항 상자만 칠한다.
   * 조항 상자 안에서 이 문구를 찾으면 문구만 줄 단위로 칠한다.
   */
  focusText?: string;
  /**
   * 명세에 없는 칸(mock만 채운다). Q&A처럼 위치를 모르는 근거를 원문 뷰어로 열 때,
   * 공고문에서 그 근거를 가리키는 문장(예: "… Q&A Ⅰ-1 참조")을 칠하려고 둔다.
   */
  referenceLocation?: { pageIndex: number; box: EvidenceBox; focusText: string };
}

/** A7·A8 응답. */
export interface EvidenceList {
  noticeDate: DateKey | null; // 공고일을 모르면 null
  isPreviousNotice: boolean;
  items: EvidenceItem[];
  /** 명세에 없는 칸(mock만 채운다). 근거가 여러 개일 때 시트 위 안내 */
  summary?: { title: string; description: string };
}

/**
 * A7 대상(내 판정 근거)과 A8 대상(공고 근거, TRACK·SELECTION_METHOD·RENT_CONDITION·CONVERSION_RULE·
 * DOCUMENT_REQUIREMENT·DUPLICATE_RESTRICTION). DOCUMENT_REQUIREMENT는 서류 체크의 서류 요건이다(-334).
 * DUPLICATE_RESTRICTION은 중복신청 제한 조항이며 subjectId는 B14·B15 restrictionId, 공고는 sourceNoticeId다(-333).
 */
export type EvidenceSubjectType =
  | 'CONDITION'
  | 'POST_APPLY_CONDITION'
  | 'RANK'
  | 'POINTS_ITEM'
  | 'TRACK'
  | 'SELECTION_METHOD'
  | 'RENT_CONDITION'
  | 'CONVERSION_RULE'
  | 'DOCUMENT_REQUIREMENT'
  | 'DUPLICATE_RESTRICTION';

/** A8(공고 근거)으로 부르는 대상. 나머지는 A7(내 판정 근거). */
export const NOTICE_EVIDENCE_SUBJECT_TYPES: readonly EvidenceSubjectType[] = [
  'TRACK',
  'SELECTION_METHOD',
  'RENT_CONDITION',
  'CONVERSION_RULE',
  'DOCUMENT_REQUIREMENT',
  'DUPLICATE_RESTRICTION',
];

/**
 * 근거를 볼 자리. 공고 상세에서 누른 조건·순위·가점 항목·신청 구분이 만든다.
 * 시트 머리(title·result)는 A7·A8이 주지 않아서 누른 자리의 판정 데이터로 FE가 만든다.
 */
export interface EvidenceTarget {
  subjectType: EvidenceSubjectType;
  subjectId: string | null; // RANK면 null(명세 9장: 생략)
  title: string; // '신청자 무주택'
  result: ConditionResult | null;
}

/** 근거 조회에 필요한 값까지 붙인 근거 대상. A7은 assessmentId, A8은 noticeId로 부른다. */
export interface EvidenceSubject extends EvidenceTarget {
  assessmentId: string | null;
  noticeId: string | null;
}
