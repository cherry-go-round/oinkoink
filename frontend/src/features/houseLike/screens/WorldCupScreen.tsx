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
import { Icon } from '@/components/Icon';
import { LinkLabel } from '@/components/LinkLabel';
import { Toast } from '@/components/Toast';
import { Tossface } from '@/components/Tossface';
import { useNoticeSummary } from '@/features/noticeDetail/hooks/useNoticeSummary';
import type { ApplicantType } from '@/features/noticeDetail/types';
import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { LifestyleCompareSheet } from '../components/LifestyleCompareSheet';
import { SavedHouseSheet } from '../components/SavedHouseSheet';
import { WorldCupDuelCard } from '../components/WorldCupDuelCard';
import { useHouseLikes } from '../hooks/useHouseLikes';
import { useSaveHouse, type SavedHouseResult } from '../hooks/useSaveHouse';
import { getCommuteKey, useWorldCupCommutes } from '../hooks/useWorldCupCommutes';
import { houseLikeKeys } from '../queryKeys';
import type { HouseLike } from '../types';
import {
  chooseWorldCupWinner,
  getHouseName,
  getHouseSummaryLine,
  getSaveErrorNotice,
  getSavedHouseDeadlineText,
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
  // 처음 받은 찜으로 대진을 짠다. 저장 뒤 찜 목록을 다시 받아도 진행 중인 대진은 바뀌지 않는다.
  const [entrants, setEntrants] = useState<HouseLike[] | null>(null);
  const [state, setState] = useState<WorldCupState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedResult, setSavedResult] = useState<SavedHouseResult | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // 대결 카드 아래 「생활환경 모두 비교하기」로 연 시트
  const [isCompareOpen, setIsCompareOpen] = useState(false);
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

  function handleApplyPress() {
    const applyUrl = summaryQuery.data?.applyUrl;
    if (applyUrl) {
      Linking.openURL(applyUrl).catch(() => setToastMessage('페이지를 열지 못했어요'));
    }
  }

  let title = '주택 이상형 월드컵';
  let content;
  let duelHouses: [HouseLike, HouseLike] | null = null;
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
    duelHouses = [first, second];
    content = (
      <ScrollView contentContainerStyle={styles.duelContent}>
        <Text style={styles.duelGuide}>더 마음에 드는 주택을 골라 주세요</Text>
        <WorldCupDuelCard
          house={first}
          rival={second}
          commuteMinutes={findCommuteMinutes(first)}
          rivalCommuteMinutes={findCommuteMinutes(second)}
          applicantType={applicantType}
          onPress={() => setState(chooseWorldCupWinner(state, first))}
        />
        <View style={styles.vs}>
          <View style={styles.vsLine} />
          <Text style={styles.vsText}>vs</Text>
          <View style={styles.vsLine} />
        </View>
        <WorldCupDuelCard
          house={second}
          rival={first}
          commuteMinutes={findCommuteMinutes(second)}
          rivalCommuteMinutes={findCommuteMinutes(first)}
          applicantType={applicantType}
          onPress={() => setState(chooseWorldCupWinner(state, second))}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setIsCompareOpen(true)}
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
      {isCompareOpen && duelHouses ? (
        <LifestyleCompareSheet
          left={duelHouses[0]}
          right={duelHouses[1]}
          onClose={() => setIsCompareOpen(false)}
        />
      ) : null}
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
        <View style={styles.entrants}>
          {houses.map((house) => (
            <View key={getCommuteKey(house)} style={styles.entrant}>
              <Text style={styles.entrantName} numberOfLines={1}>
                {getHouseName(house)}
              </Text>
              <Text style={styles.entrantMeta} numberOfLines={1}>
                {getHouseSummaryLine(house)}
              </Text>
            </View>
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
  onSavePress: () => void;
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
  // 상대가 없으니 자기 자신과 견줘 차이 글자 없이 값만 쓴다.
  const rows = listDuelRows(champion, champion, commuteMinutes, commuteMinutes).filter(
    (row) => row.label !== '직장까지',
  );
  const station = findNearestStation(champion);

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.resultContent}>
        <Image
          source={require('@/assets/images/mascot/pig-world-cup-win.png')}
          accessibilityIgnoresInvertColors
          contentFit="contain"
          style={styles.mascot}
        />
        <Text style={styles.resultLabelTitle}>내가 고른 1위</Text>
        <Text style={styles.resultTitle}>{getHouseName(champion)}</Text>
        <View style={styles.resultCard}>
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
        </View>
      </ScrollView>
      <View style={styles.bottomActions}>
        <Button label="신청 관리에 저장" isDisabled={isSaving} onPress={onSavePress} />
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
