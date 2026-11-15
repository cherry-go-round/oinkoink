// 주택 사진 묶음(-739). 단지 사진 한 장(A28·F1 `photo`)과 평면도(A30)를 넘겨 볼 장으로 만든다.

import type { PhotoSlide } from '@/components/PhotoPager';

import { listPlansByHouseType, listUnitFloorPlans } from './floorPlans';
import type { FloorPlanItem, NoticeComplex } from './types';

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

/**
 * 모집단위의 평면도. 서버가 이 단지 순번(`complexIndex`, -785)을 붙인 평면도가 있으면 그것을 쓴다(동탄처럼 블록이 여럿인
 * 공고에서 다른 블록 평면도가 섞이지 않는다). 없으면 이름으로 고른 평면도(`listUnitFloorPlans`)를, 그것도 없으면, 이 모집단위에 이은 단지(A28,
 * `findComplexForUnit`)의 이름과 같은 평면도를 쓴다. 모집단위 이름이 단지 이름과 달라도(「영구임대주택 (서하로194번길 6)」
 * ↔ 「광주 오치1」) 공고의 단지가 하나면 그 단지로 이어지기 때문이다. `houseTypes`(모집단위·임대 조건 주택형)로
 * 주택형이 맞는 평면도만 남긴다(-743, `listUnitFloorPlans`). 이름이 달라도 저장된 주택형 키(`houseTypeKeys`, -799)가
 * 같으면 맞다고 본다. 찜 카드(F1 `complex`)도 같은 규칙을 쓴다(-767).
 */
export function listUnitPlansWithComplex(
  floorPlans: readonly FloorPlanItem[],
  unitName: string | null,
  complex: Pick<NoticeComplex, 'name' | 'complexIndex'> | null,
  houseTypes: readonly (string | null)[] = [],
  houseTypeKeys: readonly (string | null | undefined)[] = [],
): FloorPlanItem[] {
  // 서버가 단지 순번을 붙인 평면도(-785)가 이 단지 것이면 그것만 쓴다. 이름 맞추기보다 먼저다
  const complexIndex = complex?.complexIndex;
  if (complexIndex !== undefined) {
    const linkedPlans = floorPlans.filter((plan) => plan.complexIndex === complexIndex);
    if (linkedPlans.length > 0) {
      return listPlansByHouseType(linkedPlans, houseTypes, houseTypeKeys);
    }
  }
  const plans = listUnitFloorPlans(floorPlans, unitName, houseTypes, houseTypeKeys);
  if (plans.length > 0 || !complex?.name) {
    return plans;
  }
  return listUnitFloorPlans(
    floorPlans.filter((plan) => plan.complexName === complex.name),
    complex.name,
    houseTypes,
    houseTypeKeys,
  );
}
