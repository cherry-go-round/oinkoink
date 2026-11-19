import { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { FadeInView } from '@/components/FadeInView';
import { HouseLikeButton } from '@/features/houseLike/components/HouseLikeButton';
import { HouseLikeEntry } from '@/features/houseLike/components/HouseLikeEntry';
import { getCardEntrance } from '@/features/notice/motion';
import { useCrossfadeText } from '@/hooks/useCrossfadeText';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { findComplexForUnit, getUnitDisplayName } from '../../complexMap';
import { getHousingTabList, listHousingPins } from '../../housingTabList';
import type { ApplicantType, NoticeComplex, RecruitUnit, RecruitUnitsResponse } from '../../types';
import { HousingFoldList } from './HousingFoldList';
import { HousingMapView } from './HousingMapView';
import { HousingViewSwitch, type HousingView } from './HousingViewSwitch';
import { RecruitUnitCard } from './RecruitUnitCard';

/** 목록 ↔ 지도 내용 크로스페이드(Figma 주택 탭 확정 주석 ②): 150ms */
const SWITCH_FADE_DURATION = 150;

interface HousingTabProps {
  noticeId: string;
  /** 보는 신청 구분. 찜(F1~F3)에도 같이 보낸다. 모르면 null */
  trackId: string | null;
  /** 공고 전체 모집단위(A15 신청 구분 없이) */
  allList: RecruitUnitsResponse;
  /** 내 신청 구분 모집단위(A15 trackId). 신청 구분을 모르면 null(전체를 모두 위에 둔다) */
  offeredList: RecruitUnitsResponse | null;
  /** 기준이 되는 신청 유형 이름. 예: '청년'. 모르면 null */
  applicantTypeLabel: string | null;
  /** 월드컵 대결 카드 시설 칸을 가르는 신청 유형 코드(-790). 모르면 null */
  applicantType: ApplicantType | null;
  onUnitPress: (recruitUnitId: string) => void;
  /** A28 단지 위치(지도 핀 좌표). 단지 목록이 없거나 아직 못 받았으면 빈 배열 */
  complexes: NoticeComplex[];
  /** 찜 안내·실패 문구. 화면이 토스트로 띄운다 */
  onMessage: (message: string) => void;
  /** 이 공고에 저장한 주택의 모집단위(F1 `saved`, -594). 없으면 null */
}

/**
 * 주택 탭(Figma 주택 탭 확정 `2271:19668`, -766). 「모집 주택 N」 → 「목록 | 지도」 → 목록 또는 지도 → 찜·월드컵 입구.
 * 단지가 1개면 「목록 | 지도」 없이 목록만 둔다(11/15).
 * 목록은 내 신청 유형 모집이 있는 주택을 모집 구분(예: 재공급)별로 위에 두고, 없는 주택은 맨 아래 한 줄로 접는다.
 * 지도는 처음 열 때 한 번 불러오고 목록과 오가도 유지한다(고른 핀 유지). 저장한 주택은 목록 맨 위에 띠와
 * 굵은 테두리로 보인다(-594).
 */
export function HousingTab({
  noticeId,
  trackId,
  allList,
  offeredList,
  applicantTypeLabel,
  applicantType,
  onUnitPress,
  complexes,
  onMessage,
}: HousingTabProps) {
  const isReduceMotion = useReduceMotion();
  const [view, setView] = useState<HousingView>('list');
  const [hasOpenedMap, setHasOpenedMap] = useState(false);
  const [contentOpacity] = useState(() => new Animated.Value(1));
  const list = useMemo(
    () => getHousingTabList(allList.units, offeredList?.units ?? null),
    [allList.units, offeredList],
  );
  const pins = useMemo(() => listHousingPins(list, complexes), [list, complexes]);
  const count = useCrossfadeText(String(list.totalCount), isReduceMotion);
  const supplyFrame = (offeredList ?? allList).supplyFrame;
  const typeName = applicantTypeLabel ? `${applicantTypeLabel} 유형` : '내 유형';
  const hasOfferedUnits = list.offeredGroups.length > 0;
  // 단지가 1개면 지도로 볼 것이 없어 「목록 | 지도」 없이 목록만 둔다(위치는 주택 상세에 있다, 11/15)
  const canSwitchView = list.totalCount >= 2;
  // 전환이 없으면 지도를 보던 중이었어도 목록을 보인다
  const shownView: HousingView = canSwitchView ? view : 'list';

  useEffect(() => {
    contentOpacity.setValue(0);
    const animation = Animated.timing(contentOpacity, {
      toValue: 1,
      duration: SWITCH_FADE_DURATION,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [contentOpacity, view]);

  function handleViewChange(nextView: HousingView) {
    if (nextView === 'map') {
      setHasOpenedMap(true);
    }
    setView(nextView);
  }

  // 코드뿐인 모집단위 이름에는 기관 단지명을 붙여 보인다(-767). 찜 키는 이름이 아니라 모집단위 id다
  function getDisplayName(unit: RecruitUnit): string {
    return getUnitDisplayName(
      unit.name,
      findComplexForUnit(complexes, unit.name, unit.complexIndex ?? null, unit.regionLabel)?.name,
    );
  }

  function renderLikeButton(unit: RecruitUnit) {
    return (
      <HouseLikeButton
        noticeId={noticeId}
        trackId={trackId}
        applicantType={applicantType}
        recruitUnitId={unit.recruitUnitId}
        houseTypes={unit.houseTypes}
        houseTypeKeys={unit.houseTypeKeys}
        unitName={getDisplayName(unit)}
        onMessage={onMessage}
      />
    );
  }

  let cardIndex = 0;
  const listContent = (
    <View style={styles.list}>
      {hasOfferedUnits ? (
        list.offeredGroups.map((group) => (
          <View key={group.name ?? 'none'} style={styles.group}>
            {list.hasGroupNames ? (
              <Text style={styles.groupTitle}>
                {group.name ?? '기타'} <Text style={styles.groupCount}>{group.units.length}</Text>
              </Text>
            ) : null}
            {group.units.map((unit) => {
              const entrance = getCardEntrance(cardIndex);
              cardIndex += 1;
              return (
                <FadeInView
                  key={unit.recruitUnitId}
                  delay={entrance.delay}
                  isLifted={entrance.isLifted}
                >
                  <RecruitUnitCard
                    unit={unit}
                    displayName={getDisplayName(unit)}
                    supplyFrame={supplyFrame}
                    onPress={() => onUnitPress(unit.recruitUnitId)}
                    likeButton={renderLikeButton(unit)}
                  />
                </FadeInView>
              );
            })}
          </View>
        ))
      ) : (
        <Text style={styles.empty}>현재 선택한 신청 유형에 배정된 주택이 없어요.</Text>
      )}
      {list.notOfferedUnits.length > 0 ? (
        <HousingFoldList
          label={`${typeName}으로는 신청할 수 없는 주택`}
          count={list.notOfferedUnits.length}
        >
          {list.notOfferedUnits.map((unit) => (
            <RecruitUnitCard
              key={unit.recruitUnitId}
              unit={unit}
              displayName={getDisplayName(unit)}
              isOffered={false}
              supplyFrame={allList.supplyFrame}
              onPress={() => onUnitPress(unit.recruitUnitId)}
              likeButton={null}
            />
          ))}
        </HousingFoldList>
      ) : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>모집 주택</Text>
        <Animated.Text style={[styles.count, { opacity: count.opacity }]}>
          {count.text}
        </Animated.Text>
      </View>
      {canSwitchView ? <HousingViewSwitch view={view} onChange={handleViewChange} /> : null}
      {hasOfferedUnits ? (
        <HouseLikeEntry
          slot="box"
          noticeId={noticeId}
          trackId={trackId}
          applicantType={applicantType}
          onSavedHousePress={onUnitPress}
          onMessage={onMessage}
          pickSource={{
            list,
            getDisplayName,
            foldLabel: `${typeName}으로는 신청할 수 없는 주택`,
          }}
        />
      ) : null}
      <Animated.View style={{ opacity: contentOpacity }}>
        {shownView === 'list' ? listContent : null}
        {hasOpenedMap ? (
          <View style={shownView === 'map' ? undefined : styles.hidden}>
            <HousingMapView
              list={list}
              pins={pins}
              supplyFrame={supplyFrame}
              notOfferedNote={`${typeName}으로는 신청할 수 없어요`}
              onUnitPress={onUnitPress}
              getDisplayName={getDisplayName}
              renderLikeButton={renderLikeButton}
            />
          </View>
        ) : null}
      </Animated.View>
      {hasOfferedUnits ? (
        <HouseLikeEntry
          slot="band"
          noticeId={noticeId}
          trackId={trackId}
          applicantType={applicantType}
          onSavedHousePress={onUnitPress}
          onMessage={onMessage}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[20],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: fineSpacing[6],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  count: {
    ...textStyles.title18Bold,
    color: colors.countAccent,
  },
  list: {
    gap: spacing[20],
  },
  group: {
    gap: spacing[12],
  },
  groupTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  groupCount: {
    color: colors.textMuted,
  },
  empty: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  hidden: {
    display: 'none',
  },
});
