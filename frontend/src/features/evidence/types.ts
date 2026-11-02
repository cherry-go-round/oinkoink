// 근거 화면이 쓰는 데이터 타입. 지금은 mocks.ts가 채운다.
// 모양은 Notion "FE-BE API 명세서(10/30)" v0.3의 A7·A8 응답(11절)을 따른다.
// API가 확정되면 이 파일만 응답에 맞춰 바꾸고, 화면 컴포넌트는 이 파일의 타입만 바라보게 유지한다.

import type { DateKey } from '@/utils/date';

/** 조건 판정 결과(명세서 13절). 시트 머리의 배지가 된다. */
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

/** 근거 위치. 정확도(precision)에 따라 모양이 다르다. 위치를 모르면 EvidenceItem.location이 null이다. */
export type EvidenceLocation =
  | { precision: 'COORDS'; pageIndex: number; highlights: readonly EvidenceBox[] }
  | {
      precision: 'TABLE_ROW';
      pageIndex: number;
      table: {
        tableIndex: number; // 1부터
        rowIndex: number; // 1부터, 머리글 행 포함
        box: EvidenceBox;
        boxSource: 'WORDS' | 'TABLE'; // WORDS: 행 상자, TABLE: 행을 못 맞춰 표 전체 상자
      };
    }
  | { precision: 'PAGE'; pageIndex: number }
  | {
      precision: 'SHEET_ROW';
      sheet: { sheetName: string; rowIndex: number; rowText: string }; // rowText: "머리글: 값; 머리글: 값"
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
   * 명세서 v0.3에 없는 칸(BE와 맞춰야 함). Q&A처럼 위치를 모르는 근거를 원문 뷰어로 열 때,
   * 공고문에서 그 근거를 가리키는 문장(예: "… Q&A Ⅰ-1 참조")을 칠하려고 둔다.
   */
  referenceLocation?: { pageIndex: number; box: EvidenceBox; focusText: string };
}

/** A7·A8 응답. */
export interface EvidenceList {
  noticeDate: DateKey;
  isPreviousNotice: boolean;
  items: EvidenceItem[];
}

export type EvidenceSubjectType =
  'CONDITION' | 'POST_APPLY_CONDITION' | 'RANK' | 'POINTS_ITEM' | 'TRACK' | 'SELECTION_METHOD';

/**
 * 근거를 보는 대상(조건·순위·가점 항목 등)과 그 근거. 시트 머리에 쓰는 글자는 표시용 문자열로 받는다.
 * 판정 재료(A3 comparison)로 문장을 만드는 일은 조건별 판정 화면(4.5) 범위다.
 */
export interface EvidenceSubject {
  subjectType: EvidenceSubjectType;
  subjectId: string;
  assessmentId: string | null; // A8(공고 근거)이면 null
  title: string; // '신청자 무주택'
  result: ConditionResult | null;
  /** 근거가 여러 개일 때 시트 위 안내 */
  summary: { title: string; description: string } | null;
  /** 칠할 문구. 조항 상자 안에서 찾으면 문구만 칠한다 */
  focusTexts: Record<string, string>; // evidenceId → 문구
  evidence: EvidenceList;
}
