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
  /** 펼쳤을 때 보여 줄 내용. 없거나 onPress가 있으면 펼치지 않는다 */
  details?: ReactNode;
  /** 줄을 누르면 펼치는 대신 실행할 동작([입력하기] 줄) */
  onPress?: () => void;
  isMuted?: boolean;
}

/**
 * 신청 자격 목록의 한 줄(Figma `746:1306` 조건 줄). 누르면 그 자리에서 펼친다.
 * [입력하기]가 붙은 줄은 펼치지 않고 줄 전체가 입력으로 이어진다.
 */
export function ConditionRow({
  name,
  caption,
  trailing,
  details,
  onPress,
  isMuted = false,
}: ConditionRowProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isExpandable = !onPress && Boolean(details);

  function handlePress() {
    if (onPress) {
      onPress();
    } else if (isExpandable) {
      setIsExpanded((previous) => !previous);
    }
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={isExpandable ? { expanded: isExpanded } : undefined}
        onPress={handlePress}
        style={styles.row}
      >
        <View style={styles.nameColumn}>
          <Text style={[styles.name, isMuted && styles.mutedName]}>{name}</Text>
          {caption ? <Text style={styles.caption}>{caption}</Text> : null}
        </View>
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
  nameColumn: {
    flex: 1,
    gap: fineSpacing[2],
  },
  name: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  mutedName: {
    color: colors.textMuted,
  },
  caption: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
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
  details: {
    gap: fineSpacing[6],
    paddingBottom: spacing[12],
  },
});
