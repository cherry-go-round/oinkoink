// 보증금 전환 막대가 제스처(react-native-gesture-handler)를 써서 테스트에서는 라이브러리 mock을 쓴다(-789).
import 'react-native-gesture-handler/jestSetup';

import { render, screen } from '@testing-library/react-native';

import type { DepositConversionResponse, RentConditionRow, RentValueStatus } from '../../types';
import { RentAmountBox } from './RentAmountBox';

const MAN = 10_000;

function createRow(row: Partial<RentConditionRow>): RentConditionRow {
  return {
    rentConditionId: 'rc',
    attachKind: 'HOUSE_TYPE',
    houseType: '44B',
    house: null,
    trackId: null,
    condition: null,
    rentStructure: 'DEPOSIT_MONTHLY',
    valueStatus: 'PRESENT',
    exclusiveAreaM2: 44,
    deposit: 5_340 * MAN,
    monthlyRent: 21 * MAN,
    depositBreakdown: null,
    maxConversion: null,
    minConversion: null,
    installmentInitial: null,
    marketRateRatio: null,
    leaseTerm: null,
    units: { track: null, total: 30 },
    amountBasisDate: null,
    amountBasisNote: null,
    conversionAvailable: false,
    evidenceCount: 1,
    ...row,
  };
}

function renderBox(row: RentConditionRow, conversion: DepositConversionResponse | null = null) {
  render(
    <RentAmountBox
      row={row}
      conversion={conversion}
      applicantTypeLabel={null}
      onEvidencePress={jest.fn()}
    />,
  );
}

/** 증액만 확정된 부분 결과(-755). 기본 보증금이 첫 단계라 막대 맨 왼쪽이다 */
function createIncreaseOnlyConversion(row: RentConditionRow): DepositConversionResponse {
  const base = { deposit: row.deposit ?? 0, monthlyRent: row.monthlyRent ?? 0 };
  return {
    rentConditionId: row.rentConditionId,
    houseType: row.houseType,
    noticeDate: null,
    state: 'AVAILABLE',
    base,
    directions: [],
    steps: [
      base,
      { deposit: base.deposit + 100 * MAN, monthlyRent: base.monthlyRent - 5_000 },
      { deposit: base.deposit + 200 * MAN, monthlyRent: base.monthlyRent - 10_000 },
    ],
    incompleteDirections: ['DEPOSIT_DECREASE'],
  };
}

function createNoAmountRow(valueStatus: RentValueStatus) {
  return createRow({ valueStatus, deposit: null, monthlyRent: null });
}

describe('RentAmountBox', () => {
  it('금액이 공고에 없으면(NOT_STATED) 호수·금액만 두고 안내 줄·보증금 전환·공고문 링크를 뺀다', () => {
    renderBox(createNoAmountRow('NOT_STATED'));

    expect(screen.getByText('전체 30호')).toBeTruthy();
    expect(screen.getAllByText('공고 미기재')).toHaveLength(2);
    expect(screen.queryByText('공고문에 금액이 없어요. 공급기관에 확인해 주세요.')).toBeNull();
    expect(screen.queryByText('보증금 전환')).toBeNull();
    expect(screen.queryByText('공고문에서 확인하기')).toBeNull();
  });

  it.each<RentValueStatus>(['INDIVIDUAL_NOTICE', 'UNVERIFIED'])(
    '금액이 없는 다른 값 상태(%s)도 보증금 전환 칸을 빼고 공고문 링크만 둔다(-780)',
    (valueStatus) => {
      renderBox(createNoAmountRow(valueStatus));

      expect(screen.queryByText('보증금 전환')).toBeNull();
      expect(screen.queryByText('공급기관이 금액을 따로 알려 줘요.')).toBeNull();
      expect(screen.getByText('공고문에서 확인하기')).toBeTruthy();
    },
  );

  it('금액이 있어도 전환 응답이 없으면 보증금 전환 칸을 빼고 공고문 링크만 둔다(-780)', () => {
    renderBox(createRow({}));

    expect(screen.getByText('5,340만 원')).toBeTruthy();
    expect(screen.queryByText('보증금 전환')).toBeNull();
    expect(screen.queryByText('공고문에서 확인해 주세요.')).toBeNull();
    expect(screen.getByText('공고문에서 확인하기')).toBeTruthy();
  });

  it('전환 규정이 없으면(NO_RULE) 보증금 전환 칸을 뺀다(-780)', () => {
    const row = createRow({});
    renderBox(row, { ...createIncreaseOnlyConversion(row), state: 'NO_RULE', steps: [] });

    expect(screen.queryByText('보증금 전환')).toBeNull();
  });

  it('전환할 수 있으면 보증금 전환 칸을 두고 양방향이면 안내 줄이 없다', () => {
    const row = createRow({ conversionAvailable: true });
    renderBox(row, { ...createIncreaseOnlyConversion(row), incompleteDirections: [] });

    expect(screen.getByText('보증금 전환')).toBeTruthy();
    expect(screen.queryByText(/전환은 공고문에서 확인해 주세요/)).toBeNull();
  });

  it('금액 기준 단서(amountBasisNote)는 보이지 않는다(-780)', () => {
    renderBox(createRow({ amountBasisNote: '청년 소득없음' }));

    expect(screen.queryByText('청년 소득없음')).toBeNull();
  });

  it('증액만 확정되면 감액 안내 줄을 두고, 왼쪽 끝 라벨이 「최소」 대신 「기본」이다(-755 부분 결과)', () => {
    const row = createRow({ conversionAvailable: true });
    renderBox(row, createIncreaseOnlyConversion(row));

    expect(screen.getByText('감액 전환은 공고문에서 확인해 주세요.')).toBeTruthy();
    expect(screen.getByText('기본')).toBeTruthy();
    expect(screen.queryByText('최소')).toBeNull();
    expect(screen.getByText('최대')).toBeTruthy();
  });
});
