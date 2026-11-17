import { router } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';

import type { ApplicationListTab } from '../types';

interface ApplicationListEmptyProps {
  tab: ApplicationListTab;
}

/**
 * 탭이 비었을 때(Figma 08 세 탭 확정 `2478:2907`·`2657:4368`·`2657:4593`, -795).
 * 신청 전만 「공고 둘러보기」를 둔다. 진행 중은 같은 화면 위 「+」가 기록 등록이라 버튼 없이 글자만 둔다.
 */
export function ApplicationListEmpty({ tab }: ApplicationListEmptyProps) {
  switch (tab) {
    case 'BEFORE':
      return (
        <EmptyState
          size="middle"
          message="아직 신청할 주택이 없어요"
          description="원하는 주택을 찾아보세요."
          actions={[{ label: '공고 둘러보기', onPress: () => router.push('/announcements') }]}
        />
      );
    case 'ACTIVE':
      return (
        <EmptyState
          size="middle"
          message="진행 중인 신청이 없어요"
          description={'실제로 신청한 공고를 기록하면\n다음 할 일과 서류를 알려 드려요.'}
        />
      );
    case 'CLOSED':
      return (
        <EmptyState
          size="middle"
          message="아직 종료된 신청이 없어요"
          description={'계약 완료·미선정·취소된 신청이\n여기에 모여요.'}
        />
      );
  }
}
