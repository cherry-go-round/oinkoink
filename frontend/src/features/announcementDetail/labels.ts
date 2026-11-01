// 판정 코드를 화면 문구로 바꾼다. API는 코드만 주고 문장은 FE가 만든다(명세 v0.3).

import type {
  AnalysisResponse,
  AnalysisTrack,
  ApplicantType,
  BlockingCondition,
  Comparison,
  ComparisonValue,
  SupplyClass,
  TrackResult,
} from './types';

const APPLICANT_TYPE_LABELS: Record<ApplicantType, string> = {
  YOUTH: '청년',
  STUDENT: '대학생',
  JOB_SEEKER: '취업준비생',
  NEWLYWED: '신혼부부',
  SINGLE_PARENT: '한부모가족',
  ELDERLY: '고령자',
  GENERAL: '일반',
  OTHER: '기타',
};

const SUPPLY_CLASS_LABELS: Record<SupplyClass, string | null> = {
  PRIORITY: '우선공급',
  GENERAL: '일반공급',
  VULNERABLE: '취약계층',
  OTHER: null,
};

/** 경로 이름. '우선공급 · 청년'. 유형 코드가 OTHER면 원문 이름이 없어 '기타 유형'으로 쓴다. */
export function getTrackName(track: AnalysisTrack): string {
  if (track.applicantType === 'OTHER') {
    return '기타 유형';
  }
  const supplyLabel = SUPPLY_CLASS_LABELS[track.supplyClass];
  const applicantLabel = APPLICANT_TYPE_LABELS[track.applicantType];
  return supplyLabel ? `${supplyLabel} · ${applicantLabel}` : applicantLabel;
}

/** 경로 한 줄 요약. '신청 가능 · 예상 1순위' */
export function getTrackSummary(track: AnalysisTrack): string {
  switch (track.result) {
    case 'ELIGIBLE':
      if (track.rank.state === 'RANKED' && track.rank.value !== null) {
        return `신청 가능 · 예상 ${track.rank.value}순위`;
      }
      return '신청 가능';
    case 'NEEDS_INPUT':
      return '정보 입력 필요';
    case 'NEEDS_REVIEW':
      return '공고 확인 필요';
    case 'INELIGIBLE':
      return '신청 불가';
  }
}

/**
 * 시트 행 한 줄 요약. 유형끼리 비교할 수 있게 결과만 쓰고 점수 유불리는 넣지 않는다.
 * 해당 아님이면 걸린 조건 이름을 붙인다. '학업 상태 미충족 · 신청 불가'
 */
export function getTrackRowSummary(track: AnalysisTrack): string {
  if (track.result === 'INELIGIBLE') {
    const blocking = track.trackResult.blockingConditions[0];
    return blocking ? `${getConditionName(blocking)} 미충족 · 신청 불가` : '신청 불가';
  }
  if (track.result === 'NEEDS_REVIEW') {
    return '공고 확인이 필요해요';
  }
  if (track.result === 'NEEDS_INPUT') {
    return '정보를 입력하면 알 수 있어요';
  }
  return getTrackSummary(track);
}

/** 떨어지면 함께 신청되는 경로 안내. 없으면 null. */
export function getAutoTransferText(track: AnalysisTrack, tracks: AnalysisTrack[]): string | null {
  const transferTrack = tracks.find(
    (candidate) => candidate.trackId === track.trackResult.autoTransferTrackId,
  );
  return transferTrack ? `떨어지면 ${getTrackName(transferTrack)}으로 함께 신청돼요` : null;
}

// 비교한 사실 칸 → 화면 이름. 칸 이름은 U1 확정 전 임시안이라 모르는 칸은 원문 대상을 쓴다.
const FIELD_LABELS: Record<string, string> = {
  study_work_status: '학업 상태',
  monthly_income: '소득',
  total_asset: '자산',
  birth_date: '나이',
  residence_sido: '거주 지역',
};

// 코드 값 → 화면 표기.
const VALUE_LABELS: Record<string, string> = {
  UNIVERSITY: '대학 재학',
  UNIVERSITY_LEAVE: '대학 휴학',
  EMPLOYED: '직장인',
  JOB_SEEKING: '구직 중',
};

/** 걸린 조건 이름. 비교 칸 이름 → 원문 대상 순서로 고른다. */
export function getConditionName(condition: BlockingCondition): string {
  const field = condition.comparison?.field;
  return (field && FIELD_LABELS[field]) ?? condition.subjectLabel;
}

export interface ConditionComparisonText {
  noticeText: string;
  userText: string | null;
}

/** 걸린 조건의 공고 기준·내 정보 문구. 비교 재료가 없으면 원문 조건을 그대로 쓴다. */
export function getComparisonText(condition: BlockingCondition): ConditionComparisonText {
  const comparison = condition.comparison;
  if (!comparison) {
    return { noticeText: condition.sourceLabel, userText: null };
  }
  return {
    noticeText: formatThreshold(comparison),
    userText: comparison.userValue === null ? null : formatValue(comparison.userValue, comparison),
  };
}

const OP_SUFFIX: Partial<Record<Comparison['threshold']['op'], string>> = {
  '<=': ' 이하',
  '<': ' 미만',
  '>=': ' 이상',
  '>': ' 초과',
  '!=': ' 아님',
};

function formatThreshold(comparison: Comparison): string {
  const { op, value } = comparison.threshold;
  if (op === 'in' && Array.isArray(value)) {
    return value.map((item) => formatValue(item, comparison)).join(' 또는 ');
  }
  if (op === 'between' && Array.isArray(value) && value.length === 2) {
    return `${formatValue(value[0], comparison)}~${formatValue(value[1], comparison)}`;
  }
  return `${formatValue(value, comparison)}${OP_SUFFIX[op] ?? ''}`;
}

function formatValue(value: ComparisonValue, comparison: Comparison): string {
  if (Array.isArray(value)) {
    return value.map((item) => formatValue(item, comparison)).join(', ');
  }
  if (typeof value === 'number') {
    return formatNumber(value, comparison.threshold.unit);
  }
  if (typeof value === 'boolean') {
    return value ? '예' : '아니요';
  }
  return VALUE_LABELS[value] ?? value;
}

function formatNumber(value: number, unit: Comparison['threshold']['unit']): string {
  switch (unit) {
    case 'KRW':
      return `${formatManwon(value)}`;
    case 'KRW/month':
      return `월 ${formatManwon(value)}`;
    case 'percent':
      return `${value}%`;
    case 'years':
      return `${value}년`;
    case 'months':
      return `${value}개월`;
    case 'days':
      return `${value}일`;
    default:
      return value.toLocaleString();
  }
}

// 원 단위를 '348만 원'처럼 만 원 단위로 줄인다.
function formatManwon(won: number): string {
  return `${Math.round(won / 10000).toLocaleString()}만 원`;
}

const RESULT_ORDER: TrackResult[] = ['ELIGIBLE', 'NEEDS_INPUT', 'NEEDS_REVIEW', 'INELIGIBLE'];

export interface HeroCopy {
  title: string;
  description: string;
}

/**
 * 공고 상단 히어로 카드 문구(Figma `792:1195`·`773:1103`).
 * 판정이 끝나지 않은 상태에서는 '신청 불가'류 문구를 만들지 않는다.
 */
export function getHeroCopy(analysis: AnalysisResponse): HeroCopy {
  switch (analysis.judgmentState) {
    case 'UPDATING':
      return hasPreviousResult(analysis)
        ? {
            title: '정정된 공고 내용을\n다시 분석하고 있어요',
            description: '이전 결과는\n정정 전 공고 기준이에요',
          }
        : { title: '내 정보로 이 공고를\n분석하고 있어요', description: '보통 몇 초면 끝나요' };
    case 'FAILED':
      return { title: '이 공고를\n분석하지 못했어요', description: '잠시 후 다시 시도해 주세요' };
    case 'UNSUPPORTED':
      return {
        title: '자동 분석을\n지원하지 않는 공고예요',
        description: '주택·일정·임대조건은\n확인할 수 있어요',
      };
    case 'NOT_EVALUATED':
      return {
        title: '내 정보를 입력하면\n맞는 유형을 알려드려요',
        description: '공고 정보·주택·일정은\n그대로 볼 수 있어요',
      };
    case 'READY':
      return getResultHeroCopy(analysis.tracks);
  }
}

// 공고 대표 결과 = 경로 중 가장 좋은 결과(판정 엔진 D23). 같은 결과인 경로 수를 '외 n개'로 붙인다.
function getResultHeroCopy(tracks: AnalysisTrack[]): HeroCopy {
  const bestResult = RESULT_ORDER.find((result) => tracks.some((track) => track.result === result));

  switch (bestResult) {
    case 'ELIGIBLE': {
      const eligibleTracks = tracks.filter((track) => track.result === 'ELIGIBLE');
      const firstName = getTrackName(eligibleTracks[0]);
      const otherCount = eligibleTracks.length - 1;
      return {
        title: '이 공고에\n신청할 수 있어요',
        description: otherCount > 0 ? `${firstName} 외 ${otherCount}개 유형` : firstName,
      };
    }
    case 'NEEDS_INPUT':
      return {
        title: '정보를 더 입력하면\n알 수 있어요',
        description: '필요한 정보는 아래에서 입력해요',
      };
    case 'NEEDS_REVIEW':
      return {
        title: '공고문 확인이\n필요한 조건이 있어요',
        description: '아래에서 확인할 조건을 볼 수 있어요',
      };
    case 'INELIGIBLE':
      return {
        title: '지금 조건으로는\n신청하기 어려워요',
        description: '모든 유형에서 충족하지 않는 조건이 있어요',
      };
    default:
      return {
        title: '이 공고의 신청 유형을\n찾지 못했어요',
        description: '공고문을 확인해 주세요',
      };
  }
}

/**
 * 갱신 중·실패일 때 보여 줄 이전 결과가 있는지.
 * TODO(백엔드 질문): UPDATING이 처음 분석인지 정정 반영인지 가르는 칸이 정해지면 그 칸으로 바꾼다.
 * 지금은 경로 결과가 함께 오면 이전 결과가 있다고 본다.
 */
export function hasPreviousResult(analysis: AnalysisResponse): boolean {
  return analysis.tracks.length > 0;
}
