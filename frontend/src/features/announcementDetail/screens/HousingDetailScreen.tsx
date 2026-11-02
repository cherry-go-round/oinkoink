import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { DepositConversionCard } from '../components/housing/DepositConversionCard';
import { HouseTypeCard } from '../components/housing/HouseTypeCard';
import { SupplyInfoCard } from '../components/housing/SupplyInfoCard';
import { useHousingUnit } from '../hooks/useHousingUnit';

interface HousingDetailScreenProps {
  noticeId: string;
  unitId: string;
  /** 모집호수·기준 문구에 쓰는 신청 유형 이름. 예: '청년'. 모르면 null */
  applicantTypeLabel: string | null;
}

/**
 * 주택 상세(Figma `396:285`). 대표 이미지 자리 → 이름·주소 → 주택형별 임대 조건 → 보증금 전환 →
 * 공급 정보 → 공고문 근거. 위치 지도·평면도는 1차 범위 밖이라 두지 않는다(11/02 결정).
 */
export function HousingDetailScreen({
  noticeId,
  unitId,
  applicantTypeLabel,
}: HousingDetailScreenProps) {
  const { data: unit, error, reload } = useHousingUnit(noticeId, unitId);

  function handleBackPress() {
    // 주소로 바로 들어온 경우에는 돌아갈 화면이 없어 공고 상세로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({ pathname: '/announcements/[id]', params: { id: noticeId } });
    }
  }

  function handleEvidencePress(documentId: string) {
    router.push({ pathname: '/documents/[documentId]', params: { documentId } });
  }

  let content;
  if (unit) {
    const { evidence } = unit;
    content = (
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* TODO(S15P31A303-345): 대표 사진이 생기면 바꾼다. 지금은 아이콘 자리만 둔다. */}
        <View style={styles.hero}>
          <Image source={require('@/assets/icons/house.svg')} style={styles.heroIcon} />
        </View>
        <View style={styles.body}>
          <View style={styles.header}>
            <Text style={styles.name}>{unit.name}</Text>
            <Text style={styles.address}>{unit.fullAddress}</Text>
            <Pressable accessibilityRole="link" onPress={handleBackPress}>
              <Text style={styles.noticeLink}>{`${unit.noticeTitle} ›`}</Text>
            </Pressable>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>주택형별 임대 조건</Text>
              <Text style={styles.sectionSubtitle}>
                {`내 신청 유형 ${applicantTypeLabel ?? '전체'} 기준 · 공고일 ${unit.noticeDate}`}
              </Text>
            </View>
            {unit.houseTypes.map((houseType) => (
              <HouseTypeCard
                key={houseType.code}
                houseType={houseType}
                applicantTypeLabel={applicantTypeLabel}
              />
            ))}
          </View>

          {unit.houseTypes.length > 0 ? (
            <DepositConversionCard
              houseTypes={unit.houseTypes}
              rules={unit.conversionRules}
              sourceText={unit.conversionSourceText}
            />
          ) : null}

          {unit.supplyInfo.length > 0 ? <SupplyInfoCard rows={unit.supplyInfo} /> : null}

          {evidence ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => handleEvidencePress(evidence.documentId)}
              style={({ pressed }) => [styles.evidence, pressed && styles.evidencePressed]}
            >
              <View style={styles.evidenceText}>
                <Text style={styles.evidenceLabel}>공고문 근거</Text>
                <Text
                  style={styles.evidenceTitle}
                >{`${evidence.pageLabel} · ${evidence.title}`}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    );
  } else if (error) {
    content = (
      <View style={styles.centered}>
        {/* TODO(S15P31A303-204·342): 공통 오류 컴포넌트가 생기면 바꾼다. */}
        <Text style={styles.message}>주택 정보를 불러오지 못했어요.</Text>
        <Button label="다시 시도" size="small" onPress={reload} />
      </View>
    );
  } else {
    content = (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <TopBar title="주택 상세" onBackPress={handleBackPress} />
      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[12],
  },
  message: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  scrollContent: {
    paddingBottom: spacing[40],
  },
  hero: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.housingHeroHeight,
    backgroundColor: colors.bgInfo,
  },
  heroIcon: {
    width: sizes.housingHeroIcon,
    height: sizes.housingHeroIcon,
  },
  body: {
    gap: spacing[24],
    paddingHorizontal: spacing[20],
    paddingTop: spacing[20],
  },
  header: {
    gap: fineSpacing[2],
  },
  name: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  address: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  noticeLink: {
    ...textStyles.caption12Medium,
    marginTop: fineSpacing[6],
    color: colors.textAccent,
  },
  section: {
    gap: spacing[12],
  },
  sectionHeader: {
    gap: fineSpacing[2],
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  sectionSubtitle: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  evidence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  evidencePressed: {
    backgroundColor: colors.divider,
  },
  evidenceText: {
    flex: 1,
    gap: fineSpacing[2],
  },
  evidenceLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  evidenceTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  chevron: {
    ...textStyles.body16Regular,
    color: colors.textSecondary,
  },
});
