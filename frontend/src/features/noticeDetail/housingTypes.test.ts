import {
  findGroupConversion,
  findLikeHouseType,
  listGroupFloorPlans,
  listConditionRows,
  listHouseTypeGroups,
  listRowsForHouseType,
} from './housingTypes';
import type {
  DepositConversionOption,
  FloorPlanItem,
  RentCondition,
  RentConditionRow,
} from './types';

function row(id: string, overrides: Partial<RentConditionRow> = {}): RentConditionRow {
  return {
    rentConditionId: id,
    attachKind: 'HOUSE_TYPE',
    houseType: '26A',
    house: null,
    trackId: null,
    condition: null,
    rentStructure: 'DEPOSIT_MONTHLY',
    valueStatus: 'PRESENT',
    exclusiveAreaM2: 26,
    deposit: 31_200_000,
    monthlyRent: 120_000,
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
    ...overrides,
  };
}

function condition(appliesToMe: RentCondition['appliesToMe']): RentCondition {
  return { key: 'RANK=2', appliesToMe } as RentCondition;
}

function plan(fileId: string, houseType: string | null): FloorPlanItem {
  return { fileId, houseType, complexName: null } as FloorPlanItem;
}

describe('listHouseTypeGroups', () => {
  it('배정 주택형(A15) 순서로 탭을 놓고, 배정에 없는 주택형 행은 탭으로 두지 않는다(-779)', () => {
    const rows = [
      row('a', { houseType: '44B' }),
      row('b', { houseType: '26A' }),
      row('c', { houseType: '36A' }),
    ];
    expect(listHouseTypeGroups(rows, ['26A', '36A']).map((group) => group.label)).toEqual([
      '26A',
      '36A',
    ]);
  });

  it('평택 고덕 모양: 배정 「18」 하나면 탭도 하나이고 이 신청 구분 행을 보인다(-779)', () => {
    const rows = [
      row('track-18A', { houseType: '18A', trackId: '552', deposit: 19_837_000 }),
      row('common-18-a', { houseType: '18A1 18A2', deposit: 21_003_000 }),
      row('common-18-b', { houseType: '18A1 18A2', deposit: 19_837_000 }),
      row('common-26', { houseType: '26A1', deposit: 28_102_000 }),
      row('common-36-a', { houseType: '36A3 36B3 36A2 36B2', deposit: 40_257_000 }),
      row('common-36-b', { houseType: '36A3 36B3 36A2 36B2', deposit: 38_020_000 }),
    ];
    const groups = listHouseTypeGroups(rows, ['18']);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe('18');
    expect(groups[0].label).toBe('18A');
    expect(groups[0].row.rentConditionId).toBe('track-18A');
    expect(groups[0].rows.map((item) => item.rentConditionId)).toEqual([
      'track-18A',
      'common-18-a',
      'common-18-b',
    ]);
  });

  it('용인 죽전 모양: 배정 「17」·「26」이 「17A1」·「26A1」 행과 맞는다(-779)', () => {
    const rows = [
      row('17', { houseType: '17A1', trackId: '552', deposit: 31_408_000 }),
      row('26', { houseType: '26A1', trackId: '552', deposit: 44_633_000 }),
    ];
    const groups = listHouseTypeGroups(rows, ['17', '26']);
    expect(
      groups.map((group) => [
        group.key,
        group.label,
        group.row.rentConditionId,
        group.likeHouseType,
      ]),
    ).toEqual([
      ['17', '17A1', '17', '17'],
      ['26', '26A1', '26', '26'],
    ]);
  });

  it('맞는 행이 없는 배정 주택형이 있으면 행 기준 탭으로 둔다(-779)', () => {
    const rows = [row('a', { houseType: '26A' }), row('b', { houseType: '44B' })];
    expect(listHouseTypeGroups(rows, ['26A', '59']).map((group) => group.label)).toEqual([
      '26A',
      '44B',
    ]);
  });

  it('같은 주택형 행은 한 탭으로 묶고 내 조건 행을 보인다', () => {
    const rows = [
      row('other', { condition: condition('FALSE') }),
      row('mine', { condition: condition('TRUE') }),
    ];
    const [group] = listHouseTypeGroups(rows);
    expect(group.rows).toHaveLength(2);
    expect(group.row.rentConditionId).toBe('mine');
  });

  it('내 조건 판정이 없으면 판정 없는 행, 그것도 없으면 첫 행을 보인다', () => {
    expect(
      listHouseTypeGroups([row('no', { condition: condition('FALSE') }), row('unknown')])[0].row
        .rentConditionId,
    ).toBe('unknown');
    expect(
      listHouseTypeGroups([
        row('first', { condition: condition('FALSE') }),
        row('second', { condition: condition('FALSE') }),
      ])[0].row.rentConditionId,
    ).toBe('first');
  });

  it('표기가 다른 같은 주택형(괄호·「형」)은 한 탭이다', () => {
    const groups = listHouseTypeGroups([
      row('a', { houseType: '16A형' }),
      row('b', { houseType: '16A(대학생,청년)' }),
    ]);
    expect(groups).toHaveLength(1);
  });

  it('주택형이 없는 행은 행 이름으로 묶는다', () => {
    const groups = listHouseTypeGroups([row('a', { houseType: null, attachKind: 'NOTICE' })]);
    expect(groups.map((group) => group.label)).toEqual(['공통']);
  });
});

describe('listRowsForHouseType', () => {
  it('묶음 키가 같은 행이 있으면 그 행만 쓴다', () => {
    const rows = [row('a', { houseType: '26A' }), row('b', { houseType: '26A1' })];
    expect(listRowsForHouseType('26A', rows).map((item) => item.rentConditionId)).toEqual(['a']);
  });

  it('없으면 행 이름 조각의 앞 숫자로 맞춘다', () => {
    const rows = [
      row('a', { houseType: '용인 17A1' }),
      row('b', { houseType: '26C 36A 36C' }),
      row('c', { houseType: '059.0000A' }),
      row('d', { houseType: null, attachKind: 'NOTICE' }),
    ];
    expect(listRowsForHouseType('17', rows).map((item) => item.rentConditionId)).toEqual(['a']);
    expect(listRowsForHouseType('36', rows).map((item) => item.rentConditionId)).toEqual(['b']);
    expect(listRowsForHouseType('59', rows).map((item) => item.rentConditionId)).toEqual(['c']);
    expect(listRowsForHouseType('44', rows)).toEqual([]);
  });
});

describe('findGroupConversion', () => {
  it('탭에 묶인 행 이름으로 보증금 전환을 찾는다', () => {
    const [group] = listHouseTypeGroups([row('a', { houseType: '26A' })]);
    const options = [
      { houseType: '36A', conversion: {} },
      { houseType: '26A', conversion: {} },
    ] as DepositConversionOption[];
    expect(findGroupConversion(group, options)?.houseType).toBe('26A');
    expect(findGroupConversion(group, [])).toBeNull();
  });

  it('행 이름이 여럿 묶인 탭은 금액 상자에 보이는 행의 전환을 먼저 찾는다(-779)', () => {
    const [group] = listHouseTypeGroups(
      [
        row('common', { houseType: '18A1 18A2' }),
        row('track', { houseType: '18A', trackId: '552' }),
      ],
      ['18'],
    );
    const options = [
      { houseType: '18A1 18A2', conversion: {} },
      { houseType: '18A', conversion: {} },
    ] as DepositConversionOption[];
    expect(findGroupConversion(group, options)?.houseType).toBe('18A');
  });

  it('같은 주택형도 고른 행 id의 전환을 쓴다(-793)', () => {
    const rows = [row('ga', { houseType: '32A' }), row('na', { houseType: '32A' })];
    const [group] = listHouseTypeGroups(rows);
    const options = [
      { rentConditionId: 'ga', houseType: '32A', conversion: {} },
      { rentConditionId: 'na', houseType: '32A', conversion: {} },
    ] as DepositConversionOption[];
    expect(findGroupConversion(group, options, rows[1])?.rentConditionId).toBe('na');
    expect(findGroupConversion(group, options)?.rentConditionId).toBe('ga');
  });
});

describe('listConditionRows', () => {
  function keyed(key: string, appliesToMe: RentCondition['appliesToMe'] = null): RentCondition {
    return { key, appliesToMe, missingFields: [] };
  }

  it('같은 주택형에 조건이 다른 행이 여럿이면 조건마다 한 행을 고를 수 있게 한다(-793 인제서화)', () => {
    const [group] = listHouseTypeGroups([
      row('ga', { houseType: '32A', attachKind: 'NOTICE', condition: keyed('GROUP=가') }),
      row('na', { houseType: '32A', attachKind: 'NOTICE', condition: keyed('GROUP=나') }),
    ]);
    expect(listConditionRows(group).map((item) => item.rentConditionId)).toEqual(['ga', 'na']);
  });

  it('조건이 하나뿐이거나 내 조건이 아닌 행을 빼고 하나가 남으면 고를 것이 없다', () => {
    const [single] = listHouseTypeGroups([row('a', { houseType: '26A' })]);
    expect(listConditionRows(single)).toEqual([]);
    const [mine] = listHouseTypeGroups([
      row('le50', { condition: keyed('INCOME=LE50', 'TRUE') }),
      row('gt50', { condition: keyed('INCOME=GT50_LE100', 'FALSE') }),
    ]);
    expect(listConditionRows(mine)).toEqual([]);
  });

  it('같은 조건 키의 행은 이 신청 구분 행을 고르고, 전환 방향 행은 조건으로 나누지 않는다', () => {
    const [group] = listHouseTypeGroups([
      row('common-ga', { condition: keyed('GROUP=GA') }),
      row('track-ga', { condition: keyed('GROUP=GA'), trackId: 'AT-1' }),
      row('na', { condition: keyed('GROUP=NA') }),
    ]);
    expect(listConditionRows(group).map((item) => item.rentConditionId)).toEqual([
      'track-ga',
      'na',
    ]);
    const [conversion] = listHouseTypeGroups([
      row('up', { condition: keyed('CONVERSION=RENT_TO_DEPOSIT') }),
      row('down', { condition: keyed('CONVERSION=DEPOSIT_TO_RENT') }),
    ]);
    expect(listConditionRows(conversion)).toEqual([]);
  });
});

describe('listGroupFloorPlans', () => {
  const plans = [plan('26a', '26A형'), plan('36a', '36A'), plan('all', null)];

  it('탭 주택형에 맞는 평면도만 보인다', () => {
    const [group] = listHouseTypeGroups([row('a', { houseType: '26A' })]);
    expect(listGroupFloorPlans(group, plans).map((item) => item.fileId)).toEqual(['26a']);
  });

  it('맞는 평면도가 없으면 단지 평면도, 주택형 없는 탭도 단지 평면도만', () => {
    const [noMatch] = listHouseTypeGroups([row('a', { houseType: '51A' })]);
    expect(listGroupFloorPlans(noMatch, plans).map((item) => item.fileId)).toEqual(['all']);
    const [common] = listHouseTypeGroups([row('b', { houseType: null, attachKind: 'NOTICE' })]);
    expect(listGroupFloorPlans(common, plans).map((item) => item.fileId)).toEqual(['all']);
  });
});

describe('findLikeHouseType', () => {
  it('탭 키와 묶음 키가 같은 A15 주택형을 고른다', () => {
    expect(findLikeHouseType('16A', ['16A', '26A-1 (주거약자)'], 2)).toBe('16A');
    expect(findLikeHouseType('36B/36C', ['36A', '36B/36C'], 2)).toBe('36B/36C');
  });

  it('여럿이 맞으면 첫 번째를 고르지 않고 null', () => {
    expect(findLikeHouseType('16A', ['16A', '16A형'], 2)).toBeNull();
  });

  it('못 찾으면 null, 주택형 없는 탭은 탭·주택형이 하나씩일 때만 그것', () => {
    expect(findLikeHouseType('29', ['29S'], 1)).toBeNull();
    expect(findLikeHouseType('title:공통', ['59A'], 1)).toBe('59A');
    expect(findLikeHouseType('title:공통', ['59A', '74B'], 1)).toBeNull();
  });
});

describe('저장된 주택형 키로 맞추기(-799)', () => {
  it('글자가 달라도 키가 같은 행을 탭에 묶는다(동탄 「16AS (주거약자)」 ↔ 「16AS」)', () => {
    const rows = [
      row('a', { houseType: '16AS', houseTypeKey: '16AS' }),
      row('b', { houseType: '26A', houseTypeKey: '26A' }),
    ];
    const groups = listHouseTypeGroups(rows, ['16AS (주거약자)', '26A'], {
      '16AS (주거약자)': '16AS',
      '26A': '26A',
    });
    expect(
      groups.map((group) => [group.key, group.row.rentConditionId, group.houseTypeKey]),
    ).toEqual([
      ['16AS (주거약자)', 'a', '16AS'],
      ['26A', 'b', '26A'],
    ]);
  });

  it('키가 있으면 앞 숫자만 같은 다른 주택형 행을 붙이지 않는다(동탄 A4-1 「26A」 ↔ 「26A-1(주거약자)」)', () => {
    const rows = [row('a1', { houseType: '26A-1(주거약자)', houseTypeKey: '26A-1' })];
    expect(listRowsForHouseType('26A', rows, '26A')).toEqual([]);
    expect(listRowsForHouseType('26A', rows)).toHaveLength(1); // 키가 없으면 지금 규칙(앞 숫자)
  });

  it('키 조각이 한쪽에 모두 들면 같은 주택형이다(「25A」 배정 ↔ 「25A 25B」 행)', () => {
    const rows = [row('ab', { houseType: '25A 25B', houseTypeKey: '25A,25B' })];
    expect(listRowsForHouseType('25A', rows, '25A').map((found) => found.rentConditionId)).toEqual([
      'ab',
    ]);
  });

  it('행 기준 탭은 키가 같은 A15 주택형으로 찜한다', () => {
    expect(findLikeHouseType('41C', ['41C(복층)'], 1, '41C', { '41C(복층)': '41C' })).toBe(
      '41C(복층)',
    );
    expect(
      findLikeHouseType('41C', ['41A/41B (복층)'], 1, '41C', { '41A/41B (복층)': '41A/41B' }),
    ).toBe(null);
  });

  it('탭 평면도는 이름이 달라도 키가 같으면 보인다(「16A」 ↔ 「16(수급자,고령자)」)', () => {
    const groups = listHouseTypeGroups(
      [row('a', { houseType: '16A', houseTypeKey: '16' })],
      ['16A'],
      {
        '16A': '16',
      },
    );
    const plans = [{ ...plan('p16', '16(수급자,고령자)'), houseTypeKey: '16' }, plan('all', null)];
    expect(listGroupFloorPlans(groups[0], plans).map((found) => found.fileId)).toEqual(['p16']);
  });
});

describe('겹치는 탭 이름(-810)', () => {
  it('배정 기준 탭 이름이 겹치면 그 탭들만 배정 주택형 이름으로 보인다(오산 26D)', () => {
    const rows = [
      row('ga', {
        houseType: '26D',
        condition: { key: 'GROUP=GA', appliesToMe: null } as RentCondition,
      }),
      row('na', {
        houseType: '26D',
        condition: { key: 'GROUP=NA', appliesToMe: null } as RentCondition,
      }),
      row('36', { houseType: '36A' }),
    ];
    expect(
      listHouseTypeGroups(rows, ['26D', '26D (주거약자용)', '36A']).map((group) => [
        group.label,
        group.likeHouseType,
      ]),
    ).toEqual([
      ['26D', '26D'],
      ['26D (주거약자용)', '26D (주거약자용)'],
      ['36A', '36A'],
    ]);
  });

  it('겹치지 않으면 행 이름 그대로다(배정 「17」 ↔ 행 「17A1」)', () => {
    const rows = [row('a', { houseType: '17A1' })];
    expect(listHouseTypeGroups(rows, ['17']).map((group) => group.label)).toEqual(['17A1']);
  });
});
