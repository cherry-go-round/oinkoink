import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { isMockApi } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface MockScenarioSwitcherProps<K extends string> {
  /** 칩 위 제목. 예: 「개발용 · 목 시나리오」 */
  title: string;
  /** 각 기능의 `mocks.ts`에 있는 시나리오. 키 순서대로 칩을 그린다. */
  scenarios: Readonly<Record<K, { label: string }>>;
  activeScenario: K;
  onScenarioChange: (scenario: K) => void;
  /** 바깥 여백. 기본은 위 여백 12. */
  style?: StyleProp<ViewStyle>;
}

/**
 * mock 모드 개발 번들에서만 보이는 목 시나리오 전환 칩.
 * 실 API 모드에서는 숨긴다. 누르면 실서버 응답이 목 응답으로 바뀌어 헷갈리기 때문이다.
 * 배포 번들(`__DEV__`가 false)에서는 늘 숨는다.
 */
export function MockScenarioSwitcher<K extends string>({
  title,
  scenarios,
  activeScenario,
  onScenarioChange,
  style,
}: MockScenarioSwitcherProps<K>) {
  if (!__DEV__ || !isMockApi) {
    return null;
  }

  const scenarioKeys = Object.keys(scenarios) as K[];

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.chips}>
        {scenarioKeys.map((scenario) => {
          const isActive = scenario === activeScenario;
          return (
            <Pressable
              key={scenario}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              onPress={() => onScenarioChange(scenario)}
              style={[styles.chip, isActive && styles.activeChip]}
            >
              <Text style={isActive ? styles.activeChipLabel : styles.chipLabel}>
                {scenarios[scenario].label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: spacing[8],
    marginTop: spacing[12],
    padding: spacing[12],
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius[12],
  },
  title: {
    ...textStyles.caption11Bold,
    color: colors.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[8],
  },
  chip: {
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[12],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  activeChip: {
    backgroundColor: colors.textAccent,
  },
  chipLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  activeChipLabel: {
    ...textStyles.caption12Bold,
    color: colors.textInverse,
  },
});
