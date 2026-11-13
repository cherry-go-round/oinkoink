import { StyleSheet, Text, View } from 'react-native';

import { HouseLikeButton } from '@/features/houseLike/components/HouseLikeButton';
import { HouseLikeEntry } from '@/features/houseLike/components/HouseLikeEntry';
import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { findComplexForUnit, getUnitDisplayName } from '../../complexMap';
import { filterFloorPlansByHouseTypes } from '../../floorPlans';
import { useFloorPlans } from '../../hooks/useFloorPlans';
import { listPhotoSlides, listUnitPlansWithComplex } from '../../photoSlides';
import type { NoticeComplex, RecruitUnit, RecruitUnitsResponse } from '../../types';
import { ComplexLocationSection } from './ComplexLocationSection';
import { RecruitUnitCard } from './RecruitUnitCard';

interface HousingTabProps {
  noticeId: string;
  /** 보는 신청 구분. 찜(F1~F3)에도 같이 보낸다. 모르면 null */
  trackId: string | null;
  list: RecruitUnitsResponse;
  /** 기준이 되는 신청 유형 이름. 예: '청년'. 모르면 null */
  applicantTypeLabel: string | null;
  onUnitPress: (recruitUnitId: string) => void;
  /** A28 단지 위치. 단지 목록이 없거나 아직 못 받았으면 빈 배열 */
  complexes: NoticeComplex[];
  /** 찜 안내·실패 문구. 화면이 토스트로 띄운다 */
  onMessage: (message: string) => void;
  /** 이 공고에 저장한 주택의 모집단위(F1 `saved`, -594). 없으면 null */
  savedRecruitUnitId: string | null;
}

interface UnitGroup {
  /** 모집 구분 이름. 공고가 나누지 않았으면 null */
  name: string | null;
  units: RecruitUnit[];
}

/** 모집 구분별로 묶는다. 순서는 서버가 준 단지 순서에서 처음 나온 구분 순서다. */
function groupByRecruitGroup(units: RecruitUnit[]): UnitGroup[] {
  const groups: (UnitGroup & { id: string | null })[] = [];
  for (const unit of units) {
    const id = unit.recruitGroup?.id ?? null;
    const group = groups.find((candidate) => candidate.id === id);
    if (group) {
      group.units.push(unit);
    } else {
      groups.push({ id, name: unit.recruitGroup?.name ?? null, units: [unit] });
    }
  }
  return groups;
}

/**
 * 주택 탭(Figma `385:167`·`391:450`, A15). 보는 신청 유형에 배정된 주택(모집단위) 목록.
 * 모집 구분(예: 재공급)이 있으면 구분별 소제목 아래에 묶는다. 기관이 단지 위치를 주는 공고는 목록 위에
 * 단지 지도와 생활시설을 보여 준다(A28, -505). 머리 아래에 찜 개수로 바뀌는 월드컵 입구 한 줄을, 단지 카드마다
 * 찜 하트를 둔다(-593). 저장한 주택이 있으면 입구 줄 대신 저장한 주택 상자를 두고, 그 단지 카드는 맨 위에 띠와
 * 굵은 테두리로 보인다(-594).
 */
export function HousingTab({
  noticeId,
  trackId,
  list,
  applicantTypeLabel,
  onUnitPress,
  complexes,
  onMessage,
  savedRecruitUnitId,
}: HousingTabProps) {
  const basisText = `전체 ${list.totalUnitCount}곳 중 ${applicantTypeLabel ?? '전체'} 기준`;
  // 저장한 단지는 목록 맨 위로 올린다(06, -538 가정).
  const units = savedRecruitUnitId
    ? [
        ...list.units.filter((unit) => unit.recruitUnitId === savedRecruitUnitId),
        ...list.units.filter((unit) => unit.recruitUnitId !== savedRecruitUnitId),
      ]
    : list.units;
  const groups = groupByRecruitGroup(units);
  // 카드 대표 이미지의 평면도(A30, -739). 주택 상세와 같은 캐시라 공고마다 한 번 받는다. 실패하면 사진만 쓴다.
  const floorPlans = useFloorPlans(noticeId).data?.floorPlans ?? [];

  function findCoverImage(unit: RecruitUnit, complex: NoticeComplex | null) {
    // 평면도는 이 모집단위 주택형과 맞는 것만 쓴다(-749). 단지 이름 없는 여러 블록 공고에서 카드가 모두 같아지지 않게
    const unitPlans = filterFloorPlansByHouseTypes(
      listUnitPlansWithComplex(floorPlans, unit.name, complex),
      unit.houseTypes,
    );
    return listPhotoSlides(complex?.photo, unitPlans)[0];
  }
  const hasGroupNames = groups.some((group) => group.name !== null);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{`내가 신청할 수 있는 주택 ${list.units.length}곳`}</Text>
        <Text style={styles.basis}>{basisText}</Text>
      </View>
      {list.units.length > 0 ? (
        <HouseLikeEntry
          noticeId={noticeId}
          trackId={trackId}
          onSavedHousePress={onUnitPress}
          onMessage={onMessage}
        />
      ) : null}
      <ComplexLocationSection complexes={complexes} onMessage={onMessage} />
      {list.units.length === 0 ? (
        <Text style={styles.empty}>현재 선택한 신청 유형에 배정된 주택이 없어요.</Text>
      ) : (
        groups.map((group) => (
          <View key={group.name ?? 'none'} style={styles.group}>
            {hasGroupNames ? (
              <Text
                style={styles.groupTitle}
              >{`${group.name ?? '기타'} ${group.units.length}곳`}</Text>
            ) : null}
            <View style={styles.list}>
              {group.units.map((unit) => {
                const complex = findComplexForUnit(complexes, unit.name);
                const displayName = getUnitDisplayName(unit.name, complex?.name);
                return (
                  <RecruitUnitCard
                    key={unit.recruitUnitId}
                    unit={unit}
                    displayName={displayName}
                    isSaved={unit.recruitUnitId === savedRecruitUnitId}
                    coverImage={findCoverImage(unit, complex)}
                    supplyFrame={list.supplyFrame}
                    onPress={() => onUnitPress(unit.recruitUnitId)}
                    likeButton={
                      <HouseLikeButton
                        noticeId={noticeId}
                        trackId={trackId}
                        recruitUnitId={unit.recruitUnitId}
                        houseTypes={unit.houseTypes}
                        unitName={displayName}
                        onMessage={onMessage}
                      />
                    }
                  />
                );
              })}
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[20],
  },
  header: {
    gap: fineSpacing[2],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  basis: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  group: {
    gap: spacing[8],
  },
  groupTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  list: {
    gap: spacing[12],
  },
  empty: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
});
