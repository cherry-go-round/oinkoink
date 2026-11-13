import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NoticeComplex } from '../../types';
import { ComplexExplorer } from './ComplexExplorer';

interface ComplexLocationSectionProps {
  /** A28 단지 목록. 비어 있으면 이 칸을 그리지 않는다 */
  complexes: NoticeComplex[];
  /** 주소 복사 안내. 화면이 토스트로 띄운다 */
  onMessage?: (message: string) => void;
}

/**
 * 주택 탭 단지 위치·생활환경(A28, -505·-520). 종류를 골라 단지 주변 시설을 보고, 핀으로 단지를 바꾼다.
 * 기관이 준 단지 목록이라 아래 모집단위 카드와 이름이 다를 수 있다.
 */
export function ComplexLocationSection({ complexes, onMessage }: ComplexLocationSectionProps) {
  if (complexes.length === 0) {
    return null;
  }
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{`단지 위치 ${complexes.length}곳`}</Text>
      <ComplexExplorer complexes={complexes} onMessage={onMessage} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
});
