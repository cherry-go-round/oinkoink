import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { PhotoPager } from '@/components/PhotoPager';
import { listPhotoSlides } from '@/features/announcementDetail/photoSlides';
import type { FloorPlanItem } from '@/features/announcementDetail/types';
import { radius } from '@/theme/spacing';

import type { HouseLike } from '../types';

interface HousePhotoProps {
  house: HouseLike;
  /** 이 카드의 평면도(`findCardFloorPlan`). 없으면 undefined */
  floorPlan?: FloorPlanItem;
  style?: StyleProp<ViewStyle>;
}

/**
 * 월드컵 카드 사진 자리. F1 `complex.photo`(LH 단지 사진, 서명 주소 5분)와 이 주택형 평면도(A30)를 넘겨 본다(-739).
 * 둘 다 없으면 집 아이콘. 594 열린 질문 3(평면도로 대신하지 않음)은 QA 피드백(11/12)으로 바꿨다.
 */
export function HousePhoto({ house, floorPlan, style }: HousePhotoProps) {
  const slides = listPhotoSlides(house.complex?.photo, floorPlan ? [floorPlan] : []);
  return <PhotoPager slides={slides} style={[styles.container, style]} />;
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radius[12],
  },
});
