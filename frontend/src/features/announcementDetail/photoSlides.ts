// 주택 사진 묶음(-739). 단지 사진 한 장(A28·F1 `photo`)과 평면도(A30)를 넘겨 볼 장으로 만든다.

import type { PhotoSlide } from '@/components/PhotoPager';

import type { FloorPlanItem } from './types';

/** A28 `complexes[].photo`·F1 `complex.photo`의 같은 모양 */
export interface ComplexPhoto {
  fileId: string;
  label: string;
  url?: string | null;
  expiresAt?: string | null;
}

/** 평면도 이름. 주택형이 없으면(한 장에 모든 형) 「단지 평면도」 */
export function getFloorPlanName(plan: FloorPlanItem): string {
  return plan.houseType ? `${plan.houseType} 평면도` : '단지 평면도';
}

/**
 * 넘겨 볼 장. 단지 사진이 먼저, 평면도는 받은 순서대로 뒤다. 주소가 없는(서명하지 못했거나 받지 못한) 사진·평면도는
 * 뺀다. 평면도 캡션에는 주택형과 출처를 적는다(-623 출처 표기).
 */
export function listPhotoSlides(
  photo: ComplexPhoto | null | undefined,
  floorPlans: readonly FloorPlanItem[],
): PhotoSlide[] {
  const slides: PhotoSlide[] = [];
  if (photo?.url) {
    slides.push({
      key: photo.fileId,
      uri: photo.url,
      label: photo.label || '단지 사진',
      caption: null,
      fit: 'cover',
    });
  }
  for (const plan of floorPlans) {
    if (plan.imageUrl) {
      slides.push({
        key: plan.fileId,
        uri: plan.imageUrl,
        label: getFloorPlanName(plan),
        caption: `${getFloorPlanName(plan)} · 출처: ${plan.sourceName}`,
        fit: 'contain',
      });
    }
  }
  return slides;
}
