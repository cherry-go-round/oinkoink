import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isMockApi } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { mockLoginScenarios, type MockLoginScenarioKey } from '../mocks';

interface MockScenarioSwitcherProps {
  activeScenario: MockLoginScenarioKey;
  onScenarioChange: (scenario: MockLoginScenarioKey) => void;
}

const SCENARIO_KEYS = Object.keys(mockLoginScenarios) as MockLoginScenarioKey[];

/** mock 모드 개발 번들에서만 보이는 카카오 로그인 결과 전환 칩. 실 API면 카카오가 결과를 정한다. */
export function MockScenarioSwitcher({
  activeScenario,
  onScenarioChange,
}: MockScenarioSwitcherProps) {
  if (!__DEV__ || !isMockApi) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>개발용 · 카카오 로그인 결과</Text>
      <View style={styles.chips}>
        {SCENARIO_KEYS.map((scenario) => {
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
                {mockLoginScenarios[scenario].label}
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
