import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface ConditionRowProps {
  name: string;
  /** 이름 아래 작은 회색 글('모름'으로 답했어요 등) */
  caption?: string;
  /** 오른쪽 배지·값·버튼 */
  trailing: ReactNode;
  /** 접혀 있어도 줄 아래에 늘 보여 줄 내용(가점 구간 등) */
  summary?: ReactNode;
  /** 펼쳤을 때 보여 줄 내용. 없거나 onPress가 있으면 펼치지 않는다 */
  details?: ReactNode;
  /** 줄을 누르면 펼치는 대신 실행할 동작([입력하기] 줄) */
  onPress?: () => void;
  isMuted?: boolean;
}

/**
 * 신청 자격 목록의 한 줄(Figma `746:1306` 조건 줄). 누르면 그 자리에서 펼친다.
 * [입력하기]가 붙은 줄은 펼치지 않고 이름 부분과 [입력하기] 버튼 모두 입력으로 이어진다.
 * 이때 버튼 안에 버튼이 들어가지 않도록(웹 `<button>` 중첩) 이름 부분과 오른쪽 버튼을 나란히 둔다.
 */
export function ConditionRow({
  name,
  caption,
  trailing,
  summary,
  details,
  onPress,
  isMuted = false,
}: ConditionRowProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isExpandable = !onPress && Boolean(details);

  function handlePress() {
    if (isExpandable) {
      setIsExpanded((previous) => !previous);
    }
  }

  const nameColumn = (
    <View style={styles.nameColumn}>
      <Text style={[styles.name, isMuted && styles.mutedName]}>{name}</Text>
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );

  if (onPress) {
    return (
      <View>
        <View style={styles.row}>
          <Pressable accessibilityRole="button" onPress={onPress} style={styles.namePressable}>
            {nameColumn}
          </Pressable>
          <View style={styles.trailing}>{trailing}</View>
        </View>
        {summary ? <View style={styles.summary}>{summary}</View> : null}
      </View>
    );
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={isExpandable ? { expanded: isExpanded } : undefined}
        onPress={handlePress}
        style={styles.row}
      >
        {nameColumn}
        <View style={styles.trailing}>
          {trailing}
          {isExpandable ? (
            <Image
              source={require('@/assets/icons/row-expand.svg')}
              style={[styles.expandIcon, isExpanded && styles.expandedIcon]}
            />
          ) : null}
        </View>
      </Pressable>
      {summary ? <View style={styles.summary}>{summary}</View> : null}
      {isExpandable && isExpanded ? <View style={styles.details}>{details}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    paddingVertical: spacing[12],
  },
  // [입력하기] 줄의 이름 부분. 줄 높이만큼 눌리도록 위아래로 늘린다.
  namePressable: {
    flex: 1,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  nameColumn: {
    flex: 1,
    gap: fineSpacing[2],
  },
  // 시연에서 얇아 보여 Medium → Bold로 올렸다(-849). 지원 자격·순위·가점 세 구역이 같이 쓴다.
  name: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  // 「해당 없음」 줄은 한 걸음 물러나 보여야 한다. 이름이 Bold가 되면서 색만 흐린 어중간한
  // 상태가 돼, 굵기도 함께 내려 같은 목록 안에서 이질적으로 보이지 않게 한다(-849).
  mutedName: {
    ...textStyles.body14Medium,
    color: colors.textMuted,
  },
  // 이름 아래 딸린 말. 이름이 굵어진 만큼 같이 올리고 색도 시안의 보조 글에 맞춘다(-849).
  caption: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  expandIcon: {
    width: sizes.rowExpandIcon,
    height: sizes.rowExpandIcon,
  },
  expandedIcon: {
    transform: [{ rotate: '180deg' }],
  },
  summary: {
    paddingBottom: spacing[12],
  },
  details: {
    gap: fineSpacing[6],
    paddingBottom: spacing[12],
  },
});
