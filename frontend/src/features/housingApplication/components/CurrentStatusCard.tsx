import { Image } from 'expo-image';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { ProgressEditMenu, type MenuAnchor } from '@/components/ProgressEditMenu';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  ALL_STATUS_OPTIONS,
  STATUS_FLOWS,
  STATUS_LABELS,
  type HousingApplicationStatus,
  type StatusFlow,
} from '@/utils/statusFlow';

import { getShownStatus } from '../cardText';
import type { ClosedReason } from '../types';
import { getClosedBadge } from './ClosedApplicationCard';
import { StatusSteps } from './StatusSteps';

/** 상세의 다른 버튼(「상태 등록하기」)이 같은 팝오버를 열 때 쓴다. */
export interface CurrentStatusCardHandle {
  openMenu: () => void;
}

interface CurrentStatusCardProps {
  ref?: Ref<CurrentStatusCardHandle>;
  statusFlow: StatusFlow | null;
  status: HousingApplicationStatus;
  /** 종료 기록이면 종료 사유(계약 완료로 종료했으면 null). 진행 중 기록이면 넘기지 않는다 */
  closedReason?: ClosedReason | null;
  isSaving: boolean;
  onStatusChange: (status: HousingApplicationStatus) => void;
  onTerminate: (reason: ClosedReason) => void;
}

/**
 * 현재 상태 카드(Figma 07 `985:1826`). 상태 이름 + 「진행 단계 수정 ⌄」 + 진행 막대.
 * 직접 입력·절차를 모르는 기록은 진행 막대 없이 상태만 보이고, 선택지는 모든 상태를 준다.
 * 티켓의 07-1 상태 변경 시트 대신 홈과 같은 팝오버를 쓴다(11/08 결정).
 * 종료 기록은 「종료」와 사유 배지를 보이고, 팝오버에 「그 외 종료」·「현재 상태 모름」이 더 있다(Figma `1060:3238`).
 * 고른 값이 지금과 같으면 저장하지 않는다(명세 「신청 관리 FE 고정 항목」).
 */
export function CurrentStatusCard({
  ref,
  statusFlow,
  status,
  closedReason,
  isSaving,
  onStatusChange,
  onTerminate,
}: CurrentStatusCardProps) {
  const isClosed = closedReason !== undefined;
  // 계약 완료로 종료한 기록은 「계약 완료」를 고른 채로 연다. 다른 사유로 종료했으면 진행 상태는 고르지 않은 채로.
  let selectedStatus: HousingApplicationStatus | null = status;
  if (isClosed) {
    selectedStatus = closedReason === null ? 'CONTRACTED' : null;
  }
  const selectedReason = isClosed ? closedReason : null;
  const editButtonRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);

  function openMenu() {
    editButtonRef.current?.measureInWindow((x, y, width, height) => {
      setMenuAnchor({ x, y, width, height });
    });
  }

  useImperativeHandle(ref, () => ({ openMenu }));

  return (
    <View style={styles.container}>
      <Text style={styles.caption}>현재 상태</Text>
      <View style={styles.statusRow}>
        {isClosed ? (
          <View style={styles.closedLabel}>
            <Text style={styles.statusText}>종료</Text>
            <Badge {...getClosedBadge(closedReason)} />
          </View>
        ) : (
          <Text style={styles.statusLabel}>{STATUS_LABELS[getShownStatus(status)]}</Text>
        )}
        <Pressable
          ref={editButtonRef}
          accessibilityRole="button"
          accessibilityState={{ expanded: menuAnchor !== null, disabled: isSaving }}
          disabled={isSaving}
          hitSlop={spacing[8]}
          onPress={openMenu}
          style={styles.editButton}
        >
          <Text style={styles.editLabel}>진행 단계 수정</Text>
          <Image source={require('@/assets/icons/step-edit-expand.svg')} style={styles.editIcon} />
        </Pressable>
      </View>
      {!isClosed && statusFlow && status !== 'UNKNOWN' && (
        <StatusSteps statusFlow={statusFlow} status={status} />
      )}

      {menuAnchor !== null && (
        <ProgressEditMenu
          anchor={menuAnchor}
          options={statusFlow ? STATUS_FLOWS[statusFlow].options : ALL_STATUS_OPTIONS}
          selectedStatus={selectedStatus}
          selectedReason={selectedReason}
          footnote="잘못 고른 상태는 그냥 바꾸면 돼요."
          onStatusSelect={(nextStatus) => {
            setMenuAnchor(null);
            if (nextStatus !== selectedStatus) {
              onStatusChange(nextStatus);
            }
          }}
          onTerminate={(reason) => {
            setMenuAnchor(null);
            if (reason !== selectedReason) {
              onTerminate(reason);
            }
          }}
          onOtherClose={
            isClosed
              ? () => {
                  setMenuAnchor(null);
                  if (selectedReason !== 'OTHER') {
                    onTerminate('OTHER');
                  }
                }
              : undefined
          }
          onClose={() => setMenuAnchor(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  caption: {
    ...textStyles.caption12Regular,
    marginBottom: -spacing[4],
    color: colors.textSecondary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  closedLabel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  statusText: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  statusLabel: {
    ...textStyles.title18Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[2],
  },
  editLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  editIcon: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
  },
});
