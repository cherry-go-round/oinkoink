// 가점 목록의 화면 재료. 항목 이름, 점수 구간 칩, 하나만 인정 묶음을 만든다.
// 점수는 서버 값을 그대로 쓰고 여기서 계산하지 않는다.

import { hasInputQuestions } from './labels';
import type { PointsItem } from './types';

/** 가점 항목 코드 → 화면 이름. 없는 코드는 배점표 원문에서 번호를 뗀 이름을 쓴다. */
const POINTS_ITEM_NAMES: Record<string, string> = {
  POINTS_RESIDENCE: '거주 기간',
  POINTS_RESIDENCE_STUDENT: '거주(대학생)',
  POINTS_RESIDENCE_JOBSEEKER: '거주(취업준비생)',
  POINTS_SUBSCRIPTION: '청약 납입 횟수',
  POINTS_CHILDREN: '미성년 자녀',
  POINTS_NEWLYWED: '신혼부부',
  POINTS_ENGAGED: '예비신혼부부',
  POINTS_SINGLE_PARENT: '한부모가족',
  POINTS_MARRIED_CHILD: '유자녀혼인가구',
  POINTS_PARENT_CHILD_SUPPORT: '부모·자녀 육아 지원',
  POINTS_VULNERABLE: '사회취약계층',
  POINTS_PRIOR_CONTRACT: '최근 계약 감점',
  POINTS_WELFARE: '수급자 등',
  POINTS_PARENT_HOUSING: '부모 무주택',
  POINTS_DISABLED: '장애인',
  POINTS_INCOME: '소득 수준',
  POINTS_AGE: '나이',
  POINTS_SPECIAL_DISABLED: '장애인',
  POINTS_SPECIAL_SINGLE_PARENT: '한부모가족',
  POINTS_SPECIAL_MERIT: '국가유공자 등',
};

const HOUSEHOLD_ITEM_CODES = new Set([
  'POINTS_NEWLYWED',
  'POINTS_ENGAGED',
  'POINTS_SINGLE_PARENT',
  'POINTS_MARRIED_CHILD',
]);

/** '배점기준 ⑥ 사회취약계층' → '사회취약계층'. '배점기준 ①'처럼 번호뿐이면 빈 문자열이다. */
function cleanPointsTitle(title: string): string {
  return title
    .replace(/^(?:우선공급\s*)?배점(?:기준)?\s*/, '')
    .replace(/^[①-⑳]\s*/, '')
    .replace(/\s*\d+점$/, '')
    .trim();
}

/** 화면에 보여 줄 항목 이름. 코드, 원문에서 번호를 뗀 이름, 첫 구간, 원문 순서로 찾아 비우지 않는다. */
function getPointsItemName(item: Pick<PointsItem, 'itemCode' | 'title' | 'tiers'>): string {
  return (
    POINTS_ITEM_NAMES[item.itemCode] ??
    (cleanPointsTitle(item.title) || item.tiers?.[0]?.label || item.title)
  );
}

function formatTierPoints(points: number): string {
  return points < 0 ? `−${Math.abs(points)}점` : `${points}점`;
}

/** 끝의 점수·가점·감점 표시를 뗀다. 점수는 칩에 따로 붙는다. */
function cleanTierLabel(label: string): string {
  const cleaned = label
    .replace(/\s*\d+점$/, '')
    .replace(/\s*(?:가점|감점)$/, '')
    .trim();
  return cleaned || label;
}

/**
 * 구간이 둘 이상일 때 공통인 앞 낱말을 뗀다. '청약저축 납입 6~12회' 묶음 → '6~12회'.
 * 기준이 되는 숫자는 공통이어도 남긴다('3년 이상'·'3년 미만'). 뗀 뒤 괄호로 시작하는 말이 되면 원문을 둔다.
 */
function removeCommonWords(labels: string[]): string[] {
  if (labels.length < 2) {
    return labels;
  }
  const wordLists = labels.map((label) => label.split(/\s+/));
  const shortest = Math.min(...wordLists.map((words) => words.length));
  let commonCount = 0;
  while (
    commonCount < shortest - 1 &&
    !/\d/.test(wordLists[0][commonCount]) &&
    wordLists.every((words) => words[commonCount] === wordLists[0][commonCount])
  ) {
    commonCount += 1;
  }
  if (
    wordLists.some((words) => /[()]/.test(words[commonCount]) && !/^\d/.test(words[commonCount]))
  ) {
    return labels;
  }
  // '대학생 거주 3점: 부모 모두 …'처럼 앞말을 떼면 드러나는 점수 표시도 뗀다
  return wordLists.map((words) =>
    words
      .slice(commonCount)
      .join(' ')
      .replace(/^\d+점:\s*/, ''),
  );
}

/** 배점 표의 한 줄. 왼쪽이 구간 이름, 오른쪽이 점수다. */
export interface PointsTier {
  key: string;
  label: string;
  pointsText: string;
  isActive: boolean;
}

/**
 * 구간이 하나뿐이라 이름과 같은 말일 때 쓰는 대체 이름.
 * 「장애인 — 장애인 3점」처럼 같은 말이 겹치지 않게 한다. 접은 줄의 캡션으로는 쓰지 않는다.
 */
const SINGLE_TIER_LABEL = '해당하면';

/** 항목 하나의 배점 구간. 내 구간을 하나로 정할 수 없으면 강조하지 않는다. */
function createItemTiers(item: PointsItem): PointsTier[] {
  const tiers = item.tiers ?? [];
  const labels = removeCommonWords(tiers.map((tier) => cleanTierLabel(tier.label)));
  const name = getPointsItemName(item);
  const activeCount =
    item.state === 'SCORED' ? tiers.filter((tier) => tier.points === item.points).length : 0;
  return tiers.map((tier, index) => ({
    key: `${item.itemId}-${index}`,
    label: tiers.length === 1 && labels[index] === name ? SINGLE_TIER_LABEL : labels[index],
    pointsText: formatTierPoints(tier.points),
    isActive: activeCount === 1 && tier.points === item.points,
  }));
}

/** 하나만 인정 묶음의 표. 줄마다 항목 하나다. 구간을 모르면 항목 최대점을 쓴다. */
function createGroupTiers(items: PointsItem[]): PointsTier[] {
  return items.map((item) => ({
    key: item.itemId,
    label: getPointsItemName(item),
    pointsText: formatTierPoints(item.tiers?.[0]?.points ?? item.maxPoints),
    isActive: item.state === 'SCORED',
  }));
}

/**
 * 접은 줄에서 이름 아래 보여 줄 내 구간. 강조할 구간이 없으면 null이다.
 * 대체 이름(`해당하면`)은 그 자리에서 알려 주는 것이 없어 쓰지 않는다.
 */
function getActiveTierLabel(tiers: PointsTier[]): string | null {
  const active = tiers.find((tier) => tier.isActive);
  if (!active || active.label === SINGLE_TIER_LABEL) {
    return null;
  }
  return active.label;
}

/** 가점 목록의 한 줄. 보통 항목 하나이고, 하나만 인정 묶음이면 항목 여럿이다. */
export interface PointsRow {
  key: string;
  name: string;
  isExclusive: boolean;
  /** 줄의 점수·버튼·근거를 정하는 항목. 점수를 받은 항목, 입력할 항목, 확인할 항목 순이다 */
  leadItem: PointsItem;
  /** 펼쳤을 때 보여 줄 배점 표. 구간을 모르는 응답이면 비어 있다 */
  tiers: PointsTier[];
  /** 접은 줄의 캡션으로 쓸 내 구간. 하나로 못 정하면 null */
  activeTierLabel: string | null;
  proofDocumentNames: string[];
}

function findLeadItem(items: PointsItem[]): PointsItem {
  return (
    items.find((item) => item.state === 'SCORED') ??
    items.find((item) => item.state === 'UNDETERMINED' && hasInputQuestions(item.linkAction)) ??
    items.find((item) => item.state === 'UNDETERMINED') ??
    items[0]
  );
}

function getGroupName(items: PointsItem[], exclusiveGroup: string): string {
  if (items.some((item) => HOUSEHOLD_ITEM_CODES.has(item.itemCode))) {
    return '가구 유형';
  }
  return cleanPointsTitle(exclusiveGroup) || '해당 항목';
}

function createItemRow(item: PointsItem): PointsRow {
  const tiers = createItemTiers(item);
  return {
    key: item.itemId,
    name: getPointsItemName(item),
    isExclusive: false,
    leadItem: item,
    tiers,
    activeTierLabel: getActiveTierLabel(tiers),
    proofDocumentNames: item.proofDocumentNames,
  };
}

/** 가점 항목을 화면 줄로 묶는다. 같은 묶음은 처음 나온 자리에 한 줄로 모으고, 묶음이 하나뿐이면 보통 줄이다. */
export function createPointsRows(items: readonly PointsItem[]): PointsRow[] {
  const handledGroups = new Set<string>();
  const rows: PointsRow[] = [];
  items.forEach((item) => {
    const group = item.exclusiveGroup ?? null;
    if (group === null) {
      rows.push(createItemRow(item));
      return;
    }
    if (handledGroups.has(group)) {
      return;
    }
    handledGroups.add(group);
    const members = items.filter((other) => other.exclusiveGroup === group);
    if (members.length === 1) {
      rows.push(createItemRow(item));
      return;
    }
    const groupTiers = createGroupTiers(members);
    rows.push({
      key: `group-${group}`,
      name: getGroupName(members, group),
      isExclusive: true,
      leadItem: findLeadItem(members),
      tiers: groupTiers,
      activeTierLabel: getActiveTierLabel(groupTiers),
      proofDocumentNames: [...new Set(members.flatMap((member) => member.proofDocumentNames))],
    });
  });
  return rows;
}
