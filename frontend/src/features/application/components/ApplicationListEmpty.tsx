import { router } from 'expo-router';
import { useState } from 'react';

import { EmptyState } from '@/components/EmptyState';

import type { ApplicationScope } from '../types';

/** 진행 중 0건에서 고른 답. 저장하는 API가 없어 이 화면에서만 기억한다(계획서 열린 질문 1). */
type NoRecordAnswer = 'never' | 'unsure' | null;

interface ApplicationListEmptyProps {
  scope: ApplicationScope;
}

/**
 * 탭이 비었을 때(Figma 07 `1033:2573`·`1033:2593`).
 * 진행 중은 「신청 기록 등록」·「신청한 적 없어요」·「잘 모르겠어요」를 보이고(-206 완료 기준),
 * 「신청한 적 없어요」와 「잘 모르겠어요」는 서로 다른 안내로 바뀐다.
 */
export function ApplicationListEmpty({ scope }: ApplicationListEmptyProps) {
  const [answer, setAnswer] = useState<NoRecordAnswer>(null);

  if (scope === 'CLOSED') {
    return (
      <EmptyState
        message="종료된 신청이 없어요"
        description={'계약을 마쳤거나 더 이상 진행하지 않는\n신청이 여기에 모여요.'}
      />
    );
  }

  const recordAction = {
    label: '신청 기록 등록',
    onPress: () => router.push('/applications/new'),
  };

  if (answer === 'never') {
    return (
      <EmptyState
        message="아직 신청한 공고가 없어요"
        description={'내게 맞는 공고를 찾아 신청한 뒤\n여기에 기록해 주세요.'}
        actions={[
          { label: '공고 찾아보기', onPress: () => router.push('/announcements') },
          { ...recordAction, variant: 'secondary' },
        ]}
      />
    );
  }

  if (answer === 'unsure') {
    return (
      <EmptyState
        message="신청했는지 확인해 보세요"
        description={'신청한 사이트의 「신청 내역」에서 확인할 수 있어요.\n확인되면 기록해 주세요.'}
        actions={[recordAction]}
      />
    );
  }

  return (
    <EmptyState
      message="진행 중인 신청이 없어요"
      description={'실제로 신청한 공고를 기록하면\n다음 할 일과 서류를 알려드려요.'}
      actions={[
        recordAction,
        { label: '신청한 적 없어요', variant: 'secondary', onPress: () => setAnswer('never') },
        { label: '잘 모르겠어요', variant: 'secondary', onPress: () => setAnswer('unsure') },
      ]}
    />
  );
}
