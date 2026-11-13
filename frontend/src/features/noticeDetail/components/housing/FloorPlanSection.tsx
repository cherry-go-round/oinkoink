import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { FloorPlanItem } from '../../types';
import { FloorPlanViewer } from './FloorPlanViewer';

interface FloorPlanSectionProps {
  /** 고른 주택형의 평면도 */
  floorPlans: readonly FloorPlanItem[];
  /** 고른 탭의 주택형 이름(원문). 크게 보기 제목에 쓴다. 주택형 없는 탭이면 null */
  houseTypeLabel: string | null;
  /** 고른 주택형의 전용면적(A17). 크게 보기 제목을 평으로 셀 때 쓴다. 모르면 null */
  exclusiveAreaM2: number | null;
}

/** 이름표. 주택형이 없으면(한 장에 모든 형) 「단지 평면도」 */
function getFloorPlanTitle(plan: FloorPlanItem): string {
  return plan.houseType ?? '단지 평면도';
}

/**
 * 주택 상세 평면도 상자(Figma 주택 상세 확정 `2167:5251`). 고른 주택형의 평면도를 상자 안에서 좌우로 넘기고 오른쪽
 * 아래에 「1 / n」을 적는다. 누르면 그 장부터 크게 보기(`FloorPlanViewer`, -745)를 연다.
 * 이미지를 받은 평면도만 보인다. 이미지를 받지 못한 평면도(`imageUrl` 없음)는 원문 주소에도 그림이 없을 수 있어 빼고,
 * 보일 평면도가 없으면 같은 크기 상자 가운데에 흐린 글자 「평면도가 제공되지 않아요」만 적는다(-750).
 */
export function FloorPlanSection({
  floorPlans,
  houseTypeLabel,
  exclusiveAreaM2,
}: FloorPlanSectionProps) {
  // 크게 보기로 연 장 번호(이미지가 있는 평면도 기준). 닫혀 있으면 null
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const imagePlans = floorPlans.filter((plan): plan is FloorPlanItem & { imageUrl: string } =>
    Boolean(plan.imageUrl),
  );
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);

  // 넘기는 도중에도 가까운 장으로 「n / m」을 바꾼다. 웹은 넘기기 끝 이벤트가 없어 onScroll로 한다.
  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (width > 0) {
      setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    }
  }

  if (imagePlans.length === 0) {
    // 평면도가 없어도 같은 크기 상자를 두고 가운데에 흐린 글자만 적는다. 아래 공급 정보가 위로 당겨지지 않게
    return (
      <View style={[styles.box, styles.missing]}>
        <Text style={styles.emptyText}>평면도가 제공되지 않아요</Text>
      </View>
    );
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
          {imagePlans.map((plan, planIndex) => (
            <Pressable
              key={plan.fileId}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${getFloorPlanTitle(plan)} 평면도 크게 보기`}
              onPress={() => setViewerIndex(planIndex)}
              style={[styles.page, { width }]}
            >
              <Image source={{ uri: plan.imageUrl }} style={styles.image} contentFit="contain" />
            </Pressable>
          ))}
        </ScrollView>
        {imagePlans.length > 1 ? (
          <View style={styles.counter} pointerEvents="none">
            <Text
              style={styles.counterText}
            >{`${Math.min(index + 1, imagePlans.length)} / ${imagePlans.length}`}</Text>
          </View>
        ) : null}
      </View>
      {viewerIndex !== null ? (
        <FloorPlanViewer
          plans={imagePlans}
          initialIndex={viewerIndex}
          houseTypeLabel={houseTypeLabel}
          exclusiveAreaM2={exclusiveAreaM2}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}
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
  emptyText: {
    ...textStyles.body14Regular,
    color: colors.textMuted,
  },
});
