import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { PhotoPager } from '@/components/PhotoPager';
import { Toast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { Icon } from '@/components/Icon';
import { LinkLabel } from '@/components/LinkLabel';
import { EvidenceSheet } from '@/features/evidence/components/EvidenceSheet';
import { getDocumentRouteParams } from '@/features/evidence/routeParams';
import type { EvidenceItem, EvidenceSubject } from '@/features/evidence/types';
import { HouseLikeButton } from '@/features/houseLike/components/HouseLikeButton';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatDotDate } from '@/utils/date';

import { findComplexForUnit } from '../complexMap';
import { ComplexExplorer } from '../components/housing/ComplexExplorer';
import { DepositConversionCard } from '../components/housing/DepositConversionCard';
import { FloorPlanSection } from '../components/housing/FloorPlanSection';
import { HouseTypeCard } from '../components/housing/HouseTypeCard';
import { SupplyInfoCard, type SupplyInfoRow } from '../components/housing/SupplyInfoCard';
import { useDepositConversions } from '../hooks/useDepositConversions';
import { useFloorPlans } from '../hooks/useFloorPlans';
import { useHousingUnit } from '../hooks/useHousingUnit';
import { useNoticeComplexes } from '../hooks/useNoticeComplexes';
import { sortFloorPlansByRows } from '../floorPlans';
import { listPhotoSlides, listUnitPlansWithComplex } from '../photoSlides';
import { getLeaseTermText, getRentRowTitle, getScheduleDateText } from '../labels';
import type { DepositConversionDirection, HousingUnitDetail, RentConditionRow } from '../types';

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
 * 주택 상세(Figma `396:285`). 대표 이미지 자리 → 이름·지역 → 위치·주변 시설 → 주택형별 임대 조건 → 평면도 → 보증금
 * 전환 → 공급 정보. 위치는 이 모집단위에 맞는 기관 단지(A28)가 하나로 정해질 때만 보인다(-505). 평면도(A30, -628)는
 * 이 모집단위 단지의 것만 임대 조건 주택형 순서로 놓고 출처·원문 링크를 붙인다. 임대조건 행의 공고문 근거는 A8
 * `RENT_CONDITION`으로 연다.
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
  const heroSlides = useMemo(
    () => listPhotoSlides(unitComplex?.photo, unitFloorPlans ?? []),
    [unitComplex, unitFloorPlans],
  );
  // 보증금 전환(A18). 전환 가능한 행이 있을 때만, 임대 조건 표와 따로 부른다(실패해도 표는 보인다).
  const hasConvertibleRow =
    detail?.rentConditions.rows.some((row) => row.conversionAvailable) ?? false;
  const conversionsRequest = useDepositConversions(noticeId, recruitUnitId, trackId, detail);
  const [isOtherRowsOpen, setIsOtherRowsOpen] = useState(false);
  // 근거 시트로 보는 임대조건. RN Modal은 다음 화면 위에 남으므로 원문 뷰어로 가기 전에 숨기고, 돌아오면 다시 보인다.
  const [evidenceSubject, setEvidenceSubject] = useState<EvidenceSubject | null>(null);
  const [isEvidenceSheetHidden, setIsEvidenceSheetHidden] = useState(false);
  // 찜 하트 안내(-593)
  const [likeMessage, setLikeMessage] = useState<string | null>(null);
  const hideLikeMessage = useCallback(() => setLikeMessage(null), []);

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

  function handleConversionEvidencePress(houseType: string, direction: DepositConversionDirection) {
    if (!direction.conversionRuleId) {
      return;
    }
    setEvidenceSubject({
      subjectType: 'CONVERSION_RULE',
      subjectId: direction.conversionRuleId,
      title: `보증금 전환 · ${houseType}`,
      result: null,
      assessmentId: null,
      noticeId,
    });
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
    const { summary, unit, rentConditions } = detail;
    // 내 조건에 해당하지 않는 행은 아래에 접어 둔다. 판정 기록이 없으면(appliesToMe null) 모두 보인다.
    const myRows = rentConditions.rows.filter((row) => row.condition?.appliesToMe !== 'FALSE');
    const otherRows = rentConditions.rows.filter((row) => row.condition?.appliesToMe === 'FALSE');
    const noticeDateText = rentConditions.noticeDate
      ? `공고일 ${formatDotDate(rentConditions.noticeDate)}`
      : '공고문 기준';
    const supplyInfoRows = getSupplyInfoRows(detail, applicantTypeLabel);
    content = (
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* 단지 사진(A28)과 이 모집단위 평면도(A30)를 넘겨 본다(-739). 둘 다 없으면 집 아이콘 */}
        <PhotoPager slides={heroSlides} style={styles.hero} iconSize={sizes.housingHeroIcon} />
        <View style={styles.body}>
          <View style={styles.header}>
            <Text style={styles.name}>{unit?.name ?? '주택 정보'}</Text>
            {unit?.regionLabel ? <Text style={styles.address}>{unit.regionLabel}</Text> : null}
            <Pressable accessibilityRole="link" onPress={handleBackPress}>
              <LinkLabel label={summary.title} style={styles.noticeLink} />
            </Pressable>
          </View>

          {unitComplex ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>위치·주변 시설</Text>
              <ComplexExplorer complexes={unitComplexes} />
            </View>
          ) : null}

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>주택형별 임대 조건</Text>
              <Text style={styles.sectionSubtitle}>
                {`내 신청 유형 ${applicantTypeLabel ?? '전체'} 기준 · ${noticeDateText}`}
              </Text>
            </View>
            {rentConditions.rows.length === 0 ? (
              <Text style={styles.empty}>
                임대 조건을 확인하지 못했어요. 공고 원문에서 확인해 주세요.
              </Text>
            ) : null}
            {myRows.map((row) => (
              <HouseTypeCard
                key={row.rentConditionId}
                row={row}
                applicantTypeLabel={applicantTypeLabel}
                onEvidencePress={() => handleEvidencePress(row)}
              />
            ))}
            {otherRows.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: isOtherRowsOpen }}
                onPress={() => setIsOtherRowsOpen((isOpen) => !isOpen)}
                style={styles.otherRowsToggle}
              >
                <Text style={styles.otherRowsLabel}>
                  {isOtherRowsOpen
                    ? '내 조건에 해당하지 않는 조건 접기'
                    : `내 조건에 해당하지 않는 조건 ${otherRows.length}개 보기`}
                </Text>
                <Icon
                  name={isOtherRowsOpen ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.textSecondary}
                />
              </Pressable>
            ) : null}
            {isOtherRowsOpen
              ? otherRows.map((row) => (
                  <HouseTypeCard
                    key={row.rentConditionId}
                    row={row}
                    applicantTypeLabel={applicantTypeLabel}
                    onEvidencePress={() => handleEvidencePress(row)}
                  />
                ))
              : null}
          </View>

          {unitFloorPlans ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>평면도</Text>
              <FloorPlanSection floorPlans={unitFloorPlans} />
            </View>
          ) : null}

          {/* 전환 가능한 행이 없는 공고에는 계산기를 두지 않는다. */}
          {hasConvertibleRow ? (
            conversionsRequest.data ? (
              <DepositConversionCard
                options={conversionsRequest.data}
                onEvidencePress={handleConversionEvidencePress}
              />
            ) : conversionsRequest.error ? (
              <ErrorState
                error={conversionsRequest.error}
                onRetryPress={conversionsRequest.reload}
                size="inline"
              />
            ) : (
              <ActivityIndicator color={colors.textAccent} />
            )
          ) : null}

          {supplyInfoRows.length > 0 ? <SupplyInfoCard rows={supplyInfoRows} /> : null}
        </View>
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
      <TopBar title="주택 상세" onBackPress={handleBackPress}>
        {/* 찜 하트(-593). 주택 탭 카드와 같은 규칙이고, 단지 이름을 받은 뒤에 보인다. */}
        {unitName ? (
          <HouseLikeButton
            noticeId={noticeId}
            trackId={trackId}
            recruitUnitId={recruitUnitId}
            houseTypes={detail?.unit?.houseTypes ?? []}
            unitName={unitName}
            onMessage={setLikeMessage}
          />
        ) : null}
      </TopBar>
      {content}
      {likeMessage ? (
        <Toast message={likeMessage} bottomOffset={spacing[24]} onHide={hideLikeMessage} />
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
  hero: {
    height: sizes.housingHeroHeight,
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
  empty: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  otherRowsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[12],
    paddingHorizontal: spacing[16],
    paddingVertical: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  otherRowsLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
});
