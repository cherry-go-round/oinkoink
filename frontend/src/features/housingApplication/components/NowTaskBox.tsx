import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Checkbox } from '@/components/form/Checkbox';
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

/** 상자 안 할 일 한 줄. 첫 줄이 지금 할 일이고, 뒤따르는 줄은 그다음 할 일이다(시안 C 당첨). */
export interface NowTaskStep {
  key: string;
  title: string;
  /** 기한·방법. 없으면 숨긴다 */
  description: string | null;
  /** 체크리스트로 보일 때의 체크 여부 */
  isChecked?: boolean;
}

interface NowTaskBoxProps {
  chip: NowTaskChip | null;
  /** 첫 줄이 「지금 할 일」이다. 안내에 따라 둘 이상 올 수 있다 */
  steps: readonly NowTaskStep[];
  /** 주면 줄마다 체크 칸이 생긴다(물색형). 체크는 기기에 남는다 */
  onToggleStep?: (key: string) => void;
  /** 상자 아래 안내 문장 */
  note?: string | null;
  document?: NowTaskDocumentEntry | null;
  /** 상자 맨 아래 링크(물색형 「지원 한도·조건 보기 ›」) */
  link?: { label: string; onPress: () => void } | null;
}

/**
 * 할 일 화면 맨 위 회색 강조 상자(Figma 08 `2648:4368`·`2650:4458`).
 * 「지금 할 일」 머리와 오른쪽 칩, 할 일 줄(여럿이면 선으로 나눈다), 서류 체크 줄, 안내 문장.
 */
export function NowTaskBox({ chip, steps, onToggleStep, note, document, link }: NowTaskBoxProps) {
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
      {steps.map((step, index) => (
        <StepRow
          key={step.key}
          step={step}
          isFirst={index === 0}
          onToggle={onToggleStep ? () => onToggleStep(step.key) : null}
        />
      ))}
      {document && <DocumentRow document={document} />}
      {note && <Text style={styles.note}>{note}</Text>}
      {link && (
        <Pressable
          accessibilityRole="button"
          hitSlop={spacing[8]}
          onPress={link.onPress}
          style={styles.link}
        >
          <LinkLabel label={link.label} />
        </Pressable>
      )}
    </View>
  );
}

/** 할 일 한 줄. 체크할 수 있으면 네모를 앞에 두고 줄 전체를 누르게 한다(물색형). */
function StepRow({
  step,
  isFirst,
  onToggle,
}: {
  step: NowTaskStep;
  isFirst: boolean;
  onToggle: (() => void) | null;
}) {
  const body = (
    <>
      <Text
        style={[
          isFirst && onToggle === null ? styles.title : styles.laterTitle,
          step.isChecked === true && styles.checkedTitle,
        ]}
      >
        {step.title}
      </Text>
      {step.description && <Text style={styles.description}>{step.description}</Text>}
    </>
  );
  if (onToggle === null) {
    return <View style={isFirst ? undefined : styles.laterStep}>{body}</View>;
  }
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: step.isChecked === true }}
      onPress={onToggle}
      style={[styles.checkRow, !isFirst && styles.laterStep]}
    >
      <View style={styles.checkBoxSlot}>
        <Checkbox isChecked={step.isChecked === true} />
      </View>
      <View style={styles.checkBody}>{body}</View>
    </Pressable>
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
  // 두 번째 줄부터는 지금 할 일보다 작게, 선으로 나눠 그린다.
  laterStep: {
    gap: fineSpacing[6],
    marginTop: spacing[16],
    paddingTop: spacing[16],
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  laterTitle: {
    ...textStyles.body18Medium,
    color: colors.textPrimary,
  },
  // 체크한 할 일은 글자를 흐리게 해 남은 할 일과 구분한다.
  checkedTitle: {
    color: colors.textMuted,
  },
  checkRow: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  checkBoxSlot: {
    paddingTop: fineSpacing[2],
  },
  checkBody: {
    flex: 1,
    gap: fineSpacing[2],
  },
  link: {
    alignSelf: 'flex-start',
    marginTop: spacing[12],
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
