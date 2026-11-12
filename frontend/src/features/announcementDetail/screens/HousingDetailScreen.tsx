import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { Toast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { EvidenceSheet } from '@/features/evidence/components/EvidenceSheet';
import { getDocumentRouteParams } from '@/features/evidence/routeParams';
import type { EvidenceItem, EvidenceSubject } from '@/features/evidence/types';
import { HouseLikeButton } from '@/features/houseLike/components/HouseLikeButton';
import { useHouseLikes } from '@/features/houseLike/hooks/useHouseLikes';
import { findHouseLike } from '@/features/houseLike/likeEntry';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getHouseTypeAreaLabel } from '../areaUnit';
import { findComplexForUnit } from '../complexMap';
import { ComplexExplorer } from '../components/housing/ComplexExplorer';
import { FloorPlanSection } from '../components/housing/FloorPlanSection';
import { HouseTypeTabs } from '../components/housing/HouseTypeTabs';
import { HousingDetailHeader } from '../components/housing/HousingDetailHeader';
import { RentAmountBox } from '../components/housing/RentAmountBox';
import { SupplyInfoCard, type SupplyInfoRow } from '../components/housing/SupplyInfoCard';
import { useAreaUnit } from '../hooks/useAreaUnit';
import { useDepositConversions } from '../hooks/useDepositConversions';
import { useFloorPlans } from '../hooks/useFloorPlans';
import { useHousingUnit } from '../hooks/useHousingUnit';
import { useNoticeComplexes } from '../hooks/useNoticeComplexes';
import { sortFloorPlansByRows } from '../floorPlans';
import {
  findGroupConversion,
  findLikeHouseType,
  listGroupFloorPlans,
  listHouseTypeGroups,
} from '../housingTypes';
import { listUnitPlansWithComplex } from '../photoSlides';
import { getLeaseTermText, getRentRowTitle, getScheduleDateText } from '../labels';
import type { HousingUnitDetail, RentConditionRow } from '../types';

/** 주택형을 바꿀 때 금액 상자·평면도가 바뀌는 시간(Figma 동작 주석 ①) */
const HOUSE_TYPE_FADE_DURATION = 150;

interface HousingDetailScreenProps {
  noticeId: string;
  recruitUnitId: string;
  /** 보던 신청 구분. 모르면 null(공고 전체 행) */
  trackId: string | null;
  /** 모집호수·기준 문구에 쓰는 신청 유형 이름. 예: '청년'. 모르면 null */
  applicantTypeLabel: string | null;
}

/** 공급 정보 줄. 공급유형 = A14, 최대 거주기간 = A17 `leaseTerm`, 입주 예정 = A16 `MOVE_IN`, 전체 모집호수 = A15 `houseCount`. */
function getSupplyInfoRows(
  detail: HousingUnitDetail,
  applicantTypeLabel: string | null,
): SupplyInfoRow[] {
  const supplyType = [detail.summary.supplyTypeName, applicantTypeLabel]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
  const leaseTerm = getLeaseTermText(
    detail.rentConditions.rows.find((row) => row.leaseTerm !== null)?.leaseTerm ?? null,
  );
  const houseCount = detail.unit?.houseCount ?? null;
  return [
    supplyType ? { label: '공급유형', value: supplyType } : null,
    leaseTerm ? { label: '최대 거주기간', value: leaseTerm } : null,
    detail.moveInEvent
      ? { label: '입주 예정', value: getScheduleDateText(detail.moveInEvent) }
      : null,
    houseCount !== null
      ? { label: '전체 모집호수', value: `${houseCount.toLocaleString()}호` }
      : null,
  ].filter((row): row is SupplyInfoRow => row !== null);
}

/**
 * 주택 상세(Figma 「NTC-05·06 주택 상세 · 확정 (11/12 새 버전)」 `2164:5189`, -744).
 * 헤더(이름·지역·요약 알약) → 주택형별 임대 조건(주택형 탭 + 고른 주택형의 금액 상자·평면도) → 공급 정보 →
 * 위치·주변 시설. 주택형 하나를 고르면 금액·보증금 전환·평면도가 같이 바뀐다. 위치는 이 모집단위에 맞는 기관
 * 단지(A28)가 하나로 정해질 때만 보인다(-505). 임대조건 행의 공고문 근거는 A8 `RENT_CONDITION`으로 연다.
 */
export function HousingDetailScreen({
  noticeId,
  recruitUnitId,
  trackId,
  applicantTypeLabel,
}: HousingDetailScreenProps) {
  const { data: detail, error, reload } = useHousingUnit(noticeId, recruitUnitId, trackId);
  // 위치(A28)는 부가 정보라 실패하면 칸만 뺀다. 주택 탭에서 이미 받았으면 다시 부르지 않는다.
  const complexesRequest = useNoticeComplexes(noticeId);
  const unitName = detail?.unit?.name ?? null;
  const unitComplex = useMemo(
    () =>
      unitName && complexesRequest.data
        ? findComplexForUnit(complexesRequest.data.complexes, unitName)
        : null,
    [unitName, complexesRequest.data],
  );
  const unitComplexes = useMemo(() => (unitComplex ? [unitComplex] : []), [unitComplex]);
  // 평면도(A30)도 부가 정보라 실패하면 칸만 뺀다.
  const floorPlansRequest = useFloorPlans(noticeId);
  const rentRows = detail?.rentConditions.rows;
  const unitHouseTypes = detail?.unit?.houseTypes;
  const unitFloorPlans = useMemo(
    () =>
      floorPlansRequest.data
        ? sortFloorPlansByRows(
            listUnitPlansWithComplex(floorPlansRequest.data.floorPlans, unitName, unitComplex, [
              ...(unitHouseTypes ?? []),
              ...(rentRows ?? []).map((row) => row.houseType),
            ]),
            rentRows ?? [],
          )
        : null,
    [floorPlansRequest.data, unitName, unitComplex, unitHouseTypes, rentRows],
  );
  // 보증금 전환(A18). 전환 가능한 행이 있을 때만, 임대 조건 표와 따로 부른다(실패해도 표는 보인다).
  const hasConvertibleRow =
    detail?.rentConditions.rows.some((row) => row.conversionAvailable) ?? false;
  const conversionsRequest = useDepositConversions(noticeId, recruitUnitId, trackId, detail);
  const houseTypeGroups = useMemo(
    () => (detail ? listHouseTypeGroups(detail.rentConditions.rows, unitHouseTypes ?? []) : []),
    [detail, unitHouseTypes],
  );
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const selectedGroup =
    houseTypeGroups.find((group) => group.key === selectedGroupKey) ?? houseTypeGroups[0] ?? null;
  // 찜한 주택형 탭 옆 작은 하트(-751). 탭마다 찜할 A15 주택형을 정확히 하나로 맞추고, 못 맞추면 작은 하트만 뺀다.
  const { data: likesData } = useHouseLikes(noticeId, trackId);
  const likeHouseTypes = useMemo(
    () =>
      new Map(
        houseTypeGroups.map((group) => [
          group.key,
          findLikeHouseType(group.key, unitHouseTypes ?? [], houseTypeGroups.length),
        ]),
      ),
    [houseTypeGroups, unitHouseTypes],
  );
  // 면적 단위(-748). 탭 이름만 바꾸고, 앱이 켜져 있는 동안 다른 주택 상세에도 유지한다.
  const { areaUnit, toggleAreaUnit } = useAreaUnit();
  const houseTypeTabs = houseTypeGroups.map(({ key, label, row }) => {
    const likeHouseType = likeHouseTypes.get(key) ?? null;
    return {
      key,
      label: getHouseTypeAreaLabel(label, areaUnit, row.exclusiveAreaM2),
      isLiked:
        likeHouseType !== null &&
        findHouseLike(likesData?.likes ?? [], recruitUnitId, likeHouseType) !== undefined,
    };
  });
  // 주택형을 바꾸면 금액 상자·평면도를 새로 나타나게 한다.
  const [groupOpacity] = useState(() => new Animated.Value(1));
  // 근거 시트로 보는 임대조건. RN Modal은 다음 화면 위에 남으므로 원문 뷰어로 가기 전에 숨기고, 돌아오면 다시 보인다.
  const [evidenceSubject, setEvidenceSubject] = useState<EvidenceSubject | null>(null);
  const [isEvidenceSheetHidden, setIsEvidenceSheetHidden] = useState(false);
  // 찜 하트 안내(-593)
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const hideToastMessage = useCallback(() => setToastMessage(null), []);

  useFocusEffect(
    useCallback(() => {
      setIsEvidenceSheetHidden(false);
    }, []),
  );

  function handleEvidencePress(row: RentConditionRow) {
    setEvidenceSubject({
      subjectType: 'RENT_CONDITION',
      subjectId: row.rentConditionId,
      title: `임대 조건 · ${getRentRowTitle(row)}`,
      result: null,
      assessmentId: null,
      noticeId,
    });
  }

  function handleGroupSelect(key: string) {
    if (key === selectedGroup?.key) {
      return;
    }
    setSelectedGroupKey(key);
    groupOpacity.setValue(0);
    Animated.timing(groupOpacity, {
      toValue: 1,
      duration: HOUSE_TYPE_FADE_DURATION,
      useNativeDriver: true,
    }).start();
  }

  function handleEvidenceDocumentOpen(subject: EvidenceSubject, item: EvidenceItem) {
    setIsEvidenceSheetHidden(true);
    router.push({
      pathname: '/documents/[documentId]',
      params: { ...getDocumentRouteParams(subject, item) },
    });
  }

  function handleBackPress() {
    // 주소로 바로 들어온 경우에는 돌아갈 화면이 없어 공고 상세로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({ pathname: '/announcements/[id]', params: { id: noticeId } });
    }
  }

  let content;
  if (detail) {
    const { summary, unit } = detail;
    const supplyInfoRows = getSupplyInfoRows(detail, applicantTypeLabel);
    const supplyTypeText = [summary.supplyTypeName, applicantTypeLabel]
      .filter((part): part is string => Boolean(part))
      .join(' · ');
    const pills = [
      supplyTypeText,
      unit?.houseCount != null ? `총 ${unit.houseCount.toLocaleString()}호` : '',
      houseTypeGroups.length > 1 ? `주택형 ${houseTypeGroups.length}개` : '',
    ].filter((pill) => pill !== '');
    const selectedConversion =
      selectedGroup && conversionsRequest.data
        ? (findGroupConversion(selectedGroup, conversionsRequest.data)?.conversion ?? null)
        : null;
    const isConversionLoading =
      hasConvertibleRow && !conversionsRequest.data && !conversionsRequest.error;
    content = (
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <HousingDetailHeader
          name={unit?.name ?? '주택 정보'}
          regionLabel={unit?.regionLabel ?? null}
          pills={pills}
        />

        <Text style={[styles.sectionTitle, styles.rentTitle]}>주택형별 임대 조건</Text>
        {selectedGroup ? (
          <>
            <HouseTypeTabs
              tabs={houseTypeTabs}
              selectedKey={selectedGroup.key}
              onSelect={handleGroupSelect}
              areaUnit={areaUnit}
              onAreaUnitPress={toggleAreaUnit}
            />
            {/* 주택형을 바꾸면 상자를 새로 그려 보증금 전환이 「기본」으로 돌아간다(Figma 동작 주석 ③). */}
            <Animated.View style={[styles.houseType, { opacity: groupOpacity }]}>
              <RentAmountBox
                key={`${selectedGroup.key}-amount`}
                row={selectedGroup.row}
                conversion={selectedConversion}
                isConversionLoading={isConversionLoading}
                applicantTypeLabel={applicantTypeLabel}
                onEvidencePress={() => handleEvidencePress(selectedGroup.row)}
              />
              {unitFloorPlans ? (
                <FloorPlanSection
                  key={`${selectedGroup.key}-plans`}
                  floorPlans={listGroupFloorPlans(selectedGroup, unitFloorPlans)}
                  exclusiveAreaM2={selectedGroup.row.exclusiveAreaM2}
                />
              ) : null}
            </Animated.View>
          </>
        ) : (
          <Text style={[styles.empty, styles.sectionBody]}>
            임대 조건을 확인하지 못했어요. 공고 원문에서 확인해 주세요.
          </Text>
        )}

        {supplyInfoRows.length > 0 ? (
          <View style={styles.section}>
            <SupplyInfoCard rows={supplyInfoRows} />
          </View>
        ) : null}

        {unitComplex ? (
          <View style={[styles.section, styles.sectionGap]}>
            <Text style={styles.sectionTitle}>위치·주변 시설</Text>
            <ComplexExplorer complexes={unitComplexes} onMessage={setToastMessage} />
          </View>
        ) : null}
      </ScrollView>
    );
  } else if (error) {
    content = <ErrorState error={error} onRetryPress={reload} />;
  } else {
    content = (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <TopBar title="주택 상세" variant="page" onBackPress={handleBackPress}>
        {/* 찜 하트(-593·-751). 단지 단위이고, 누르면 주택형 찜 시트(「완료」 때 저장)다. 주택 탭 카드와 같은 규칙. */}
        {unitName ? (
          <HouseLikeButton
            noticeId={noticeId}
            trackId={trackId}
            recruitUnitId={recruitUnitId}
            houseTypes={detail?.unit?.houseTypes ?? []}
            unitName={unitName}
            onMessage={setToastMessage}
          />
        ) : null}
      </TopBar>
      {content}
      {toastMessage ? (
        <Toast message={toastMessage} bottomOffset={spacing[24]} onHide={hideToastMessage} />
      ) : null}
      {evidenceSubject && !isEvidenceSheetHidden ? (
        <EvidenceSheet
          key={evidenceSubject.subjectId}
          subject={evidenceSubject}
          onOpenDocument={(item) => handleEvidenceDocumentOpen(evidenceSubject, item)}
          onClose={() => setEvidenceSubject(null)}
        />
      ) : null}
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
  scrollContent: {
    paddingBottom: spacing[40],
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  // 섹션 사이 위 여백 32(Figma), 좌우 20
  rentTitle: {
    paddingTop: spacing[32],
    paddingHorizontal: spacing[20],
  },
  houseType: {
    gap: spacing[12],
    paddingTop: spacing[20],
    paddingHorizontal: spacing[20],
  },
  section: {
    paddingTop: spacing[32],
    paddingHorizontal: spacing[20],
  },
  sectionGap: {
    gap: spacing[12],
  },
  sectionBody: {
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
  },
  empty: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
});
