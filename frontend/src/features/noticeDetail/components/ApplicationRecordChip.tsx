import { router } from 'expo-router';
import { useRef, useState } from 'react';
import type { View } from 'react-native';

import type { MenuAnchor } from '@/components/ProgressEditMenu';

import { ContractCelebrationSheet } from '@/features/housingApplication/components/ContractCelebrationSheet';
import { useApplicationStatusEditor } from '@/features/housingApplication/hooks/useHousingApplications';

import { useNoticeRecordChip } from '../hooks/useNoticeRecordChip';
import { getRecordChipLook } from '../recordChip';
import { NoticeRecordListSheet } from './NoticeRecordListSheet';
import { RecordChipButton } from './RecordChipButton';
import { RecordProgressMenu } from './RecordProgressMenu';

interface ApplicationRecordChipProps {
  noticeId: string;
  /** 계약 완료 축하 시트에 쓸 공고 이름 */
  noticeTitle: string;
  /** 진행 단계 저장 실패. 화면이 토스트로 알린다 */
  onSaveError: () => void;
}

/**
 * 공고 상세 상태 줄 오른쪽의 신청 기록 칩(-803, Figma 05 확정 `2876:2084`). 칩은 이 공고의 신청 기록만 맡는다.
 * - 기록 없음: 「+ 신청 기록」 → 이 공고가 고정된 기록 등록(07-3). 신청할 주택이 있어도 같다(11/16 결정)
 * - 기록 1건: 홈과 같은 진행 단계 팝오버. 종료 기록은 진행 상태를 고르면 진행 중으로 되돌린다(B4). 기록 삭제는 없다
 * - 기록 2건 이상: 이 공고의 기록 목록 시트
 * 기록을 아직 받지 못했거나 받지 못하면 칩을 숨긴다.
 */
export function ApplicationRecordChip({
  noticeId,
  noticeTitle,
  onSaveError,
}: ApplicationRecordChipProps) {
  const chip = useNoticeRecordChip(noticeId);
  const chipRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const [isListOpen, setIsListOpen] = useState(false);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const { changeStatus, terminate, isSaving } = useApplicationStatusEditor({
    onContractCompleted: () => setIsCelebrating(true),
    onSaveError,
  });

  if (chip === null) {
    return null;
  }

  const look = getRecordChipLook(chip);
  const accessibilityLabels = {
    NONE: '신청 기록 남기기',
    ONE: `신청 기록 ${look.label}, 진행 단계 바꾸기`,
    MANY: `${look.label}, 기록 목록 보기`,
  };

  function handleChipPress() {
    switch (chip?.kind) {
      case 'NONE':
        router.navigate({ pathname: '/applications/new', params: { noticeId } });
        return;
      case 'ONE':
        chipRef.current?.measureInWindow((x, y, width, height) =>
          setMenuAnchor({ x, y, width, height }),
        );
        return;
      case 'MANY':
        setIsListOpen(true);
    }
  }

  return (
    <>
      <RecordChipButton
        ref={chipRef}
        look={look}
        accessibilityLabel={accessibilityLabels[chip.kind]}
        isExpanded={menuAnchor !== null || isListOpen}
        isDisabled={isSaving}
        onPress={handleChipPress}
      />
      {chip.kind === 'ONE' && menuAnchor !== null && (
        <RecordProgressMenu
          application={chip.application}
          anchor={menuAnchor}
          onStatusChange={changeStatus}
          onTerminate={terminate}
          onClose={() => setMenuAnchor(null)}
        />
      )}
      {chip.kind === 'MANY' && isListOpen && (
        <NoticeRecordListSheet
          applications={chip.applications}
          onStatusChange={changeStatus}
          onTerminate={terminate}
          onClose={() => setIsListOpen(false)}
        />
      )}
      {isCelebrating && (
        <ContractCelebrationSheet
          noticeTitle={noticeTitle}
          onConfirm={() => setIsCelebrating(false)}
        />
      )}
    </>
  );
}
