import type { RentConditionRow } from '@/features/noticeDetail/types';

import {
  findHouseLike,
  getLikeEntryCopy,
  getLikedPopupCopy,
  isUnitLiked,
  listHouseTypeOptions,
  listLikeChanges,
} from './likeEntry';
import type { HouseLike } from './types';

const MAN = 10_000;

function createRow(row: Partial<RentConditionRow>): RentConditionRow {
  return {
    rentConditionId: 'rc',
    attachKind: 'HOUSE_TYPE',
    houseType: '26A',
    house: null,
    trackId: null,
    condition: null,
    rentStructure: 'DEPOSIT_MONTHLY',
    valueStatus: 'PRESENT',
    exclusiveAreaM2: 26,
    deposit: 3_120 * MAN,
    monthlyRent: 12 * MAN,
    depositBreakdown: null,
    maxConversion: null,
    minConversion: null,
    installmentInitial: null,
    marketRateRatio: null,
    leaseTerm: null,
    units: null,
    amountBasisDate: null,
    amountBasisNote: null,
    conversionAvailable: false,
    evidenceCount: 0,
    ...row,
  };
}

function createLike(like: Partial<HouseLike>): HouseLike {
  return {
    recruitUnitId: 'unit-a',
    houseType: '26A',
    name: '다산역 행복주택',
    regionLabel: null,
    exclusiveAreaM2: 26,
    rent: null,
    rentRange: null,
    rentConditional: false,
    saved: false,
    likedAt: '2026-11-11T10:00:00+09:00',
    complex: null,
    ...like,
  };
}

describe('getLikeEntryCopy', () => {
  it('찜 개수에 따라 입구 문구와 누를 수 있는지가 바뀐다', () => {
    expect(getLikeEntryCopy(0)).toEqual({
      text: '마음에 드는 주택을 찜해 봐요!',
      description: null,
      isPressable: false,
      isWorldCup: false,
    });
    expect(getLikeEntryCopy(1)).toEqual({
      text: '찜한 주택 1개 저장하기',
      description: null,
      isPressable: true,
      isWorldCup: false,
    });
    expect(getLikeEntryCopy(4)).toEqual({
      text: '주택 이상형 월드컵',
      description: '찜한 주택 중 가장 마음에 드는 곳을 골라보세요.',
      isPressable: true,
      isWorldCup: true,
    });
  });
});

describe('getLikedPopupCopy', () => {
  it('1개면 1개 더 찜하라고, 2개 이상이면 월드컵으로 안내한다', () => {
    expect(getLikedPopupCopy(1)).toEqual({
      description: '지금 찜한 주택은 1개예요. 1개 더 찜하면 이상형 월드컵을 할 수 있어요.',
      primaryLabel: '찜한 주택 1개 저장하기',
    });
    expect(getLikedPopupCopy(3)).toEqual({
      description: '이 공고에서 찜한 주택이 3개예요.',
      primaryLabel: '찜한 주택 3개로 이상형 월드컵 하기',
    });
  });
});

describe('찜 찾기', () => {
  const likes = [createLike({ recruitUnitId: 'unit-a', houseType: '36A' })];

  it('같은 모집단위의 찜이 하나라도 있으면 단지 하트를 채운다', () => {
    expect(isUnitLiked(likes, 'unit-a')).toBe(true);
    expect(isUnitLiked(likes, 'unit-b')).toBe(false);
  });

  it('모집단위와 주택형이 모두 같아야 그 주택형의 찜이다', () => {
    expect(findHouseLike(likes, 'unit-a', '36A')).toBe(likes[0]);
    expect(findHouseLike(likes, 'unit-a', '26A')).toBeUndefined();
  });
});

describe('listHouseTypeOptions', () => {
  it('주택형은 A15 순서대로 두고, 내게 해당하지 않는 행의 금액은 쓰지 않는다', () => {
    const options = listHouseTypeOptions(
      ['36A', '26A'],
      [
        createRow({
          houseType: '26A',
          deposit: 3_640 * MAN,
          monthlyRent: 14 * MAN,
          condition: { key: 'RANK=1', appliesToMe: 'FALSE', missingFields: [] },
        }),
        createRow({
          houseType: '36A',
          exclusiveAreaM2: 36,
          deposit: 4_280 * MAN,
          monthlyRent: 16 * MAN,
        }),
        createRow({ houseType: '26A' }),
      ],
    );

    expect(options).toEqual([
      {
        houseType: '36A',
        pyeongText: '11평',
        rentText: '보증금 4,280만 원 · 월 16만 원',
        isAvailable: true,
      },
      {
        houseType: '26A',
        pyeongText: '8평',
        rentText: '보증금 3,120만 원 · 월 12만 원',
        isAvailable: true,
      },
    ]);
  });

  it('배정 주택형 이름이 숫자뿐이어도(17 ↔ 17A1) 금액·평을 찾고, 이 신청 구분 행을 먼저 쓴다(-779)', () => {
    const options = listHouseTypeOptions(
      ['17', '18'],
      [
        createRow({
          houseType: '17A1',
          exclusiveAreaM2: 17.5,
          deposit: 3_140 * MAN,
          trackId: '552',
        }),
        createRow({ houseType: '18A1 18A2', exclusiveAreaM2: 18, deposit: 2_100 * MAN }),
        createRow({ houseType: '18A', exclusiveAreaM2: 18, deposit: 1_983 * MAN, trackId: '552' }),
      ],
    );

    expect(options.map((option) => [option.houseType, option.pyeongText, option.rentText])).toEqual(
      [
        ['17', '5평', '보증금 3,140만 원 · 월 12만 원'],
        ['18', '5평', '보증금 1,983만 원 · 월 12만 원'],
      ],
    );
  });

  it('금액 값이 없는 주택형은 금액 줄을 비운다', () => {
    expect(
      listHouseTypeOptions(
        ['44B'],
        [
          createRow({
            houseType: '44B',
            exclusiveAreaM2: 44,
            valueStatus: 'NOT_STATED',
            deposit: null,
            monthlyRent: null,
          }),
        ],
      ),
    ).toEqual([{ houseType: '44B', pyeongText: '13평', rentText: null, isAvailable: true }]);
  });

  it('A17에 그 주택형 행이 없으면 주택형 없는 행으로 보인다', () => {
    // 금액 미기재 공고(실서버 N-LH-0000061206): A17 행에 주택형이 없어도 A15 주택형으로 찜할 수 있다
    const notStated = createRow({
      houseType: null,
      exclusiveAreaM2: null,
      valueStatus: 'NOT_STATED',
      deposit: null,
      monthlyRent: null,
    });
    expect(listHouseTypeOptions(['59A', '74B'], [notStated])).toEqual([
      { houseType: '59A', pyeongText: '18평', rentText: null, isAvailable: true },
      { houseType: '74B', pyeongText: '22평', rentText: null, isAvailable: true },
    ]);
  });

  it('배정과 A17 이름이 달라도 앞 숫자가 같으면 그 행 금액을 쓴다(29S ↔ 29, -779)', () => {
    expect(
      listHouseTypeOptions(['29S'], [createRow({ houseType: '29', exclusiveAreaM2: 29 })]),
    ).toEqual([
      {
        houseType: '29S',
        pyeongText: '9평',
        rentText: '보증금 3,120만 원 · 월 12만 원',
        isAvailable: true,
      },
    ]);
  });

  it('그 주택형 행이 모두 내게 해당하지 않으면 찜할 수 없는 주택형이다', () => {
    const notForMe = { key: 'RANK=1', appliesToMe: 'FALSE' as const, missingFields: [] };
    expect(
      listHouseTypeOptions(
        ['44B'],
        [createRow({ houseType: '44B', exclusiveAreaM2: 44, condition: notForMe })],
      ),
    ).toEqual([{ houseType: '44B', pyeongText: '13평', rentText: null, isAvailable: false }]);
  });

  it('평은 그 주택형 행의 전용면적으로, 없으면 이름 앞 숫자로 센다', () => {
    expect(
      listHouseTypeOptions(
        ['26A', '공통형'],
        [createRow({ houseType: '26A', exclusiveAreaM2: 29.5 })],
      ).map((option) => option.pyeongText),
    ).toEqual(['9평', null]);
  });

  it('배정 주택형이 없으면 빈 목록이다', () => {
    expect(listHouseTypeOptions([], [createRow({ houseType: '26A' })])).toEqual([]);
  });
});

describe('listLikeChanges', () => {
  it('처음 찜과 시트 안 임시 찜을 비교해 더할 것·뺄 것만 고른다', () => {
    expect(listLikeChanges(['26A', '36A'], ['36A', '44B'])).toEqual({
      added: ['44B'],
      removed: ['26A'],
    });
    expect(listLikeChanges(['26A'], ['26A'])).toEqual({ added: [], removed: [] });
  });
});
