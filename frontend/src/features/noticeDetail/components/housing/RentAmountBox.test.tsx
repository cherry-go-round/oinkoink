import { render, screen } from '@testing-library/react-native';

import type { RentConditionRow, RentValueStatus } from '../../types';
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

function renderBox(row: RentConditionRow) {
  render(
    <RentAmountBox
      row={row}
      conversion={null}
      isConversionLoading={false}
      applicantTypeLabel={null}
      onEvidencePress={jest.fn()}
    />,
  );
}

function createNoAmountRow(valueStatus: RentValueStatus) {
  return createRow({ valueStatus, deposit: null, monthlyRent: null });
}

describe('RentAmountBox', () => {
  it('금액이 공고에 없으면(NOT_STATED) 호수·금액·안내 줄만 두고 보증금 전환과 공고문 링크를 뺀다', () => {
    renderBox(createNoAmountRow('NOT_STATED'));

    expect(screen.getByText('전체 30호')).toBeTruthy();
    expect(screen.getAllByText('공고 미기재')).toHaveLength(2);
    expect(screen.getByText('공고문에 금액이 없어요. 공급기관에 확인해 주세요.')).toBeTruthy();
    expect(screen.queryByText('보증금 전환')).toBeNull();
    expect(screen.queryByText('공고문에서 보기')).toBeNull();
  });

  it.each<RentValueStatus>(['INDIVIDUAL_NOTICE', 'UNVERIFIED'])(
    '다른 값 상태(%s)는 보증금 전환 칸과 공고문 링크를 그대로 둔다',
    (valueStatus) => {
      renderBox(createNoAmountRow(valueStatus));

      expect(screen.getByText('보증금 전환')).toBeTruthy();
      expect(screen.getByText('공고문에서 보기')).toBeTruthy();
    },
  );

  it('금액이 있으면 전환 기준이 없어도 보증금 전환 칸과 공고문 링크를 둔다', () => {
    renderBox(createRow({}));

    expect(screen.getByText('5,340만 원')).toBeTruthy();
    expect(screen.getByText('보증금 전환')).toBeTruthy();
    expect(screen.getByText('공고문에서 보기')).toBeTruthy();
  });
});
