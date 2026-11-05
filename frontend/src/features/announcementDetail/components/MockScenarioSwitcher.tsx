import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isMockApi } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { mockAnalysisScenarios, type MockAnalysisScenarioKey } from '../mocks';

interface MockScenarioSwitcherProps {
  activeScenario: MockAnalysisScenarioKey;
  onScenarioChange: (scenario: MockAnalysisScenarioKey) => void;
}

const SCENARIO_KEYS = Object.keys(mockAnalysisScenarios) as MockAnalysisScenarioKey[];

/**
 * mock 모드 개발 번들에서만 보이는 판정 상태 전환 칩. 홈의 같은 이름 컴포넌트와 모양을 맞췄다.
 * 실 API 모드에서는 숨긴다. 누르면 실서버 판정이 목 판정으로 바뀌어 헷갈리기 때문이다.
 */
export function MockScenarioSwitcher({
  activeScenario,
  onScenarioChange,
}: MockScenarioSwitcherProps) {
  if (!__DEV__ || !isMockApi) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>개발용 · 판정 상태</Text>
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
                {mockAnalysisScenarios[scenario].label}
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
    marginHorizontal: spacing[20],
    padding: spacing[12],
    borderRadius: radius[12],
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  title: {
    ...textStyles.caption11Bold,
    color: colors.textMuted,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  chip: {
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[4],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  activeChip: {
    backgroundColor: colors.textAccent,
  },
  chipLabel: {
    ...textStyles.caption11Medium,
    color: colors.textSecondary,
  },
  activeChipLabel: {
    ...textStyles.caption11Bold,
    color: colors.textInverse,
  },
});
