import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { FloorPlanItem } from '../../types';

interface FloorPlanSectionProps {
  /** 이 모집단위의 평면도. 임대 조건 주택형 순서로 놓은 것 */
  floorPlans: readonly FloorPlanItem[];
}

/** 이름표. 주택형이 없으면(한 장에 모든 형) 「단지 평면도」 */
function getFloorPlanTitle(plan: FloorPlanItem): string {
  return plan.houseType ?? '단지 평면도';
}

/**
 * 주택 상세 「평면도」 칸(-628). 가로로 넘기는 평면도와 출처·원문 링크. 누르면 크게 본다. 받지 못한 평면도는
 * 이미지 대신 원문 링크만 둔다. 평면도가 없으면 「평면도가 없어요」.
 */
export function FloorPlanSection({ floorPlans }: FloorPlanSectionProps) {
  const [openedPlan, setOpenedPlan] = useState<FloorPlanItem | null>(null);

  function handleSourcePress(plan: FloorPlanItem) {
    Linking.openURL(plan.sourceUrl).catch(() => undefined);
  }

  if (floorPlans.length === 0) {
    return <Text style={styles.empty}>평면도가 없어요. 공고 원문에서 확인해 주세요.</Text>;
  }

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
      >
        {floorPlans.map((plan) => (
          <View key={plan.fileId} style={styles.card}>
            {plan.imageUrl ? (
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel={`${getFloorPlanTitle(plan)} 평면도 크게 보기`}
                onPress={() => setOpenedPlan(plan)}
              >
                <Image source={{ uri: plan.imageUrl }} style={styles.image} contentFit="contain" />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="link"
                onPress={() => handleSourcePress(plan)}
                style={[styles.image, styles.missingImage]}
              >
                <Text style={styles.missingText}>원문에서 평면도 보기</Text>
              </Pressable>
            )}
            <Text style={styles.title}>{getFloorPlanTitle(plan)}</Text>
            <Pressable accessibilityRole="link" onPress={() => handleSourcePress(plan)}>
              <Text style={styles.source}>{`출처: ${plan.sourceName} · 원문 보기`}</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
      <Modal
        visible={openedPlan !== null}
        animationType="fade"
        onRequestClose={() => setOpenedPlan(null)}
      >
        <SafeAreaView style={styles.viewer} edges={['top', 'bottom']}>
          <View style={styles.viewerHeader}>
            <Text style={styles.viewerTitle}>
              {openedPlan ? `${getFloorPlanTitle(openedPlan)} 평면도` : ''}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => setOpenedPlan(null)}>
              <Text style={styles.viewerClose}>닫기</Text>
            </Pressable>
          </View>
          {openedPlan?.imageUrl ? (
            <Image
              source={{ uri: openedPlan.imageUrl }}
              style={styles.viewerImage}
              contentFit="contain"
            />
          ) : null}
          {openedPlan ? (
            <Text style={styles.viewerSource}>{`출처: ${openedPlan.sourceName}`}</Text>
          ) : null}
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing[12],
  },
  card: {
    width: sizes.floorPlanCardWidth,
    gap: fineSpacing[6],
  },
  image: {
    width: sizes.floorPlanCardWidth,
    height: sizes.floorPlanImageHeight,
    borderRadius: radius[12],
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  missingImage: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgSubtle,
  },
  missingText: {
    ...textStyles.caption12Medium,
    color: colors.textAccent,
  },
  title: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  source: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  empty: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  viewer: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[20],
    paddingVertical: spacing[12],
  },
  viewerTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  viewerClose: {
    ...textStyles.body14Medium,
    color: colors.textAccent,
  },
  viewerImage: {
    flex: 1,
  },
  viewerSource: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
    paddingHorizontal: spacing[20],
    paddingVertical: spacing[12],
  },
});
