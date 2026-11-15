import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NowTaskChip } from '../nextTaskScreen';

/** 상자 안 서류 체크 줄. 「준비한 서류 2/8」과 막대, 오른쪽에 「서류 체크 ›」. */
export interface NowTaskDocumentEntry {
  label: string;
  prepared: number;
  total: number;
  onPress: () => void;
}

interface NowTaskBoxProps {
  chip: NowTaskChip | null;
  title: string;
  /** 제목 아래 기한·방법 한 줄. 없으면 숨긴다 */
  description: string | null;
  /** 제목 아래 안내 문장. 기한 줄과 따로 둔다 */
  note?: string | null;
  document?: NowTaskDocumentEntry | null;
}

/**
 * 할 일 화면 맨 위 회색 강조 상자(Figma 08 `2648:4368`).
 * 「지금 할 일」 머리와 오른쪽 칩, 큰 제목, 기한·방법 줄, 그 아래 서류 체크 줄.
 */
export function NowTaskBox({ chip, title, description, note, document }: NowTaskBoxProps) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>지금 할 일</Text>
        {chip && (
          <View style={chip.tone === 'muted' ? styles.mutedChip : undefined}>
            <Text style={chip.tone === 'deadline' ? styles.deadlineLabel : styles.mutedChipLabel}>
              {chip.label}
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.title}>{title}</Text>
      {description && <Text style={styles.description}>{description}</Text>}
      {note && <Text style={styles.note}>{note}</Text>}
      {document && <DocumentRow document={document} />}
    </View>
  );
}

function DocumentRow({ document }: { document: NowTaskDocumentEntry }) {
  // 세는 대상이 없는 단계(해당자 서류만)는 막대를 채울 기준이 없어 막대를 빈 채로 둔다.
  const ratio = document.total > 0 ? document.prepared / document.total : 0;
  return (
    <View style={styles.documentGroup}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${document.label}, 서류 체크 열기`}
        onPress={document.onPress}
        style={styles.documentRow}
      >
        <Text style={styles.documentLabel}>{document.label}</Text>
        <LinkLabel label="서류 체크" />
      </Pressable>
      <View style={styles.track}>
        <View style={[styles.fill, { flex: ratio }]} />
        <View style={{ flex: 1 - ratio }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: fineSpacing[6],
    padding: spacing[20],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  headerLabel: {
    ...textStyles.caption12Bold,
    color: colors.textPrimary,
  },
  deadlineLabel: {
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  mutedChip: {
    paddingVertical: fineSpacing[3],
    paddingHorizontal: spacing[8],
    borderRadius: radius[8],
    backgroundColor: colors.surface,
  },
  mutedChipLabel: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  note: {
    ...textStyles.body14Regular,
    marginTop: fineSpacing[6],
    color: colors.textSecondary,
  },
  documentGroup: {
    gap: spacing[8],
    marginTop: spacing[16],
    paddingTop: spacing[16],
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  documentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  documentLabel: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  track: {
    flexDirection: 'row',
    height: fineSpacing[6],
    borderRadius: radius[3],
    backgroundColor: colors.gaugePending,
    overflow: 'hidden',
  },
  fill: {
    backgroundColor: colors.textAccent,
  },
});
