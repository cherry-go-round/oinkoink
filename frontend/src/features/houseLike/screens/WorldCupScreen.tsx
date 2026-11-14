import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { FadeInView } from '@/components/FadeInView';
import { Icon } from '@/components/Icon';
import { LinkLabel } from '@/components/LinkLabel';
import { Toast } from '@/components/Toast';
import { Tossface } from '@/components/Tossface';
import { useCrossfadeText } from '@/hooks/useCrossfadeText';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useNoticeSummary } from '@/features/noticeDetail/hooks/useNoticeSummary';
import type { ApplicantType } from '@/features/noticeDetail/types';
import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { SavedHouseSheet } from '../components/SavedHouseSheet';
import { WorldCupDuelCard } from '../components/WorldCupDuelCard';
import { useHasApplicationRecord } from '../hooks/useHasApplicationRecord';
import { useHouseLikes } from '../hooks/useHouseLikes';
import { DECIDE_HOUSE_LABEL } from '../likeEntry';
import { openLifestyleCompare, openSavedHouseNextStep } from '../navigation';
import { getHouseKey } from './LifestyleCompareScreen';
import { useSaveHouse, type SavedHouseResult } from '../hooks/useSaveHouse';
import { getCommuteKey, useWorldCupCommutes } from '../hooks/useWorldCupCommutes';
import { houseLikeKeys } from '../queryKeys';
import type { HouseLike } from '../types';
import { getSavedHouseNextStep, getSavedHouseReceiptText } from '../savedHouseSheet';
import type { SavedHouseNextKind } from '../savedHouseSheet';
import {
  chooseWorldCupWinner,
  getHouseName,
  getHouseSummaryLine,
  getSaveErrorNotice,
  getWorldCupRoundLabel,
  WORLD_CUP_START_LABEL,
  startWorldCup,
  type WorldCupState,
} from '../worldCup';
import { findNearestStation, listDuelRows, NO_STATION_TEXT } from '../worldCupCompare';

interface WorldCupScreenProps {
  noticeId: string;
  /** 공고 상세에서 고른 신청 구분. 찜 목록(F1) 금액 고르기에 쓴다 */
  trackId: string | null;
  /** 대결 카드 주변 시설 네 번째 칸을 가르는 신청 유형(-790). 모르면 편의점 */
  applicantType: ApplicantType | null;
}

/**
 * 이상형 월드컵(04 시작 → 04-1 대결 → 04-2 결승, Figma 05-2 확정 `2294:20353`·`2294:20111`·`2294:20260`).
 * 공고 상세 입구 띠·찜 직후 팝업·「다시 고르기」로 들어온다. 찜이 1개면 대결 없이 바로 결승이다(입구에서 막지만
 * 주소로 바로 들어올 수 있다). 대진은 FE 상태로만 하고 나가면 버린다. 저장하면 04-3 저장 완료 시트를 띄운다.
 */
export function WorldCupScreen({ noticeId, trackId, applicantType }: WorldCupScreenProps) {
  const likesRequest = useHouseLikes(noticeId, trackId);
  // 공고 이름·신청 페이지. 공고 상세에서 이미 받았으면 다시 부르지 않는다.
  const summaryQuery = useNoticeSummary(noticeId);
  const queryClient = useQueryClient();
  const { saveChampion } = useSaveHouse(noticeId);
  const hasApplicationRecord = useHasApplicationRecord(noticeId);
  // 처음 받은 찜으로 대진을 짠다. 저장 뒤 찜 목록을 다시 받아도 진행 중인 대진은 바뀌지 않는다.
  const [entrants, setEntrants] = useState<HouseLike[] | null>(null);
  const [state, setState] = useState<WorldCupState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isReduceMotion = useReduceMotion();
  // 고른 카드는 그대로 두고 진 카드만 사라진다(확정 메모 ④). 사라진 뒤 다음 대진으로 넘어간다
  const [losingHouseKey, setLosingHouseKey] = useState<string | null>(null);
  const [loserOpacity] = useState(() => new Animated.Value(1));
  const [savedResult, setSavedResult] = useState<SavedHouseResult | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // 다시 눌러도 실패하는 저장 오류(-561). 토스트가 사라지면 월드컵을 닫는다.
  const [shouldCloseAfterToast, setShouldCloseAfterToast] = useState(false);
  const likes = likesRequest.data?.likes ?? null;
  if (likes && entrants === null) {
    setEntrants(likes);
    // 찜이 1개면 바로 우승(저장)이다.
    if (likes.length <= 1) {
      setState(startWorldCup(likes));
    }
  }
  const commutes = useWorldCupCommutes(entrants ?? [], (entrants?.length ?? 0) > 1);
  const noticeTitle = summaryQuery.data?.title ?? null;
  const receipt = summaryQuery.data?.receipt ?? null;

  function findCommuteMinutes(house: HouseLike): number | null {
    return commutes?.minutesByKey[getCommuteKey(house)] ?? null;
  }

  function handleClosePress() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({ pathname: '/announcements/[id]', params: { id: noticeId } });
    }
  }

  function handleHouseDetailPress(house: HouseLike) {
    router.push({
      pathname: '/announcements/[id]/houses/[unitId]',
      params: {
        id: noticeId,
        unitId: house.recruitUnitId,
        ...(trackId ? { trackId } : {}),
        ...(applicantType ? { applicantType } : {}),
      },
    });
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

  /**
   * 카드를 고르면 진 카드만 150ms 동안 사라지고 다음 대진으로 넘어간다(확정 메모 ④).
   * 「동작 줄이기」면 바로 넘어간다.
   */
  function handleChoose(winner: HouseLike, loser: HouseLike) {
    if (!state) {
      return;
    }
    if (isReduceMotion) {
      setState(chooseWorldCupWinner(state, winner));
      return;
    }
    setLosingHouseKey(getHouseKey(loser));
    Animated.timing(loserOpacity, {
      toValue: 0,
      duration: LOSER_FADE_DURATION,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) {
        return;
      }
      setLosingHouseKey(null);
      loserOpacity.setValue(1);
      setState(chooseWorldCupWinner(state, winner));
    });
  }

  /** 정하기 완료 시트의 「다음에 할 일」 첫 줄. 접수 상태에 따라 가는 곳이 다르다(11/14) */
  function handleNextStepPress(kind: SavedHouseNextKind) {
    if (kind !== 'APPLY') {
      setSavedResult(null);
    }
    openSavedHouseNextStep(kind, noticeId, summaryQuery.data?.applyUrl, setToastMessage);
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
        <Text style={styles.duelGuide}>더 마음에 드는 주택을 골라 주세요</Text>
        <DuelSlot
          key={`${state.matchIndex}-first`}
          isLosing={losingHouseKey === getHouseKey(first)}
          loserOpacity={loserOpacity}
        >
          <WorldCupDuelCard
            house={first}
            rival={second}
            commuteMinutes={findCommuteMinutes(first)}
            rivalCommuteMinutes={findCommuteMinutes(second)}
            applicantType={applicantType}
            onPress={() => handleChoose(first, second)}
          />
        </DuelSlot>
        <View style={styles.vs}>
          <View style={styles.vsLine} />
          <Text style={styles.vsText}>vs</Text>
          <View style={styles.vsLine} />
        </View>
        <DuelSlot
          key={`${state.matchIndex}-second`}
          delay={DUEL_CARD_STEP_DELAY}
          isLosing={losingHouseKey === getHouseKey(second)}
          loserOpacity={loserOpacity}
        >
          <WorldCupDuelCard
            house={second}
            rival={first}
            commuteMinutes={findCommuteMinutes(second)}
            rivalCommuteMinutes={findCommuteMinutes(first)}
            applicantType={applicantType}
            onPress={() => handleChoose(second, first)}
          />
        </DuelSlot>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            openLifestyleCompare(noticeId, trackId, getHouseKey(first), getHouseKey(second))
          }
          style={styles.compareLink}
        >
          <LinkLabel label="생활환경 모두 비교하기" style={styles.compareLinkLabel} />
        </Pressable>
      </ScrollView>
    );
  } else {
    const champion = state.champion;
    const isSingle = entrants.length <= 1;
    content = (
      <WorldCupResult
        champion={champion}
        commuteMinutes={findCommuteMinutes(champion)}
        isSaving={isSaving || shouldCloseAfterToast}
        onRetryPress={isSingle ? null : () => setState(startWorldCup(entrants))}
        onDetailPress={() => handleHouseDetailPress(champion)}
        onSavePress={hasApplicationRecord ? null : () => handleSavePress(champion)}
      />
    );
  }

  // 회차 글자는 바뀔 때 크로스페이드(확정 메모 ④)
  const { text: shownTitle, opacity: titleOpacity } = useCrossfadeText(title, isReduceMotion);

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
        <Animated.Text style={[styles.topBarTitle, { opacity: titleOpacity }]}>
          {shownTitle}
        </Animated.Text>
        <View style={styles.closeButton} />
      </View>
      {content}
      {savedResult && state?.champion ? (
        <SavedHouseSheet
          noticeTitle={noticeTitle}
          house={state.champion}
          receiptText={getSavedHouseReceiptText(
            savedResult.item,
            savedResult.item ? savedResult.asOf : null,
            receipt,
          )}
          nextStep={getSavedHouseNextStep(receipt, Boolean(summaryQuery.data?.applyUrl))}
          onNextStepPress={handleNextStepPress}
          onApplicationsPress={() => {
            setSavedResult(null);
            router.navigate('/applications');
          }}
          onBrowsePress={() => {
            setSavedResult(null);
            router.navigate('/announcements');
          }}
          onDismiss={() => setSavedResult(null)}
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
  houses: HouseLike[];
  onStartPress: () => void;
  onBackPress: () => void;
}

/**
 * 04 월드컵 시작(Figma 05-2 확정 `2294:20353`). 🏆 · 「찜한 주택 N개 중 / 가장 마음에 드는 주택을 골라요」와
 * 참가 주택 줄(이름 · 지역 · 전용면적). 공고 이름 칩·사진은 두지 않는다(-790).
 */
function WorldCupStart({ houses, onStartPress, onBackPress }: WorldCupStartProps) {
  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.startContent}>
        <Tossface name="trophy" size={32} />
        <Text
          style={styles.headline}
        >{`찜한 주택 ${houses.length}개 중\n가장 마음에 드는 주택을 골라요`}</Text>
        <Text style={styles.guide}>한 번에 두 주택을 비교하고, 더 마음에 드는 쪽을 선택해요.</Text>
        {/* 참가 주택 줄은 공고 카드처럼 위부터 차례로 들어온다(확정 메모 ③) */}
        <View style={styles.entrants}>
          {houses.map((house, index) => (
            <FadeInView key={getCommuteKey(house)} delay={index * ENTRANT_STEP_DELAY}>
              <View style={styles.entrant}>
                <Text style={styles.entrantName} numberOfLines={1}>
                  {getHouseName(house)}
                </Text>
                <Text style={styles.entrantMeta} numberOfLines={1}>
                  {getHouseSummaryLine(house)}
                </Text>
              </View>
            </FadeInView>
          ))}
        </View>
      </ScrollView>
      <View style={styles.bottomActions}>
        <Button label={WORLD_CUP_START_LABEL} onPress={onStartPress} />
        <Pressable accessibilityRole="button" onPress={onBackPress} style={styles.textButton}>
          <Text style={styles.textButtonLabel}>주택 더 보기</Text>
        </Pressable>
      </View>
    </View>
  );
}

interface WorldCupResultProps {
  champion: HouseLike;
  commuteMinutes: number | null;
  isSaving: boolean;
  /** 찜 1개로 바로 온 결승이면 null(다시 할 대진이 없음) */
  onRetryPress: (() => void) | null;
  onDetailPress: () => void;
  /** 신청 기록이 있는 공고면 null — 정하기 버튼을 두지 않는다(11/14 확정 메모) */
  onSavePress: (() => void) | null;
}

/** 시작 화면 참가 주택 줄(확정 메모 ③): 위부터 40ms 간격으로 페이드업 */
const ENTRANT_STEP_DELAY = 40;

/** 대결 카드 바뀜(확정 메모 ④): 진 카드 150ms 사라짐, 다음 두 카드는 40ms 간격 페이드업 */
const LOSER_FADE_DURATION = 150;
const DUEL_CARD_STEP_DELAY = 40;

/** 결승 진입(Figma 확정 메모 ⑧): 돼지 0.85 → 1, 아래 글자·카드는 60ms 간격으로 페이드업 */
const MASCOT_FROM_SCALE = 0.85;
const RESULT_STEP_DELAY = 60;

/** 대결 카드 한 자리: 새 대진이면 페이드업, 진 카드면 그 자리에서 사라진다(확정 메모 ④) */
function DuelSlot({
  children,
  delay = 0,
  isLosing,
  loserOpacity,
}: {
  children: ReactNode;
  delay?: number;
  isLosing: boolean;
  loserOpacity: Animated.Value;
}) {
  return (
    <FadeInView delay={delay}>
      <Animated.View style={isLosing ? { opacity: loserOpacity } : undefined}>
        {children}
      </Animated.View>
    </FadeInView>
  );
}

/**
 * 04-2 결승(Figma 05-2 확정 `2294:20260`). 박수 돼지 · 「내가 고른 1위」 · 단지 이름 · 조건 카드
 * (보증금 · 월 임대료 · 전용면적 · 가까운 역)와 「주택 상세 보기」. 아래는 저장·다시 비교하기다.
 */
function WorldCupResult({
  champion,
  commuteMinutes,
  isSaving,
  onRetryPress,
  onDetailPress,
  onSavePress,
}: WorldCupResultProps) {
  const isReduceMotion = useReduceMotion();
  // 박수 돼지: 0.85 → 1 약한 스프링 한 번(확정 메모 ⑧)
  const [mascotScale] = useState(() => new Animated.Value(isReduceMotion ? 1 : MASCOT_FROM_SCALE));

  useEffect(() => {
    if (isReduceMotion) {
      return;
    }
    Animated.spring(mascotScale, { toValue: 1, bounciness: 6, useNativeDriver: true }).start();
  }, [isReduceMotion, mascotScale]);

  // 상대가 없으니 자기 자신과 견줘 차이 글자 없이 값만 쓴다.
  const rows = listDuelRows(champion, champion, commuteMinutes, commuteMinutes).filter(
    (row) => row.label !== '직장까지',
  );
  const station = findNearestStation(champion);

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.resultContent}>
        {/* 결승 진입(Figma 확정 메모 ⑧): 돼지는 0.85 → 1 약한 스프링, 아래 글자·카드는 8px 페이드업 60ms 간격 */}
        <Animated.View style={{ transform: [{ scale: mascotScale }] }}>
          <Image
            source={require('@/assets/images/mascot/pig-world-cup-win.png')}
            accessibilityIgnoresInvertColors
            contentFit="contain"
            style={styles.mascot}
          />
        </Animated.View>
        <FadeInView>
          <Text style={styles.resultLabelTitle}>내가 고른 1위</Text>
        </FadeInView>
        <FadeInView delay={RESULT_STEP_DELAY}>
          <Text style={styles.resultTitle}>{getHouseName(champion)}</Text>
        </FadeInView>
        <FadeInView delay={RESULT_STEP_DELAY * 2} style={styles.resultCard}>
          {rows.map((row) => (
            <View key={row.label} style={styles.resultRow}>
              <Text style={styles.resultLabel}>{row.label}</Text>
              <Text style={[styles.resultValue, row.isMissing && styles.resultValueMissing]}>
                {row.value}
              </Text>
            </View>
          ))}
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>가까운 역</Text>
            <Text style={[styles.resultValue, !station && styles.resultValueMissing]}>
              {station ? `${station.name} ${station.distanceText}` : NO_STATION_TEXT}
            </Text>
          </View>
          <View style={styles.resultDivider} />
          <Pressable accessibilityRole="button" onPress={onDetailPress} style={styles.detailLink}>
            <LinkLabel label="주택 상세 보기" style={styles.detailLinkLabel} />
          </Pressable>
        </FadeInView>
      </ScrollView>
      <View style={styles.bottomActions}>
        {onSavePress ? (
          <Button label={DECIDE_HOUSE_LABEL} isDisabled={isSaving} onPress={onSavePress} />
        ) : null}
        {onRetryPress ? (
          <Pressable accessibilityRole="button" onPress={onRetryPress} style={styles.textButton}>
            <Text style={styles.textButtonLabel}>다시 비교하기</Text>
          </Pressable>
        ) : null}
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
    gap: spacing[8],
    padding: spacing[20],
  },
  headline: {
    ...textStyles.title22Bold,
    marginTop: spacing[8],
    color: colors.textPrimary,
  },
  guide: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  entrants: {
    gap: spacing[8],
    marginTop: spacing[12],
  },
  entrant: {
    gap: fineSpacing[2],
    paddingVertical: spacing[12],
    paddingHorizontal: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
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
    gap: spacing[4],
    paddingHorizontal: spacing[20],
    paddingTop: spacing[12],
    paddingBottom: spacing[8],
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
  // Figma `2294:20111` Body: 위 12 · 좌우 20 · 아래 20, 사이 12
  duelContent: {
    gap: spacing[12],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[20],
  },
  duelGuide: {
    ...textStyles.title18Bold,
    textAlign: 'center',
    color: colors.textPrimary,
  },
  // 가는 선 ─ vs ─ 가는 선(Figma `2294:20111`)
  vs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
  },
  vsLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.divider,
  },
  vsText: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  // 카드 아래 8 · 글자 22 · 아래 8(Figma 텍스트 버튼 34). 앞 gap 12와 합쳐 카드에서 16 떨어진다
  compareLink: {
    alignSelf: 'center',
    paddingTop: spacing[4],
    paddingBottom: spacing[8],
  },
  compareLinkLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  resultContent: {
    alignItems: 'center',
    padding: spacing[20],
  },
  mascot: {
    width: sizes.worldCupMascot,
    height: sizes.worldCupMascot,
  },
  resultLabelTitle: {
    ...textStyles.title18Bold,
    marginTop: spacing[32],
    textAlign: 'center',
    color: colors.textPrimary,
  },
  resultTitle: {
    ...textStyles.title22Bold,
    marginTop: fineSpacing[6],
    textAlign: 'center',
    color: colors.textPrimary,
  },
  resultCard: {
    alignSelf: 'stretch',
    gap: spacing[12],
    marginTop: spacing[24],
    paddingVertical: spacing[20],
    paddingHorizontal: spacing[20],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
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
  resultValueMissing: {
    ...textStyles.body14Regular,
    color: colors.textMuted,
  },
  resultDivider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  detailLink: {
    alignSelf: 'center',
  },
  detailLinkLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
});
