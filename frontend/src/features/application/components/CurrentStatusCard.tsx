import { Image } from 'expo-image';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
  type TerminationReason,
} from '@/utils/statusFlow';

import { StatusSteps } from './StatusSteps';

/** 상세의 다른 버튼(「상태 등록하기」)이 같은 팝오버를 열 때 쓴다. */
export interface CurrentStatusCardHandle {
  openMenu: () => void;
}

interface CurrentStatusCardProps {
  ref?: Ref<CurrentStatusCardHandle>;
  statusFlow: StatusFlow | null;
  status: HousingApplicationStatus;
  isSaving: boolean;
  onStatusChange: (status: HousingApplicationStatus) => void;
  onTerminate: (reason: TerminationReason) => void;
}

/**
 * 현재 상태 카드(Figma 07 `985:1826`). 상태 이름 + 「진행 단계 수정 ⌄」 + 진행 막대.
 * 직접 입력·절차를 모르는 기록은 진행 막대 없이 상태만 보이고, 선택지는 모든 상태를 준다.
 * 티켓의 07-1 상태 변경 시트 대신 홈과 같은 팝오버를 쓴다(11/08 결정).
 */
export function CurrentStatusCard({
  ref,
  statusFlow,
  status,
  isSaving,
  onStatusChange,
  onTerminate,
}: CurrentStatusCardProps) {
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
        <Text style={styles.statusLabel}>
          {status === 'UNKNOWN' ? '현재 상태 모름' : STATUS_LABELS[status]}
        </Text>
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
      {statusFlow && status !== 'UNKNOWN' && (
        <StatusSteps statusFlow={statusFlow} status={status} />
      )}

      {menuAnchor !== null && (
        <ProgressEditMenu
          anchor={menuAnchor}
          options={statusFlow ? STATUS_FLOWS[statusFlow].options : ALL_STATUS_OPTIONS}
          selectedStatus={status}
          footnote="잘못 고른 상태는 그냥 바꾸면 돼요."
          onStatusSelect={(nextStatus) => {
            setMenuAnchor(null);
            onStatusChange(nextStatus);
          }}
          onTerminate={(reason) => {
            setMenuAnchor(null);
            onTerminate(reason);
          }}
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
