import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/** 펼침 200ms · 접힘 150ms(Figma 주택 탭 확정 주석 ⑤) */
const OPEN_DURATION = 200;
const CLOSE_DURATION = 150;

interface HousingFoldListProps {
  /** 접는 줄 글자. 예: 「청년 유형으로는 신청할 수 없는 주택」 */
  label: string;
  count: number;
  children: ReactNode;
}

/**
 * 주택 탭 맨 아래 접는 줄(Figma 주택 탭 확정 `2271:19756`, -766). 처음엔 늘 접혀 있고, 누르면 화살표가 위로 돌며
 * 아래 카드가 페이드인한다. 펼친 뒤 화면을 자동으로 내리지 않는다. 「동작 줄이기」면 돌지 않고 바로 바뀐다.
 */
export function HousingFoldList({ label, count, children }: HousingFoldListProps) {
  const isReduceMotion = useReduceMotion();
  const [isOpen, setIsOpen] = useState(false);
  // 접을 때는 사라지는 동안 카드를 남겨 두었다가 끝나면 지운다(「동작 줄이기」면 바로 지운다)
  const [isClosing, setIsClosing] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const isBodyVisible = isOpen || (isClosing && !isReduceMotion);

  function handleToggle() {
    setIsClosing(isOpen);
    setIsOpen(!isOpen);
  }

  useEffect(() => {
    const toValue = isOpen ? 1 : 0;
    if (isReduceMotion) {
      progress.setValue(toValue);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue,
      duration: isOpen ? OPEN_DURATION : CLOSE_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !isOpen) {
        setIsClosing(false);
      }
    });
    return () => animation.stop();
  }, [isOpen, isReduceMotion, progress]);

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={handleToggle}
        style={styles.row}
      >
        <Text style={styles.label}>
          {label} <Text style={styles.count}>{count}</Text>
        </Text>
        <Animated.View
          style={{
            transform: [
              {
                rotate: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '180deg'],
                }),
              },
            ],
          }}
        >
          <Icon name="chevron-down" size={18} color={colors.iconInactive} />
        </Animated.View>
      </Pressable>
      {isBodyVisible ? (
        <Animated.View
          style={[
            styles.body,
            {
              opacity: progress,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [isReduceMotion ? 0 : -spacing[8], 0],
                  }),
                },
              ],
            },
          ]}
        >
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    paddingTop: spacing[16],
    paddingBottom: fineSpacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  label: {
    ...textStyles.body14Medium,
    flex: 1,
    color: colors.textSecondary,
  },
  count: {
    color: colors.textMuted,
  },
  body: {
    gap: spacing[12],
  },
});
