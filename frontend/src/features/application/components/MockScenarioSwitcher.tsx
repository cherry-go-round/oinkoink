import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { mockApplicationScenarios, type MockApplicationScenarioKey } from '../mocks';

interface MockScenarioSwitcherProps {
  activeScenario: MockApplicationScenarioKey;
  onScenarioChange: (scenario: MockApplicationScenarioKey) => void;
}

const SCENARIO_KEYS = Object.keys(mockApplicationScenarios) as MockApplicationScenarioKey[];

/** 개발 중에만 보이는 신청 관리 목 시나리오 칩. API를 연결하면 지운다. */
export function MockScenarioSwitcher({
  activeScenario,
  onScenarioChange,
}: MockScenarioSwitcherProps) {
  if (!__DEV__) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>개발용 · 목 시나리오</Text>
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
                {mockApplicationScenarios[scenario]}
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
    ...textStyles.caption12Medium,
    color: colors.textInverse,
  },
});
