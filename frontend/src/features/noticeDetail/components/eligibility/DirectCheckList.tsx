import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { Checkbox } from '@/components/form/Checkbox';
import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getDirectCheckProgress } from '../../directChecks';
import { DIRECT_CHECK_GUIDE_TEXT, getConditionName, getDirectCheckBadge } from '../../labels';
import type { EligibilityCondition } from '../../types';

interface DirectCheckListProps {
  conditions: EligibilityCondition[];
  onCheckChange: (condition: EligibilityCondition, checked: boolean) => void;
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
  /** 근거가 없는 줄의 이름을 누르면 공고 원문을 연다 */
  onNoticeOpen: () => void;
}

/**
 * 자동 판정에서 빠져 사용자가 공고문으로 직접 확인할 결격 조건 목록(-485).
 * 늘 접힌 채 시작하고, 머리에 확인 상태(확인 전·확인 중·확인 완료)를 보인다.
 * 줄마다 「비해당」을 체크한다(API의 「해당 없음」 체크). 체크해도 판정 결과는 바뀌지 않는다.
 * 「해당 없음」은 같은 화면의 조건 배지(이 유형에 적용되지 않음)와 겹쳐 「비해당」으로 쓴다.
 */
export function DirectCheckList({
  conditions,
  onCheckChange,
  onEvidencePress,
  onNoticeOpen,
}: DirectCheckListProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const badge = getDirectCheckBadge(getDirectCheckProgress(conditions));

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        onPress={() => setIsExpanded((previous) => !previous)}
        style={styles.header}
      >
        <Text style={styles.title}>결격 사유에 해당하는지 확인해요</Text>
        <Badge {...badge} />
        <Image
          source={require('@/assets/icons/row-expand.svg')}
          style={[styles.expandIcon, isExpanded && styles.expandedIcon]}
        />
      </Pressable>
      {isExpanded ? (
        <View style={styles.list}>
          <Text style={styles.guide}>{DIRECT_CHECK_GUIDE_TEXT}</Text>
          {conditions.map((condition) => (
            <DirectCheckRow
              key={condition.conditionId}
              condition={condition}
              onCheckChange={onCheckChange}
              onEvidencePress={onEvidencePress}
              onNoticeOpen={onNoticeOpen}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

type DirectCheckRowProps = Omit<DirectCheckListProps, 'conditions'> & {
  condition: EligibilityCondition;
};

/**
 * 직접 확인 한 줄. 이름을 누르면 근거 시트(근거가 없으면 공고 원문), 오른쪽 「비해당 ☐」을 누르면 체크한다.
 * 두 동작을 나란히 두어 버튼 안에 버튼이 들어가지 않게 한다(웹 `<button>` 중첩).
 */
function DirectCheckRow({
  condition,
  onCheckChange,
  onEvidencePress,
  onNoticeOpen,
}: DirectCheckRowProps) {
  const name = getConditionName(condition);
  const isChecked = condition.checked === true;

  function handleNamePress() {
    if (condition.evidenceCount > 0 && onEvidencePress) {
      // 직접 확인 조건은 판정 대상이 아니라 근거 시트에도 결과 배지를 달지 않는다.
      onEvidencePress({
        subjectType: 'CONDITION',
        subjectId: condition.conditionId,
        title: name,
        result: null,
      });
    } else {
      onNoticeOpen();
    }
  }

  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="link" onPress={handleNamePress} style={styles.namePressable}>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{name}</Text>
          <Icon name="chevron-right" size={16} color={colors.textMuted} />
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isChecked }}
        accessibilityLabel={`${name} 비해당`}
        onPress={() => onCheckChange(condition, !isChecked)}
        hitSlop={spacing[8]}
        style={styles.check}
      >
        <Text style={styles.checkLabel}>비해당</Text>
        <Checkbox isChecked={isChecked} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.caption12Bold,
    flex: 1,
    color: colors.textSecondary,
  },
  expandIcon: {
    width: sizes.rowExpandIcon,
    height: sizes.rowExpandIcon,
  },
  expandedIcon: {
    transform: [{ rotate: '180deg' }],
  },
  list: {
    paddingTop: spacing[12],
    paddingBottom: fineSpacing[2],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  guide: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    paddingVertical: spacing[12],
  },
  namePressable: {
    flex: 1,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  name: {
    ...textStyles.body14Medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[2],
  },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  checkLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
