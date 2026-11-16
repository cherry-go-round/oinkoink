// 공고 상세 신청 기록 칩(-803, Figma 05 확정 `2876:2084`). 칩은 이 공고의 신청 기록만 맡는다.

import type { BadgeTone } from '@/components/Badge';

import { getStatusBadgeLabel } from '@/features/housingApplication/cardText';
import { getClosedBadge } from '@/features/housingApplication/components/ClosedApplicationCard';
import type { ApplicationListItem } from '@/features/housingApplication/types';

/** 이 공고의 신청 기록. 진행 중 기록이 먼저, 그다음 종료 기록이다. */
export type NoticeRecordChip =
  | { kind: 'NONE' }
  | { kind: 'ONE'; application: ApplicationListItem }
  | { kind: 'MANY'; applications: ApplicationListItem[] };

/** 칩 모양. 색은 신청 관리 배지와 같은 톤이다(진행 중 info, 계약 완료 success, 그 밖의 종료 neutral). */
export interface RecordChipLook {
  label: string;
  tone: BadgeTone;
  /** 기록이 없으면 앞에 +, 있으면 뒤에 ⌄ */
  icon: 'plus' | 'chevron-down';
}

/** B2 진행 중·종료 목록에서 이 공고 기록만 고른다. 직접 입력 기록(`noticeId: null`)은 공고가 없어 빠진다. */
export function getNoticeRecordChip(
  noticeId: string,
  activeApplications: readonly ApplicationListItem[],
  closedApplications: readonly ApplicationListItem[],
): NoticeRecordChip {
  const applications = [...activeApplications, ...closedApplications].filter(
    (application) => application.noticeId === noticeId,
  );
  const [first] = applications;
  if (first === undefined) {
    return { kind: 'NONE' };
  }
  return applications.length === 1
    ? { kind: 'ONE', application: first }
    : { kind: 'MANY', applications };
}

/** 기록 하나의 칩. 진행 중은 신청 관리 카드 배지와 같은 단계 글자, 종료는 종료 배지와 같은 결과 글자다. */
export function getApplicationChipLook(application: ApplicationListItem): RecordChipLook {
  if (application.isCompleted) {
    return { ...getClosedBadge(application.closedReason), icon: 'chevron-down' };
  }
  return {
    label: getStatusBadgeLabel(application.status, application.nextTaskGuide),
    tone: 'info',
    icon: 'chevron-down',
  };
}

/** 공고 상세 상단 칩. 기록이 없으면 신청할 주택이 있어도 「+ 신청 기록」이다(11/16 결정). */
export function getRecordChipLook(chip: NoticeRecordChip): RecordChipLook {
  switch (chip.kind) {
    case 'NONE':
      return { label: '신청 기록', tone: 'info', icon: 'plus' };
    case 'ONE':
      return getApplicationChipLook(chip.application);
    case 'MANY':
      return {
        label: `신청 기록 ${chip.applications.length}건`,
        tone: 'info',
        icon: 'chevron-down',
      };
  }
}
