import { ProgressEditMenu, type MenuAnchor } from '@/components/ProgressEditMenu';
import {
  ALL_STATUS_OPTIONS,
  STATUS_FLOWS,
  type HousingApplicationStatus,
} from '@/utils/statusFlow';

import type { ApplicationListItem, ClosedReason } from '@/features/housingApplication/types';

interface RecordProgressMenuProps {
  application: ApplicationListItem;
  anchor: MenuAnchor;
  onStatusChange: (applicationId: string, status: HousingApplicationStatus) => void;
  onTerminate: (applicationId: string, reason: ClosedReason) => void;
  onClose: () => void;
}

/**
 * 공고 상세 칩의 진행 단계 팝오버. 홈·신청 관리와 같은 `ProgressEditMenu`다(진행 단계 + 미선정·취소·포기).
 * 종료 기록은 결과를 고른 채로 열고 「그 외 종료」가 더 있다. 진행 상태를 고르면 진행 중으로 되돌린다(B4).
 * 고른 값이 지금과 같으면 저장하지 않는다(명세 「신청 관리 FE 고정 항목」).
 */
export function RecordProgressMenu({
  application,
  anchor,
  onStatusChange,
  onTerminate,
  onClose,
}: RecordProgressMenuProps) {
  const isClosed = application.isCompleted;
  // 계약 완료로 종료한 기록은 「계약 완료」를 고른 채로, 다른 사유로 종료했으면 진행 상태는 고르지 않은 채로 연다.
  let selectedStatus: HousingApplicationStatus | null = application.status;
  if (isClosed) {
    selectedStatus = application.closedReason === null ? 'CONTRACTED' : null;
  }
  const selectedReason = isClosed ? application.closedReason : null;

  return (
    <ProgressEditMenu
      anchor={anchor}
      options={
        application.statusFlow ? STATUS_FLOWS[application.statusFlow].options : ALL_STATUS_OPTIONS
      }
      selectedStatus={selectedStatus}
      selectedReason={selectedReason}
      onStatusSelect={(status) => {
        onClose();
        if (status !== selectedStatus) {
          onStatusChange(application.id, status);
        }
      }}
      onTerminate={(reason) => {
        onClose();
        if (reason !== selectedReason) {
          onTerminate(application.id, reason);
        }
      }}
      onOtherClose={
        isClosed
          ? () => {
              onClose();
              if (selectedReason !== 'OTHER') {
                onTerminate(application.id, 'OTHER');
              }
            }
          : undefined
      }
      onClose={onClose}
    />
  );
}
