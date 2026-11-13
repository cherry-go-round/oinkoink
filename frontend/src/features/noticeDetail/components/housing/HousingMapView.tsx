import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FadeInView } from '@/components/FadeInView';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { findHousingUnit, type HousingPin, type HousingTabList } from '../../housingTabList';
import type { RecruitUnit, SupplyFrame } from '../../types';
import { HousingPinMap } from './HousingPinMap';
import { RecruitUnitCard } from './RecruitUnitCard';

interface HousingMapViewProps {
  list: HousingTabList;
  pins: HousingPin[];
  supplyFrame: SupplyFrame | null;
  /** 내 유형 모집이 없는 주택을 골랐을 때 카드 아래 안내. 예: 「청년 유형으로는 신청할 수 없어요」 */
  notOfferedNote: string;
  savedRecruitUnitId: string | null;
  onUnitPress: (recruitUnitId: string) => void;
  /** 카드에 보일 이름(-767 `getUnitDisplayName`) */
  getDisplayName: (unit: RecruitUnit) => string;
  renderLikeButton: (unit: RecruitUnit) => ReactNode;
}

/**
 * 주택 탭 지도 화면(Figma 주택 탭 확정 `2271:19866`·`2271:19954`, -766). 지도 아래에 고른 주택 카드 한 장.
 * 처음엔 첫 핀이 골라져 있고, 핀을 누르면 카드만 그 주택으로 바뀐다(크로스페이드, ⑦). 카드를 누르면 주택 상세.
 * 좌표를 못 찾은 주택은 핀이 없다.
 */
export function HousingMapView({
  list,
  pins,
  supplyFrame,
  notOfferedNote,
  savedRecruitUnitId,
  onUnitPress,
  getDisplayName,
  renderLikeButton,
}: HousingMapViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(pins[0]?.recruitUnitId ?? null);
  const handleSelectHouse = useCallback(
    (recruitUnitId: string) => setSelectedId(recruitUnitId),
    [],
  );
  const selected = selectedId ? findHousingUnit(list, selectedId) : undefined;

  if (pins.length === 0) {
    return <Text style={styles.empty}>지도에 표시할 수 있는 주택 위치가 없어요.</Text>;
  }
  return (
    <View style={styles.container}>
      <HousingPinMap
        pins={pins}
        selectedRecruitUnitId={selectedId}
        onSelectHouse={handleSelectHouse}
      />
      {selected ? (
        <FadeInView key={selected.unit.recruitUnitId} isLifted={false}>
          <RecruitUnitCard
            unit={selected.unit}
            displayName={getDisplayName(selected.unit)}
            isSaved={selected.unit.recruitUnitId === savedRecruitUnitId}
            isOffered={selected.isOffered}
            supplyFrame={supplyFrame}
            onPress={() => onUnitPress(selected.unit.recruitUnitId)}
            likeButton={selected.isOffered ? renderLikeButton(selected.unit) : null}
            note={selected.isOffered ? null : notOfferedNote}
          />
        </FadeInView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[20],
  },
  empty: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
});
