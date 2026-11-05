import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface ContractCompleteNoticeProps {
  onArchive: () => void;
}

/**
 * 계약 완료 · 확인 전 안내. 사용자가 '신청 이력으로 옮기기'를 해야 하므로 하늘색(color/bg/info).
 * TODO(S15P31A303-208): 옮기기는 지금 홈 목록에서만 빼고, 신청 상태 변경 API가 생기면 서버에 저장한다.
 */
export function ContractCompleteNotice({ onArchive }: ContractCompleteNoticeProps) {
  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.copy}>
          <Text style={styles.title}>계약 완료를 축하드려요!</Text>
          <Text style={styles.description}>{'완료한 신청은 신청 이력에\n보관할 수 있어요.'}</Text>
        </View>
        <Image
          source={require('@/assets/images/mascot/pig-contract-celebrate.png')}
          contentFit="contain"
          style={styles.mascot}
          accessibilityIgnoresInvertColors
        />
      </View>
      <Button label="신청 이력으로 옮기기" size="small" onPress={onArchive} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: fineSpacing[10],
    paddingTop: fineSpacing[14],
    paddingBottom: fineSpacing[10],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  copy: {
    flex: 1,
    gap: spacing[4],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textAccent,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  mascot: {
    width: sizes.celebrateMascot,
    height: sizes.celebrateMascot,
  },
});
