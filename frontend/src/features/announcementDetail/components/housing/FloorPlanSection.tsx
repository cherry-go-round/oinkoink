import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { FloorPlanItem } from '../../types';

interface FloorPlanSectionProps {
  /** 고른 주택형의 평면도 */
  floorPlans: readonly FloorPlanItem[];
}

/** 이름표. 주택형이 없으면(한 장에 모든 형) 「단지 평면도」 */
function getFloorPlanTitle(plan: FloorPlanItem): string {
  return plan.houseType ?? '단지 평면도';
}

/**
 * 주택 상세 평면도 상자(Figma 주택 상세 확정 `2167:5251`). 고른 주택형의 평면도를 상자 안에서 좌우로 넘기고 오른쪽
 * 아래에 「1 / n」을 적는다. 누르면 크게 본다(전체 화면·확대는 -745). 받지 못한 평면도는 원문 링크만 둔다.
 * 평면도가 없으면 「평면도가 없어요」.
 */
export function FloorPlanSection({ floorPlans }: FloorPlanSectionProps) {
  const [openedPlan, setOpenedPlan] = useState<FloorPlanItem | null>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);

  function handleSourcePress(plan: FloorPlanItem) {
    Linking.openURL(plan.sourceUrl).catch(() => undefined);
  }

  // 넘기는 도중에도 가까운 장으로 「n / m」을 바꾼다. 웹은 넘기기 끝 이벤트가 없어 onScroll로 한다.
  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (width > 0) {
      setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    }
  }

  if (floorPlans.length === 0) {
    return <Text style={styles.empty}>평면도가 없어요. 공고 원문에서 확인해 주세요.</Text>;
  }

  return (
    <>
      <View
        style={styles.box}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      >
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
        >
          {floorPlans.map((plan) =>
            plan.imageUrl ? (
              <Pressable
                key={plan.fileId}
                accessibilityRole="imagebutton"
                accessibilityLabel={`${getFloorPlanTitle(plan)} 평면도 크게 보기`}
                onPress={() => setOpenedPlan(plan)}
                style={[styles.page, { width }]}
              >
                <Image source={{ uri: plan.imageUrl }} style={styles.image} contentFit="contain" />
              </Pressable>
            ) : (
              <Pressable
                key={plan.fileId}
                accessibilityRole="link"
                onPress={() => handleSourcePress(plan)}
                style={[styles.page, styles.missing, { width }]}
              >
                <Text style={styles.missingText}>원문에서 평면도 보기</Text>
              </Pressable>
            ),
          )}
        </ScrollView>
        {floorPlans.length > 1 ? (
          <View style={styles.counter} pointerEvents="none">
            <Text
              style={styles.counterText}
            >{`${Math.min(index + 1, floorPlans.length)} / ${floorPlans.length}`}</Text>
          </View>
        ) : null}
      </View>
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
  box: {
    height: sizes.floorPlanBoxHeight,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  page: {
    height: '100%',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  missing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingText: {
    ...textStyles.caption12Medium,
    color: colors.textAccent,
  },
  counter: {
    position: 'absolute',
    right: fineSpacing[14],
    bottom: spacing[12],
    paddingHorizontal: spacing[8],
    paddingVertical: fineSpacing[3],
    borderRadius: radius.full,
    backgroundColor: colors.textPrimary,
  },
  counterText: {
    ...textStyles.caption11Medium,
    color: colors.textInverse,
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
