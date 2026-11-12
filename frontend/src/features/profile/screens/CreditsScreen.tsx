import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface CreditItem {
  title: string;
  /** 출처 표시 문장. 토스페이스는 저작권 안내가 요구하는 문장이다 */
  notice: string;
  usage: string;
  license: string;
}

const CREDITS: CreditItem[] = [
  {
    title: '토스페이스',
    notice: '이 앱에는 토스팀에서 제공한 토스페이스가 적용되어 있습니다.',
    usage: '주변 시설 칩과 출퇴근 경로의 그림',
    license: '토스페이스 라이선스 · toss.im/tossface',
  },
  {
    title: 'Lucide',
    notice: 'Copyright (c) Lucide Icons and Contributors',
    usage: '화면의 선 아이콘과 지도 표시',
    license: 'ISC 라이선스 · lucide.dev',
  },
];

/**
 * 오픈소스·그림 출처(-746). 내 정보 「약관」 아래에서 연다. 토스페이스 저작권 안내의 출처 표시를 여기에 둔다.
 * 모양은 약관 본문(`TermScreen`)과 같게 흰 바탕에 항목마다 연회색 상자다.
 */
export function CreditsScreen() {
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <TopBar variant="page" title="오픈소스·그림 출처" onBackPress={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        {CREDITS.map((credit) => (
          <View key={credit.title} style={styles.item}>
            <Text style={styles.title}>{credit.title}</Text>
            <Text style={styles.notice}>{credit.notice}</Text>
            <Text style={styles.meta}>{`쓰는 곳: ${credit.usage}`}</Text>
            <Text style={styles.meta}>{credit.license}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    gap: spacing[12],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[40],
  },
  item: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.bgSubtle,
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  notice: {
    ...textStyles.body14Regular,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
