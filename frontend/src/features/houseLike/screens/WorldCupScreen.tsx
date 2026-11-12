import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { Toast } from '@/components/Toast';
import { Icon } from '@/components/Icon';
import { useFloorPlans } from '@/features/announcementDetail/hooks/useFloorPlans';
import { useNoticeSummary } from '@/features/announcementDetail/hooks/useNoticeSummary';
import type { FloorPlanItem } from '@/features/announcementDetail/types';
import { formatDuration } from '@/features/commute/commuteDisplay';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { HousePhoto } from '../components/HousePhoto';
import { SavedHouseSheet } from '../components/SavedHouseSheet';
import { WorldCupDuelCard } from '../components/WorldCupDuelCard';
import { useHouseLikes } from '../hooks/useHouseLikes';
import { useSaveHouse, type SavedHouseResult } from '../hooks/useSaveHouse';
import { houseLikeKeys } from '../queryKeys';
import { getCommuteKey, useWorldCupCommutes } from '../hooks/useWorldCupCommutes';
import type { HouseLike } from '../types';
import {
  chooseWorldCupWinner,
  findCardFloorPlan,
  getAppealText,
  getHouseDistrict,
  getHouseRentText,
  getHouseTitle,
  getSaveErrorNotice,
  getSavedHouseDeadlineText,
  getWorldCupRoundLabel,
  getWorldCupStartLabel,
  startWorldCup,
  type WorldCupState,
} from '../worldCup';

interface WorldCupScreenProps {
  noticeId: string;
  /** 공고 상세에서 고른 신청 구분. 찜 목록(F1) 금액 고르기에 쓴다 */
  trackId: string | null;
}

/**
 * 이상형 월드컵(04 시작 → 04-1 대결 → 04-2 결과·저장 확인, Figma 09 `1776:756`·`1776:796`·`1776:843`).
 * 공고 상세 입구 줄·찜 직후 팝업·「다시 고르기」로 들어온다. 찜이 1개면 대결 없이 바로 저장 확인이다.
 * 대진은 FE 상태로만 하고 나가면 버린다. 저장하면 04-3 저장 완료 시트를 띄운다.
 */
export function WorldCupScreen({ noticeId, trackId }: WorldCupScreenProps) {
  const likesRequest = useHouseLikes(noticeId, trackId);
  // 공고 이름·신청 페이지. 공고 상세에서 이미 받았으면 다시 부르지 않는다.
  const summaryQuery = useNoticeSummary(noticeId);
  const queryClient = useQueryClient();
  const { saveChampion } = useSaveHouse(noticeId);
  // 카드 사진 묶음의 평면도(A30, -739). 공고마다 한 번 받는다. 실패하면 사진만 보인다.
  const floorPlansRequest = useFloorPlans(noticeId);
  // 처음 받은 찜으로 대진을 짠다. 저장 뒤 찜 목록을 다시 받아도 진행 중인 대진은 바뀌지 않는다.
  const [entrants, setEntrants] = useState<HouseLike[] | null>(null);
  const [state, setState] = useState<WorldCupState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedResult, setSavedResult] = useState<SavedHouseResult | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // 다시 눌러도 실패하는 저장 오류(-561). 토스트가 사라지면 월드컵을 닫는다.
  const [shouldCloseAfterToast, setShouldCloseAfterToast] = useState(false);
  const likes = likesRequest.data?.likes ?? null;
  if (likes && entrants === null) {
    setEntrants(likes);
    // 찜이 1개면 바로 우승(저장 확인)이다.
    if (likes.length <= 1) {
      setState(startWorldCup(likes));
    }
  }
  const commutes = useWorldCupCommutes(entrants ?? [], (entrants?.length ?? 0) > 1);
  const noticeTitle = summaryQuery.data?.title ?? null;

  function findHouseFloorPlan(house: HouseLike): FloorPlanItem | undefined {
    const floorPlans = floorPlansRequest.data?.floorPlans;
    return floorPlans ? findCardFloorPlan(floorPlans, house) : undefined;
  }

  function getCommuteText(house: HouseLike): string | null {
    const minutes = commutes?.minutesByKey[getCommuteKey(house)];
    return commutes && minutes !== undefined
      ? `${commutes.placeLabel}까지 대중교통 ${formatDuration(minutes)}`
      : null;
  }

  function handleClosePress() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({ pathname: '/announcements/[id]', params: { id: noticeId } });
    }
  }

  async function handleSavePress(champion: HouseLike) {
    if (isSaving || shouldCloseAfterToast) {
      return;
    }
    setIsSaving(true);
    try {
      setSavedResult(await saveChampion(champion));
    } catch (error) {
      const notice = getSaveErrorNotice(error);
      setToastMessage(notice.message);
      if (notice.shouldClose) {
        // 찜 목록(F1)을 다시 받아 돌아간 공고 상세가 바뀐 찜을 보이게 한다.
        void queryClient.invalidateQueries({ queryKey: houseLikeKeys.all });
        setShouldCloseAfterToast(true);
      }
    } finally {
      setIsSaving(false);
    }
  }

  function handleApplyPress() {
    const applyUrl = summaryQuery.data?.applyUrl;
    if (applyUrl) {
      Linking.openURL(applyUrl).catch(() => setToastMessage('페이지를 열지 못했어요'));
    }
  }

  let title = '주택 이상형 월드컵';
  let content;
  if (!entrants) {
    content = likesRequest.error ? (
      <ErrorState error={likesRequest.error} onRetryPress={likesRequest.reload} />
    ) : (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  } else if (entrants.length === 0) {
    content = (
      <View style={styles.centered}>
        <Text style={styles.emptyText}>
          찜한 주택이 없어요. 공고 상세에서 하트를 눌러 찜해 봐요.
        </Text>
      </View>
    );
  } else if (state === null) {
    content = (
      <WorldCupStart
        noticeTitle={noticeTitle}
        findFloorPlan={findHouseFloorPlan}
        houses={entrants}
        onStartPress={() => setState(startWorldCup(entrants))}
        onBackPress={handleClosePress}
      />
    );
  } else if (state.champion === null) {
    title = getWorldCupRoundLabel(state);
    const [first, second] = state.matches[state.matchIndex];
    content = (
      <ScrollView contentContainerStyle={styles.duelContent}>
        <Text style={styles.duelGuide}>더 마음에 드는 주택을 눌러 주세요</Text>
        <WorldCupDuelCard
          house={first}
          floorPlan={findHouseFloorPlan(first)}
          appealText={getAppealText(first, second)}
          commuteText={getCommuteText(first)}
          onPress={() => setState(chooseWorldCupWinner(state, first))}
        />
        <View style={styles.vs}>
          <Text style={styles.vsText}>VS</Text>
        </View>
        <WorldCupDuelCard
          house={second}
          floorPlan={findHouseFloorPlan(second)}
          appealText={getAppealText(second, first)}
          commuteText={getCommuteText(second)}
          onPress={() => setState(chooseWorldCupWinner(state, second))}
        />
        <Text style={styles.footnote}>
          어필 한 마디는 두 주택의 생활환경 값을 비교해 앱이 만들어요.
        </Text>
      </ScrollView>
    );
  } else {
    const champion = state.champion;
    const isSingle = entrants.length <= 1;
    title = isSingle ? '저장 확인' : '결승 결과';
    content = (
      <WorldCupResult
        noticeTitle={noticeTitle}
        champion={champion}
        findFloorPlan={findHouseFloorPlan}
        isSaving={isSaving || shouldCloseAfterToast}
        onRetryPress={isSingle ? null : () => setState(startWorldCup(entrants))}
        onSavePress={() => handleSavePress(champion)}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={handleClosePress}
          style={styles.closeButton}
        >
          <Icon name="x" size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.topBarTitle}>{title}</Text>
        <View style={styles.closeButton} />
      </View>
      {content}
      {savedResult && state?.champion ? (
        <SavedHouseSheet
          noticeTitle={noticeTitle}
          house={state.champion}
          deadlineText={
            savedResult.item ? getSavedHouseDeadlineText(savedResult.item, savedResult.asOf) : null
          }
          onApplyPress={summaryQuery.data?.applyUrl ? handleApplyPress : null}
          onApplicationsPress={() => {
            setSavedResult(null);
            router.navigate('/applications');
          }}
          onBrowsePress={() => {
            setSavedResult(null);
            router.navigate('/announcements');
          }}
        />
      ) : null}
      {toastMessage ? (
        <Toast
          message={toastMessage}
          bottomOffset={spacing[24]}
          onHide={() => {
            setToastMessage(null);
            if (shouldCloseAfterToast) {
              handleClosePress();
            }
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

interface WorldCupStartProps {
  noticeTitle: string | null;
  houses: HouseLike[];
  /** 카드 사진 묶음의 평면도(-739) */
  findFloorPlan: (house: HouseLike) => FloorPlanItem | undefined;
  onStartPress: () => void;
  onBackPress: () => void;
}

/** 04 월드컵 시작. 「찜한 주택 N개 중 신청할 1개를 골라요」와 참가 카드. */
function WorldCupStart({
  noticeTitle,
  houses,
  findFloorPlan,
  onStartPress,
  onBackPress,
}: WorldCupStartProps) {
  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.startContent}>
        {noticeTitle ? (
          <View style={styles.noticeChip}>
            <Text style={styles.noticeChipText} numberOfLines={1}>
              {noticeTitle}
            </Text>
          </View>
        ) : null}
        <Text
          style={styles.headline}
        >{`찜한 주택 ${houses.length}개 중\n신청할 1개를 골라요`}</Text>
        <Text style={styles.guide}>두 곳씩 보고 더 마음에 드는 곳을 누르면 돼요.</Text>
        <View style={styles.entrantGrid}>
          {houses.map((house) => {
            const district = getHouseDistrict(house);
            return (
              <View key={getCommuteKey(house)} style={styles.entrant}>
                <HousePhoto
                  house={house}
                  floorPlan={findFloorPlan(house)}
                  style={styles.entrantPhoto}
                />
                {/* Figma 04 「강동리엔파크 14단지 · 36㎡」: 단지 · 주택형. 칸이 좁아 두 줄까지 보인다 */}
                <Text style={styles.entrantName} numberOfLines={2}>
                  {getHouseTitle(house)}
                </Text>
                {district ? (
                  <Text style={styles.entrantMeta} numberOfLines={1}>
                    {district}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View style={styles.bottomActions}>
        <Button label={getWorldCupStartLabel(houses.length)} onPress={onStartPress} />
        <Pressable accessibilityRole="button" onPress={onBackPress} style={styles.textButton}>
          <Text style={styles.textButtonLabel}>주택 더 찜하러 가기</Text>
        </Pressable>
      </View>
    </View>
  );
}

interface WorldCupResultProps {
  noticeTitle: string | null;
  champion: HouseLike;
  /** 카드 사진 묶음의 평면도(-739) */
  findFloorPlan: (house: HouseLike) => FloorPlanItem | undefined;
  isSaving: boolean;
  /** 찜 1개로 바로 온 저장 확인이면 null(다시 할 대진이 없음) */
  onRetryPress: (() => void) | null;
  onSavePress: () => void;
}

/** 04-2 결과·저장 확인. 카드는 보증금·월세·전용면적·지역(-538), 「비교하기」는 없다. */
function WorldCupResult({
  noticeTitle,
  champion,
  findFloorPlan,
  isSaving,
  onRetryPress,
  onSavePress,
}: WorldCupResultProps) {
  const rent = getHouseRentText(champion);
  const rows = [
    { label: '보증금', value: rent.deposit },
    { label: '월 임대료', value: rent.monthlyRent },
    champion.exclusiveAreaM2 !== null
      ? { label: '전용면적', value: `${Math.round(champion.exclusiveAreaM2 * 100) / 100}㎡` }
      : null,
    champion.regionLabel ? { label: '지역', value: champion.regionLabel } : null,
  ].filter((row): row is { label: string; value: string } => row !== null);

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.resultContent}>
        <Image
          source={require('@/assets/images/mascot/pig-yes-o.png')}
          accessibilityIgnoresInvertColors
          contentFit="contain"
          style={styles.mascot}
        />
        {noticeTitle ? (
          <Text style={styles.resultNotice}>{`${noticeTitle}에서 고른 주택`}</Text>
        ) : null}
        <Text style={styles.resultTitle}>{getHouseTitle(champion)}</Text>
        <View style={styles.resultCard}>
          <HousePhoto
            house={champion}
            floorPlan={findFloorPlan(champion)}
            style={styles.resultPhoto}
          />
          {rows.map((row) => (
            <View key={row.label} style={styles.resultRow}>
              <Text style={styles.resultLabel}>{row.label}</Text>
              <Text style={styles.resultValue}>{row.value}</Text>
            </View>
          ))}
          {rent.isConditional ? <Text style={styles.meta}>조건에 따라 달라요</Text> : null}
        </View>
      </ScrollView>
      <View style={styles.bottomActions}>
        <Text style={styles.confirmTitle}>이 공고에 이 주택으로 저장할까요?</Text>
        <Text style={styles.guide}>
          저장하면 신청 관리에 「저장됨」으로 들어가요. 나중에 바꿀 수 있어요.
        </Text>
        <View style={styles.resultButtons}>
          {onRetryPress ? (
            <View style={styles.resultButton}>
              <Button label="다시 하기" variant="light" size="medium" onPress={onRetryPress} />
            </View>
          ) : null}
          <View style={styles.resultButtonWide}>
            <Button label="저장하기" size="medium" isDisabled={isSaving} onPress={onSavePress} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[12],
  },
  closeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.likeTouch,
    height: sizes.likeTouch,
  },
  topBarTitle: {
    ...textStyles.body16Bold,
    flex: 1,
    textAlign: 'center',
    color: colors.textPrimary,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[32],
  },
  emptyText: {
    ...textStyles.body14Regular,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  startContent: {
    gap: spacing[12],
    padding: spacing[20],
  },
  noticeChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing[12],
    paddingVertical: fineSpacing[6],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  noticeChipText: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  headline: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  guide: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  entrantGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[12],
    marginTop: spacing[8],
  },
  entrant: {
    width: '47%',
    gap: fineSpacing[6],
    padding: spacing[12],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
  },
  entrantPhoto: {
    height: sizes.worldCupEntryPhotoHeight,
  },
  entrantName: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  entrantMeta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  bottomActions: {
    gap: spacing[8],
    paddingHorizontal: spacing[20],
    paddingTop: spacing[12],
    paddingBottom: spacing[8],
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  textButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.likeTouch,
  },
  textButtonLabel: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  duelContent: {
    gap: spacing[12],
    padding: spacing[20],
  },
  duelGuide: {
    ...textStyles.caption12Regular,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  vs: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.worldCupVs,
    height: sizes.worldCupVs,
    borderRadius: radius.full,
    backgroundColor: colors.textAccent,
  },
  vsText: {
    ...textStyles.caption12Bold,
    color: colors.textInverse,
  },
  footnote: {
    ...textStyles.caption11Medium,
    textAlign: 'center',
    color: colors.textMuted,
  },
  resultContent: {
    alignItems: 'center',
    gap: spacing[8],
    padding: spacing[20],
  },
  mascot: {
    width: sizes.worldCupMascot,
    height: sizes.worldCupMascot,
  },
  resultNotice: {
    ...textStyles.caption12Regular,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  resultTitle: {
    ...textStyles.title22Bold,
    textAlign: 'center',
    color: colors.textPrimary,
  },
  resultCard: {
    alignSelf: 'stretch',
    gap: spacing[12],
    marginTop: spacing[8],
    padding: spacing[16],
    borderWidth: 2,
    borderColor: colors.textAccent,
    borderRadius: radius[16],
  },
  resultPhoto: {
    height: sizes.worldCupResultPhotoHeight,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing[12],
  },
  resultLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  resultValue: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    textAlign: 'right',
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  confirmTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  resultButtons: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: spacing[4],
  },
  resultButton: {
    flex: 1,
  },
  resultButtonWide: {
    flex: 2,
  },
});
