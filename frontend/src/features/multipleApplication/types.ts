// 중복신청 안내(B1 `multipleApplicationNotice`·B14·B15) 응답 타입. 이름·코드는 명세(`docs/api/notice-analysis-api.md`)를 따른다.
// BE는 판단(꼬리표·문형 코드·값)만 내리고 문장은 FE가 화면 문맥에 맞게 만든다(ADR 0013).

/** 꼬리표. 지금 신청 불가 → 앞으로 영향 → 상태 확인 순으로 온다. */
export type MultipleApplicationLabel = 'CURRENT_RESTRICTION' | 'FUTURE_IMPACT' | 'STATUS_CHECK';

/** 제한이 풀리는 시점의 기준. STATUS_END는 계약 또는 예비자 지위 종료. */
export type MultipleApplicationReleaseEvent =
  'ANNOUNCEMENT' | 'DOC_SUBMIT_END' | 'STATUS_END' | 'APPLICATION_RECORD_END';

/**
 * 안내 한 건(B14·B15 `items[]`, B1 `multipleApplicationNotice`).
 * 문형 코드·제한 코드는 앞으로 늘어날 수 있어 string으로 받고, 모르는 값이면 그 줄만 숨긴다.
 */
export interface MultipleApplicationNotice {
  applicationId: string;
  /** 근거 조항 id. A8 `DUPLICATE_RESTRICTION`의 subjectId */
  restrictionId: string;
  /** DOC_SUBMITTED·RESERVE_HOLD·SAME_NOTICE_DATE·RESERVE_REPLACED·MOVE_IN_CLEAR */
  restrictionCode: string;
  label: MultipleApplicationLabel;
  wording: string;
  /** 근거 조항이 있는 공고. A8을 이 공고로 부른다 */
  sourceNoticeId: string;
  sourceNoticeName: string;
  releaseEvent: MultipleApplicationReleaseEvent;
  /** 확정된 해제 날짜(YYYY-MM-DD). 미정·개별 안내면 null */
  releaseDate: string | null;
  regionCheckRequired: boolean;
  /** 비교 범위 공급유형 표시명. 카드의 범위 줄에만 쓴다 */
  sameTypeNames: string[];
  // 아래는 기록 간 대조 안내(SAME_NOTICE_DATE·RESERVE_REPLACED·MOVE_IN_CLEAR)에만 온다.
  counterpartNoticeId?: string | null;
  counterpartNoticeName?: string | null;
  counterpartStatus?: string | null;
  recordNoticeId?: string | null;
  recordNoticeName?: string | null;
  recordStatus?: string | null;
  recordNoticeDate?: string | null;
  affectedNoticeId?: string | null;
  affectedNoticeName?: string | null;
}

/** B14·B15 응답. totalCount는 자르지 않은 전체 안내 수. */
export interface MultipleApplicationNoticesResponse {
  totalCount: number;
  items: MultipleApplicationNotice[];
}

/** 문장을 놓는 자리. 02는 지금 보는 공고, 카드는 그 신청 기록이 주어다. */
export type MultipleApplicationNoticePlace = 'notice' | 'card';

/**
 * 문장 아래 버튼. 모두 신청 관리 진행 중 탭으로 간다(07-6은 -821에서 없앴다). STATUS는 상태를 모를 때 등록,
 * CHECK는 이미 등록한 상태(예비 등)가 바뀌었을 수 있을 때 확인이다(-555).
 */
export type MultipleApplicationNoticeAction = 'STATUS' | 'RESULT' | 'CHECK' | null;

/** 화면에 그릴 한 줄. */
export interface MultipleApplicationNoticeLine {
  key: string;
  applicationId: string;
  label: MultipleApplicationLabel;
  labelText: string;
  message: string;
  /** 카드의 범위 줄. 02와 빈 범위면 null */
  scopeText: string | null;
  action: MultipleApplicationNoticeAction;
  restrictionId: string;
  sourceNoticeId: string;
}
