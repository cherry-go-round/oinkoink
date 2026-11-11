import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getDocumentCountText, type DocumentProgressSummary } from '../documentProgress';
import type { ClosedReason } from '../types';

interface ClosedRecordSectionProps {
  /** 계약 완료로 종료했으면 null */
  closedReason: ClosedReason | null;
  /** 종료 전 서류 준비 수. 없으면 null */
  documentProgress: DocumentProgressSummary | null;
  isDeleting: boolean;
  onEditPress: () => void;
  onDeletePress: () => void;
}

/**
 * 과거 신청 상세의 아래쪽(Figma 07 `986:2286`). 확인된 이력, 서류 체크 기록(읽기 전용),
 * 「입력 내용 수정」, 「앱에서 기록 삭제」.
 * 확인된 이력은 계약 완료로 종료한 기록만 보인다(명세 「신청 관리 FE 고정 항목」, 11/09 결정).
 */
export function ClosedRecordSection({
  closedReason,
  documentProgress,
  isDeleting,
  onEditPress,
  onDeletePress,
}: ClosedRecordSectionProps) {
  return (
    <View style={styles.container}>
      {closedReason === null && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>확인된 이력</Text>
          <HistoryRow label="계약 완료 이력" value="있음" />
          <HistoryRow label="실제 계약일" value="미입력" />
          <HistoryRow label="종료 사유" value="계약 완료" />
          <Text style={styles.note}>실제 날짜는 관련 판정에 꼭 필요할 때만 물어봐요.</Text>
        </View>
      )}

      {documentProgress && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>서류 체크 기록</Text>
          <HistoryRow label={getDocumentCountText(documentProgress)} value="읽기 전용" />
          <Text style={styles.note}>종료한 신청의 서류 체크는 바꿀 수 없어요.</Text>
        </View>
      )}

      <Button label="입력 내용 수정" variant="light" onPress={onEditPress} />

      <View style={styles.deleteGroup}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: isDeleting }}
          disabled={isDeleting}
          hitSlop={spacing[8]}
          onPress={onDeletePress}
        >
          <Text style={styles.deleteLabel}>앱에서 기록 삭제</Text>
        </Pressable>
        <Text style={styles.note}>앱 기록만 삭제돼요. 실제 신청·계약은 취소되지 않아요.</Text>
      </View>
    </View>
  );
}

function HistoryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[20],
  },
  card: {
    gap: spacing[12],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  cardTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  rowLabel: {
    ...textStyles.caption12Regular,
    flex: 1,
    color: colors.textSecondary,
  },
  rowValue: {
    ...textStyles.caption12Bold,
    color: colors.textPrimary,
  },
  note: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  deleteGroup: {
    alignItems: 'center',
    gap: spacing[8],
  },
  deleteLabel: {
    ...textStyles.body16Bold,
    color: colors.statusError,
  },
});
