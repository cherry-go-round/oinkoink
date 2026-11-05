import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, Text, type TextStyle, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { fontFamilies } from '@/theme/typography';

// 세대구성원 범위 그림(Figma v3 `ON 5-2` `1220:5464`)에만 쓰는 색. 다른 화면에서는 쓰지 않는다.
const GUIDE_COLORS = {
  background: '#F3F4F8',
  dashed: '#A9B0C4',
  pill: '#ECEEF5',
  line: '#8F99B6',
  selfCard: '#F3F5F9',
  spouseCard: '#FBEFE9',
  spousePill: '#FBEAE2',
  spousePillText: '#9A5B3C',
  excluded: '#E9EBF0',
  note: '#EBEFF8',
};

// Figma 가계도 캔버스(283×446) 안 좌표. 왼쪽 열은 본인 쪽, 오른쪽 열은 배우자 쪽, 가운데는 자녀 쪽이다.
const TREE = {
  width: 283,
  height: 446,
  leftX: 76,
  rightX: 207,
  centerX: 142,
  cardTop: 172,
  cardWidth: 104,
  cardHeight: 84,
  imageWidth: 64,
  imageHeight: 48,
  selfMascot: 52,
  line: 2,
};

// Figma 그림 바깥 위 여백(18px). 4/8 그리드 밖 값이다.
const GUIDE_TOP_PADDING = 18;

// Figma 글자(행간 1.4). 이 그림 안에서만 쓰는 크기라 텍스트 스타일에 두지 않는다.
function guideText(fontFamily: string, fontSize: number): TextStyle {
  return { fontFamily, fontSize, lineHeight: Math.round(fontSize * 1.4) };
}

/** 5-2 아래 '세대구성원 범위' 그림. 같은 등본이면 포함되는 가족, 포함하지 않는 사람, 등본에 따라 포함되는 가족. */
export function HouseholdScopeGuide() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>세대구성원 범위</Text>

      <View style={styles.includedBox}>
        <View style={styles.pill}>
          <Text style={styles.pillLabel}>같은 등본이면 포함되는 가족</Text>
        </View>
        <Text style={styles.caption}>신청자 또는 배우자의 등본에 함께 등재</Text>
        <FamilyTree />
      </View>

      <View style={styles.excludedBox}>
        <Text style={styles.boxTitle}>포함하지 않아요</Text>
        <View style={styles.excludedItems}>
          <ExcludedItem title="형제자매·친척 등" detail="같은 등본이어도 제외" />
          <View style={styles.divider} />
          <ExcludedItem title="따로 등재된 가족" detail="부모·조부모·자녀 등" />
        </View>
      </View>

      <View style={styles.noteBox}>
        <Text style={styles.boxTitle}>이런 가족도 등본에 따라 포함돼요</Text>
        <Bullet
          title="내 자녀·손자녀의 배우자(며느리·사위 등)"
          detail="신청자 또는 배우자의 등본에 함께 등재된 경우"
        />
        <Bullet
          title="배우자의 자녀·손자녀(재혼 가정 등)"
          detail="신청자 본인의 등본에 함께 등재된 경우"
        />
      </View>
    </View>
  );
}

function FamilyTree() {
  const midY = TREE.cardTop + TREE.cardHeight / 2;

  return (
    <View style={styles.tree}>
      <VerticalLine x={TREE.leftX} top={70} height={14} />
      <VerticalLine x={TREE.leftX} top={158} height={14} />
      <VerticalLine x={TREE.rightX} top={158} height={14} />
      <View
        style={[
          styles.line,
          {
            left: TREE.leftX + TREE.cardWidth / 2,
            top: midY - TREE.line / 2,
            width: TREE.rightX - TREE.leftX - TREE.cardWidth,
            height: TREE.line,
          },
        ]}
      />
      <VerticalLine x={TREE.centerX} top={midY} height={290 - midY} />
      <VerticalLine x={TREE.centerX} top={360} height={14} />

      <View style={[styles.card, styles.selfCard, { left: TREE.leftX - TREE.cardWidth / 2 }]} />
      <View style={[styles.card, styles.spouseCard, { left: TREE.rightX - TREE.cardWidth / 2 }]} />

      <Person
        x={TREE.leftX}
        top={0}
        label="조부모"
        image={require('@/assets/images/family/grandparents.png')}
      />
      <Person
        x={TREE.leftX}
        top={86}
        label="부모"
        image={require('@/assets/images/family/parents.png')}
      />
      <Person
        x={TREE.rightX}
        top={86}
        label="배우자의 부모·조부모"
        image={require('@/assets/images/family/spouse-elders.png')}
        isSmallLabel
      />
      <Image
        source={require('@/assets/images/mascot/pig-welcome.png')}
        contentFit="contain"
        style={[
          styles.selfMascot,
          { left: TREE.leftX - TREE.selfMascot / 2, top: TREE.cardTop + fineSpacing[6] },
        ]}
      />
      <Label x={TREE.leftX} top={230} text="본인" />
      <Person
        x={TREE.rightX}
        top={TREE.cardTop + fineSpacing[6]}
        label="배우자"
        image={require('@/assets/images/family/spouse.png')}
      />
      <View style={[styles.spousePill, { top: TREE.cardTop + TREE.cardHeight + fineSpacing[6] }]}>
        <Text style={styles.spousePillLabel}>등본이 달라도 포함</Text>
      </View>
      <Person
        x={TREE.centerX}
        top={292}
        label="자녀"
        image={require('@/assets/images/family/children.png')}
      />
      <Person
        x={TREE.centerX}
        top={376}
        label="손자녀"
        image={require('@/assets/images/family/grandchild.png')}
      />
    </View>
  );
}

function VerticalLine({ x, top, height }: { x: number; top: number; height: number }) {
  return <View style={[styles.line, { left: x - TREE.line / 2, top, width: TREE.line, height }]} />;
}

interface PersonProps {
  x: number;
  top: number;
  label: string;
  image: ImageSource;
  isSmallLabel?: boolean;
}

/** 그림 + 아래 이름. x는 가운데 좌표다. */
function Person({ x, top, label, image, isSmallLabel = false }: PersonProps) {
  return (
    <>
      <Image
        source={image}
        contentFit="contain"
        style={[styles.personImage, { left: x - TREE.imageWidth / 2, top }]}
      />
      <Label x={x} top={top + TREE.imageHeight + 2} text={label} isSmall={isSmallLabel} />
    </>
  );
}

// 이름 칸 너비. 가운데 정렬을 위해 넉넉히 잡는다.
const LABEL_WIDTH = 140;

function Label({
  x,
  top,
  text,
  isSmall = false,
}: {
  x: number;
  top: number;
  text: string;
  isSmall?: boolean;
}) {
  return (
    <Text
      style={[
        isSmall ? styles.smallPersonLabel : styles.personLabel,
        { left: x - LABEL_WIDTH / 2, top },
      ]}
    >
      {text}
    </Text>
  );
}

function ExcludedItem({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.excludedItem}>
      <Image source={require('@/assets/icons/person-excluded.svg')} style={styles.excludedIcon} />
      <Text style={styles.excludedTitle}>{title}</Text>
      <Text style={styles.excludedDetail}>{detail}</Text>
    </View>
  );
}

function Bullet({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.bullet}>
      <Text style={styles.bulletMark}>•</Text>
      <View style={styles.bulletText}>
        <Text style={styles.bulletTitle}>{title}</Text>
        <Text style={styles.bulletDetail}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    paddingTop: GUIDE_TOP_PADDING,
    paddingBottom: spacing[16],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[20],
    backgroundColor: GUIDE_COLORS.background,
  },
  title: {
    ...guideText(fontFamilies.bold, 17),
    color: colors.textAccent,
  },
  includedBox: {
    gap: fineSpacing[6],
    paddingTop: fineSpacing[14],
    paddingBottom: spacing[16],
    paddingHorizontal: spacing[12],
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: GUIDE_COLORS.dashed,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing[12],
    paddingVertical: fineSpacing[5],
    borderRadius: radius.full,
    backgroundColor: GUIDE_COLORS.pill,
  },
  pillLabel: {
    ...guideText(fontFamilies.bold, 12),
    color: colors.textAccent,
  },
  caption: {
    ...guideText(fontFamilies.regular, 11),
    color: colors.textSecondary,
  },
  tree: {
    alignSelf: 'center',
    width: TREE.width,
    height: TREE.height,
    marginTop: fineSpacing[6],
  },
  line: {
    position: 'absolute',
    backgroundColor: GUIDE_COLORS.line,
  },
  card: {
    position: 'absolute',
    top: TREE.cardTop,
    width: TREE.cardWidth,
    height: TREE.cardHeight,
    borderRadius: radius[14],
  },
  selfCard: {
    backgroundColor: GUIDE_COLORS.selfCard,
  },
  spouseCard: {
    backgroundColor: GUIDE_COLORS.spouseCard,
  },
  personImage: {
    position: 'absolute',
    width: TREE.imageWidth,
    height: TREE.imageHeight,
  },
  selfMascot: {
    position: 'absolute',
    width: TREE.selfMascot,
    height: TREE.selfMascot,
  },
  personLabel: {
    ...guideText(fontFamilies.bold, 13),
    position: 'absolute',
    width: LABEL_WIDTH,
    textAlign: 'center',
    color: colors.textAccent,
  },
  smallPersonLabel: {
    ...guideText(fontFamilies.bold, 12),
    position: 'absolute',
    width: LABEL_WIDTH,
    textAlign: 'center',
    color: colors.textAccent,
  },
  spousePill: {
    position: 'absolute',
    left: TREE.rightX - 53,
    paddingHorizontal: fineSpacing[10],
    paddingVertical: fineSpacing[3],
    borderRadius: radius.full,
    backgroundColor: GUIDE_COLORS.spousePill,
  },
  spousePillLabel: {
    ...guideText(fontFamilies.bold, 11),
    color: GUIDE_COLORS.spousePillText,
  },
  excludedBox: {
    gap: fineSpacing[10],
    paddingTop: fineSpacing[14],
    paddingBottom: spacing[16],
    paddingHorizontal: spacing[12],
    borderRadius: radius[16],
    backgroundColor: GUIDE_COLORS.excluded,
  },
  boxTitle: {
    ...guideText(fontFamilies.bold, 13),
    color: colors.textAccent,
  },
  excludedItems: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  excludedItem: {
    flex: 1,
    alignItems: 'center',
    gap: spacing[4],
  },
  excludedIcon: {
    width: 36,
    height: 36,
  },
  excludedTitle: {
    ...guideText(fontFamilies.bold, 12),
    color: colors.textAccent,
    textAlign: 'center',
  },
  excludedDetail: {
    ...guideText(fontFamilies.regular, 11),
    color: colors.textSecondary,
    textAlign: 'center',
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
    borderLeftWidth: 1,
    borderStyle: 'dashed',
    borderColor: GUIDE_COLORS.dashed,
  },
  noteBox: {
    gap: spacing[8],
    paddingTop: fineSpacing[14],
    paddingBottom: spacing[16],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[16],
    backgroundColor: GUIDE_COLORS.note,
  },
  bullet: {
    flexDirection: 'row',
    gap: fineSpacing[6],
  },
  bulletMark: {
    ...guideText(fontFamilies.regular, 12),
    color: colors.textAccent,
  },
  bulletText: {
    flex: 1,
  },
  bulletTitle: {
    ...guideText(fontFamilies.regular, 12),
    color: colors.textAccent,
  },
  bulletDetail: {
    ...guideText(fontFamilies.regular, 11),
    color: colors.textSecondary,
  },
});
