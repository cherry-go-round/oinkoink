import {
  filterScheduleEventsByChannel,
  findBaseConversionStepIndex,
  formatManUnit,
  formatWon,
  formatWonRange,
  getAreaText,
  getComparisonPartLine,
  getComparisonText,
  getConditionBadge,
  getConditionName,
  getConditionReason,
  getNoticeApplyButtonLabel,
  getRentConditionLabel,
  getIncompleteDirectionText,
  getDisplayComparison,
  getEligibilityStepCopy,
  getMissingFieldsPhrase,
  getNoticeFileSections,
  getPlainStepCopy,
  getRankConditionName,
  getRankStepCopy,
  getNearbyCountText,
  getRentAmountText,
  getRentStatusText,
  getScheduleDateText,
  getScheduleEventName,
  getTrackSummary,
  hasInputQuestions,
  isDirectCheckCondition,
  listRentRowNotes,
  listScheduleChannelTabs,
  listScheduleConditionLabels,
  listScheduleSteps,
} from './labels';
import type {
  AssessmentTrack,
  Comparison,
  ComparisonPart,
  EligibilityCondition,
  MissingField,
  DepositConversionDirection,
  DepositConversionResponse,
  NoticeFile,
  RankingResponse,
  RentConditionRow,
  ScheduleEvent,
  SelectionMethodTrack,
} from './types';

/** 임대조건 행. 단지형 보증금·월세 행을 기본으로 필요한 칸만 바꾼다. */
function createRentRow(overrides: Partial<RentConditionRow> = {}): RentConditionRow {
  return {
    rentConditionId: 'rc-test',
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

describe('금액·면적 표기', () => {
  it.each([
    [31_200_000, '3,120만'],
    [42_000, '4만 2,000'],
    [9_500, '9,500'],
    [0, '0'],
  ])('formatManUnit(%d) → %s', (amount, expected) => {
    expect(formatManUnit(amount)).toBe(expected);
  });

  it.each([
    [31_200_000, '3,120만 원'],
    [10_000, '1만 원'],
    [42_000, '4만 2,000원'],
    [9_500, '9,500원'],
    [0, '0원'],
  ])('formatWon(%d) → %s', (amount, expected) => {
    expect(formatWon(amount)).toBe(expected);
  });

  it('금액 범위는 단위를 끝에만 붙이고, 같으면 하나만 보인다', () => {
    expect(formatWonRange({ min: 31_200_000, max: 53_400_000 })).toBe('3,120만~5,340만 원');
    expect(formatWonRange({ min: 31_200_000, max: 31_200_000 })).toBe('3,120만 원');
  });

  it('전용면적은 소수 둘째 자리까지, 평은 반올림한다', () => {
    expect(getAreaText(26)).toBe('전용 26㎡ · 약 8평');
    expect(getAreaText(26.456)).toBe('전용 26.46㎡ · 약 8평');
  });
});

describe('값 상태 문구', () => {
  it.each([
    ['PRESENT', null],
    ['NOT_APPLICABLE', '해당 없음'],
    ['NOT_STATED', '공고 미기재'],
    ['INDIVIDUAL_NOTICE', '추후 개별 안내'],
    ['UNVERIFIED', '확인 중'],
  ] as const)('getRentStatusText(%s) → %s', (status, expected) => {
    expect(getRentStatusText(status)).toBe(expected);
  });

  it('값이 있으면 금액을, 값이 없으면 상태 문구를 보인다', () => {
    expect(getRentAmountText(createRentRow(), 'deposit')).toBe('3,120만 원');
    expect(getRentAmountText(createRentRow(), 'monthlyRent')).toBe('12만 원');
    expect(getRentAmountText(createRentRow({ valueStatus: 'NOT_STATED' }), 'deposit')).toBe(
      '공고 미기재',
    );
  });

  it('값이 있다는데 금액이 비면 전세 월세만 없음, 시세 비율이 있으면 그 표기, 그 밖은 확인 중', () => {
    const jeonse = createRentRow({ rentStructure: 'JEONSE', monthlyRent: null });
    expect(getRentAmountText(jeonse, 'monthlyRent')).toBe('없음');

    const unitWithRatio = createRentRow({
      monthlyRent: null,
      marketRateRatio: { min: 0.4, max: 0.4, sourceText: '시중 시세의 40%' },
    });
    expect(getRentAmountText(unitWithRatio, 'deposit')).toBe('3,120만 원');
    expect(getRentAmountText(unitWithRatio, 'monthlyRent')).toBe('시중 시세의 40%');

    const unknown = createRentRow({ deposit: null, monthlyRent: null });
    expect(getRentAmountText(unknown, 'deposit')).toBe('확인 중');
    expect(getRentAmountText(unknown, 'monthlyRent')).toBe('확인 중');
    expect(
      getRentAmountText(createRentRow({ rentStructure: 'JEONSE', deposit: null }), 'deposit'),
    ).toBe('확인 중');
  });
});

describe('임대조건 안내 줄', () => {
  it('값 상태 문장과 금액 기준 단서는 보이지 않는다(-780)', () => {
    const unverified = createRentRow({
      deposit: null,
      monthlyRent: null,
      amountBasisNote: '첨부 공급가능주택 목록 참조',
    });
    expect(listRentRowNotes(unverified)).toEqual([]);
    expect(listRentRowNotes(createRentRow({ amountBasisNote: '청년 소득없음' }))).toEqual([]);
    expect(listRentRowNotes(createRentRow({ valueStatus: 'INDIVIDUAL_NOTICE' }))).toEqual([]);
  });

  it('시세 비율을 금액 칸에 보였으면 안내 줄에서 빼고, 아니면 안내 줄에 둔다', () => {
    const ratio = { min: 0.4, max: 0.4, sourceText: '시중 시세의 40%' };
    expect(listRentRowNotes(createRentRow({ monthlyRent: null, marketRateRatio: ratio }))).toEqual(
      [],
    );
    expect(listRentRowNotes(createRentRow({ marketRateRatio: ratio }))).toEqual([
      '시중 시세의 40%',
    ]);
  });

  it('공고 미기재·전세 월세 없음에도 안내 줄이 없다', () => {
    expect(listRentRowNotes(createRentRow({ valueStatus: 'NOT_STATED' }))).toEqual([]);
    expect(listRentRowNotes(createRentRow({ rentStructure: 'JEONSE', monthlyRent: null }))).toEqual(
      [],
    );
  });
});

describe('보증금 전환(A18)', () => {
  const increase: DepositConversionDirection = {
    conversionRuleId: 'cr-up',
    direction: 'DEPOSIT_INCREASE',
    annualRate: 0.06,
    stepAmount: 1_000_000,
    limit: { kind: 'TABLE', value: 34_200_000 },
    rentFloor: null,
    restricted: false,
    formulaText: null,
    rounding: 'FLOOR_WON',
    evidenceCount: 1,
  };
  const decrease: DepositConversionDirection = {
    ...increase,
    conversionRuleId: 'cr-down',
    direction: 'DEPOSIT_DECREASE',
    annualRate: 0.035,
    restricted: true,
  };
  // 매입 기준: 300만 원 증액 → 월 15,000원 감소(명세 A18 검증 예)
  const conversion: DepositConversionResponse = {
    rentConditionId: 'rc-test',
    houseType: '26A',
    noticeDate: '2026-10-16',
    state: 'AVAILABLE',
    base: { deposit: 31_200_000, monthlyRent: 120_000 },
    directions: [increase, decrease],
    steps: [
      { deposit: 30_200_000, monthlyRent: 122_916 },
      { deposit: 31_200_000, monthlyRent: 120_000 },
      { deposit: 32_200_000, monthlyRent: 115_000 },
      { deposit: 33_200_000, monthlyRent: 110_000 },
      { deposit: 34_200_000, monthlyRent: 105_000 },
    ],
    incompleteDirections: [],
  };

  it('기본 보증금이 있는 단계를 「기본」으로 고른다', () => {
    expect(findBaseConversionStepIndex(conversion)).toBe(1);
  });

  it('확정하지 못한 방향이 있으면 그 방향만 공고문 안내를 만든다(-755 부분 결과)', () => {
    expect(getIncompleteDirectionText(conversion)).toBeNull();
    expect(
      getIncompleteDirectionText({ ...conversion, incompleteDirections: ['DEPOSIT_DECREASE'] }),
    ).toBe('감액 전환은 공고문에서 확인해 주세요.');
    expect(
      getIncompleteDirectionText({ ...conversion, incompleteDirections: ['DEPOSIT_INCREASE'] }),
    ).toBe('증액 전환은 공고문에서 확인해 주세요.');
    expect(
      getIncompleteDirectionText({
        ...conversion,
        state: 'RULE_INCOMPLETE',
        incompleteDirections: ['DEPOSIT_INCREASE', 'DEPOSIT_DECREASE'],
      }),
    ).toBeNull();
  });
});

describe('금액 조건 칩 이름(-793)', () => {
  it('알려진 조건 키는 사람 말로 보인다', () => {
    expect(getRentConditionLabel('GROUP=GA')).toBe('「가」군');
    expect(getRentConditionLabel('GROUP=나')).toBe('「나」군');
    expect(getRentConditionLabel('INCOME=GT50_LE100')).toBe('소득 50% 초과 100% 이하');
    expect(getRentConditionLabel('RANK=2,3')).toBe('2·3순위');
    expect(getRentConditionLabel('BAND=1')).toBe('1구간');
    expect(getRentConditionLabel('CHANNEL=ONLINE,RANK=1')).toBe('인터넷 · 1순위');
    expect(getRentConditionLabel(null)).toBe('전체');
    expect(getRentConditionLabel('ALL')).toBe('전체');
  });

  // 11/15 서버 현재 공고의 조건 키(-807). 화면에 영문 코드를 보이지 않는다
  it.each([
    ['TARGET=ELDERLY', '고령자'],
    ['TARGET=HOUSING_BENEFIT', '주거급여수급자'],
    ['TARGET=YOUTH_INCOME', '청년(소득 있음)'],
    ['TARGET=STUDENT_YOUTH_NOINCOME', '대학생/청년(소득 없음)'],
    ['TARGET=INDUSTRIAL_WORKER', '산업단지 근로자'],
    // 전주1산단 36A 「산업단지근로자, 신혼부부·한부모가족」: 둘 중 하나면 같은 금액
    ['TARGET=INDUSTRIAL_WORKER_NEWLYWED', '산업단지 근로자/신혼부부·한부모'],
    ['TARGET=NEWLYWED', '신혼부부'],
    ['TARGET=ELDERLY_OTHER', '고령자(주거약자용 외)'],
    ['TARGET=YOUTH,INCOME=ABSENT', '청년 · 소득 없음'],
    ['TARGET=대학생,청년(소득無)', '대학생/청년(소득 없음)'],
    ['TARGET=청년(소득有)', '청년(소득 있음)'],
    ['TARGET=고령자', '고령자'],
    ['TARGET=산단근로자', '산업단지 근로자'],
    ['HOUSING_BENEFIT=Y,HOUSEHOLD=3', '주거급여수급자 · 3인 가구'],
    ['HOUSING_BENEFIT=N', '주거급여 비수급자'],
    ['INCOME=RECIPIENT', '수급자'],
    ['INCOME=OTHER', '그 외'],
    ['HOUSEHOLD=1', '1인 가구'],
    ['INCOME_TIER=2', '2구간'],
    ['TIER=6', '6구간'],
  ])('%s → %s', (key, label) => {
    expect(getRentConditionLabel(key)).toBe(label);
  });

  it('표에 없는 영문 값은 아는 말로 읽고, 모르는 말이 있으면 「기타 조건」이다', () => {
    expect(getRentConditionLabel('TARGET=YOUTH_NOINCOME')).toBe('청년 소득 없음');
    expect(getRentConditionLabel('TARGET=SINGLE_PARENT')).toBe('기타 조건');
    expect(getRentConditionLabel('SUPPLY=Y')).toBe('기타 조건');
    expect(getRentConditionLabel('FLOOR=고층')).toBe('고층');
  });
});

describe('조건 표기', () => {
  it('조건 이름은 항목 코드 → 비교 칸 → 원문 대상 순서로 고른다', () => {
    expect(
      getConditionName({ itemCode: 'INCOME', subjectLabel: '월평균소득', comparison: null }),
    ).toBe('소득');
    expect(
      getConditionName({ itemCode: 'OTHER_PET', subjectLabel: '반려동물', comparison: null }),
    ).toBe('기타 반려동물');
    expect(
      getConditionName({
        itemCode: null,
        subjectLabel: '만 나이',
        comparison: createComparison({ field: 'age' }),
      }),
    ).toBe('나이');
    expect(getConditionName({ itemCode: null, subjectLabel: '만 나이', comparison: null })).toBe(
      '만 나이',
    );
  });

  describe('직접 확인 줄 이름(-661)', () => {
    const foreigner = {
      itemCode: 'FOREIGNER',
      subjectLabel: '외국인 신청 불가',
      comparison: null,
      reasonCode: 'DIRECT_CHECK',
    };
    const spouseForeigner = {
      ...foreigner,
      subjectLabel: '배우자 미등록 외국인·재외국민 신청 불가',
    };

    it('항목 코드가 같아도 원문 대상을 써서 줄끼리 구분된다', () => {
      expect(getConditionName(foreigner)).toBe('외국인 신청 불가');
      expect(getConditionName(spouseForeigner)).toBe('배우자 미등록 외국인·재외국민 신청 불가');
    });

    it('칸 없는 규칙(OTHER_…)도 「기타 」를 붙이지 않는다', () => {
      expect(
        getConditionName({
          itemCode: 'OTHER_SPOUSE_RESIDENT',
          subjectLabel: '임대주택 기 거주 임차인의 배우자는 중복 입주 불가',
          comparison: null,
          reasonCode: 'DIRECT_CHECK',
        }),
      ).toBe('임대주택 기 거주 임차인의 배우자는 중복 입주 불가');
    });

    it('원문 대상이 비면 지금처럼 항목 이름을 쓴다', () => {
      expect(getConditionName({ ...foreigner, subjectLabel: '' })).toBe('국적');
      expect(getConditionName({ ...foreigner, subjectLabel: '  ' })).toBe('국적');
    });

    it('직접 확인이 아닌 줄은 항목 이름을 그대로 쓴다', () => {
      expect(getConditionName({ ...foreigner, reasonCode: 'CLAUSE_UNCERTAIN' })).toBe('국적');
      expect(getConditionName({ ...foreigner, reasonCode: null })).toBe('국적');
      expect(getConditionName({ ...foreigner, itemCode: 'OTHER_PET', reasonCode: undefined })).toBe(
        '기타 외국인 신청 불가',
      );
    });
  });

  describe('소득·자산·자동차 줄의 대상', () => {
    const car = { itemCode: 'CAR', subjectLabel: '자동차가액', comparison: null };

    it.each<[string, MissingField['relation'], string]>([
      ['spouse_car_value', null, '배우자 자동차'],
      ['co_registered_parents_car_value', null, '부모 자동차'],
      ['co_registered_members_car_value', null, '세대원 자동차'],
      ['car_value', 'PARENT', '부모 자동차'],
    ])('빠진 칸 %s(%s)는 %s로 보인다', (field, relation, name) => {
      expect(getConditionName({ ...car, missingFields: [{ field, relation }] })).toBe(name);
    });

    it('대상이 여럿이면 이어 쓰고 같은 이름은 한 번만 쓴다', () => {
      expect(
        getConditionName({
          ...car,
          missingFields: [
            { field: 'spouse_car_value', relation: null },
            { field: 'car_value', relation: 'PARENT' },
            { field: 'co_registered_parents_car_value', relation: null },
          ],
        }),
      ).toBe('배우자 자동차·부모 자동차');
    });

    it('소득·자산을 묶은 규칙은 항목 코드와 달라도 빠진 칸 이름을 쓴다', () => {
      expect(
        getConditionName({
          itemCode: 'INCOME',
          subjectLabel: '소득·자산',
          comparison: null,
          missingFields: [
            { field: 'spouse_monthly_income', relation: null },
            { field: 'co_registered_parents_total_assets', relation: null },
            { field: 'spouse_car_value', relation: null },
          ],
        }),
      ).toBe('배우자 소득·부모 자산·배우자 자동차');
    });

    it('본인 칸만 비었거나 빠진 칸이 없으면 항목 이름을 쓴다', () => {
      expect(
        getConditionName({
          ...car,
          missingFields: [{ field: 'applicant_car_value', relation: null }],
        }),
      ).toBe('자동차');
      expect(getConditionName({ ...car, missingFields: [] })).toBe('자동차');
    });

    it('다른 항목과 이름을 모르는 칸은 그대로 둔다', () => {
      const missingFields = [{ field: 'spouse_birth_date', relation: null }];
      expect(getConditionName({ ...car, missingFields })).toBe('자동차');
      expect(
        getConditionName({
          itemCode: 'AGE',
          subjectLabel: '만 나이',
          comparison: null,
          missingFields: [{ field: 'spouse_car_value', relation: null }],
        }),
      ).toBe('나이');
    });

    it('사유 문구도 대상을 쓴다', () => {
      expect(getMissingFieldsPhrase([{ field: 'spouse_car_value', relation: null }])).toBe(
        '배우자 자동차를 입력하면',
      );
      expect(getMissingFieldsPhrase([{ field: 'total_assets', relation: 'PARENT' }])).toBe(
        '부모 자산을 입력하면',
      );
    });
  });

  describe('물을 질문이 없는 입력 필요 줄', () => {
    const condition = {
      result: 'NEEDS_INPUT',
      missingFields: [{ field: 'spouse_car_value', relation: null }],
      linkAction: { type: 'INPUT', questionIds: [] },
    } as unknown as EligibilityCondition;
    const withQuestion = {
      ...condition,
      linkAction: { type: 'INPUT', questionIds: ['Q22-7p'] },
    } as EligibilityCondition;

    it('「미확인」 배지와 입력을 요구하지 않는 사유를 쓴다', () => {
      expect(getConditionBadge(condition)).toEqual({ label: '미확인', tone: 'neutral' });
      expect(getConditionReason(condition)).toBe('앱에서 따로 묻지 않는 정보예요.');
    });

    it('질문이 있으면 입력 문구를 쓰고, 다른 결과의 배지는 그대로다', () => {
      expect(getConditionReason(withQuestion)).toBe('배우자 자동차를 입력하면 확인할 수 있어요.');
      expect(
        getConditionBadge({ ...condition, result: 'NOT_APPLICABLE' } as EligibilityCondition).label,
      ).toBe('해당 없음');
    });
  });

  it('순위 조건 이름은 순위를 앞에 붙이고, 순위가 없으면 조건 이름만 쓴다', () => {
    const residence = { itemCode: 'RESIDENCE', subjectLabel: '거주지', comparison: null };
    expect(getRankConditionName({ ...residence, scope: { kind: 'RANK', rank: 2 } })).toBe(
      '2순위 · 거주 지역',
    );
    expect(getRankConditionName({ ...residence, scope: { kind: 'RANK', rank: null } })).toBe(
      '거주 지역',
    );
  });

  describe('확인 필요 사유', () => {
    function createReviewCondition(
      reasonCode: string | null,
      checkGuide: EligibilityCondition['checkGuide'] = null,
    ): EligibilityCondition {
      return {
        result: 'NEEDS_REVIEW',
        reasonCode,
        checkGuide,
        linkAction: { type: 'VIEW_EVIDENCE', questionIds: [] },
      } as unknown as EligibilityCondition;
    }

    it.each([
      ['HISTORY_NOT_SET', '신청 이력이 있는지 알려 주세요'],
      ['USER_UNKNOWN', '확인 후 입력해 주세요'],
      ['CLAUSE_CONFLICT', '공고문에 서로 다른 기준이 있어요'],
      ['CLAUSE_UNCERTAIN', '공고문 해석이 확실하지 않아 원문 확인이 필요해요'],
      ['REF_UNRESOLVED', '공고문의 별표·Q&A를 직접 확인해 주세요'],
      ['NO_EVIDENCE', '공고문에서 이 기준을 찾지 못했어요'],
      ['BASE_DATE_UNKNOWN', '공고문에 기준일이 나와 있지 않아요'],
      ['SCHEMA_INVALID', '이 조건은 자동으로 확인하지 못했어요'],
      ['UNSUPPORTED', '이 조건은 자동으로 확인하지 못했어요'],
      ['EXTERNAL_DEPENDENCY', 'LH 심사 단계에서 확인되는 조건이에요'],
      ['MEMBER_UNLISTED', '판정에 들어가는 가족 중 앱에 정보가 없는 사람이 있어요'],
    ])('%s는 명세 표의 문구를 쓴다', (reasonCode, text) => {
      expect(getConditionReason(createReviewCondition(reasonCode))).toBe(text);
    });

    it('모르는 코드와 코드가 없는 줄은 기본 문구를 쓴다', () => {
      const fallback = '공고문 또는 기관 확인이 필요해요';
      expect(getConditionReason(createReviewCondition('NEW_CODE'))).toBe(fallback);
      expect(getConditionReason(createReviewCondition(null))).toBe(fallback);
    });

    it('질문 도움말이 있으면 사유 문구보다 먼저 쓴다', () => {
      const condition = createReviewCondition('UNSUPPORTED', { text: '도움말', url: null });
      expect(getConditionReason(condition)).toBe('도움말');
    });

    it('직접 확인 조건은 전용 안내를 쓴다', () => {
      const condition = createReviewCondition('DIRECT_CHECK');
      expect(isDirectCheckCondition(condition)).toBe(true);
      expect(getConditionReason(condition)).toBe(
        '해당하면 신청이 제한될 수 있어요. 앱에서는 판정하지 않으니 공고문에서 확인해 주세요.',
      );
    });

    it('모름으로 답한 줄은 직접 확인이 아니라 입력 줄로 남는다', () => {
      const condition = {
        ...createReviewCondition('USER_UNKNOWN'),
        linkAction: { type: 'INPUT', questionIds: ['Q22-7p'] },
      } as EligibilityCondition;
      expect(isDirectCheckCondition(condition)).toBe(false);
      expect(hasInputQuestions(condition.linkAction)).toBe(true);
    });

    it('직접 확인 조건과 비교 칸이 없는 줄은 비교값 대신 원문을 쓴다', () => {
      const comparison = createComparison();
      const directCheck = { ...createReviewCondition('DIRECT_CHECK'), comparison };
      const noField = {
        ...createReviewCondition('UNSUPPORTED'),
        comparison: { ...comparison, field: null },
      } as unknown as EligibilityCondition;
      const review = { ...createReviewCondition('CLAUSE_UNCERTAIN'), comparison };

      expect(getDisplayComparison(directCheck)).toBeNull();
      expect(getDisplayComparison(noField)).toBeNull();
      expect(getDisplayComparison(review)).toBe(comparison);
    });

    it('다른 사유의 확인 필요는 배지를 그대로 쓴다', () => {
      const condition = createReviewCondition('UNSUPPORTED');
      expect(isDirectCheckCondition(condition)).toBe(false);
      expect(getConditionBadge(condition).label).toBe('확인 필요');
    });

    describe('1단계 개수와 상태', () => {
      const directCheck = createReviewCondition('DIRECT_CHECK');
      const review = createReviewCondition('UNSUPPORTED');
      const met = { result: 'MET', reasonCode: null } as unknown as EligibilityCondition;

      it('직접 확인만 남은 지원 가능은 완료로 두고 모두 충족했다고 말하지 않는다', () => {
        expect(getEligibilityStepCopy('ELIGIBLE', [met, directCheck, directCheck])).toMatchObject({
          state: 'done',
          description: '자동으로 확인한 조건은 모두 충족했어요',
        });
      });

      it('다른 확인 필요가 섞이면 그 개수만 센다', () => {
        expect(getEligibilityStepCopy('ELIGIBLE', [directCheck, review, met])).toMatchObject({
          state: 'need',
          description: '확인할 조건이 1개 있어요',
        });
      });

      it('순위에서만 막혀도 직접 확인이 남으면 같은 문구를 쓴다', () => {
        expect(getEligibilityStepCopy('INELIGIBLE', [met, directCheck])).toMatchObject({
          state: 'done',
          result: '신청 자격은 충족해요',
          description: '자동으로 확인한 조건은 모두 충족했어요',
        });
      });

      it('직접 확인이 없으면 기존 문구를 쓴다', () => {
        expect(getEligibilityStepCopy('ELIGIBLE', [met]).description).toBe(
          '모든 조건을 충족했어요',
        );
        expect(getEligibilityStepCopy('INELIGIBLE', [met]).description).toBe(
          '모든 공통 조건을 충족했어요',
        );
      });
    });
  });

  it('상한을 넘으면 기준·내 정보·차이를 함께 보인다', () => {
    expect(getComparisonText(createComparison(), '월평균소득 100% 이하')).toEqual({
      noticeText: '월 348만 원 이하',
      userText: '월 468만 원',
      gapText: '기준보다 월 120만 원 많아요',
    });
  });

  it('비교 재료가 없으면 원문 조건을 그대로 쓴다', () => {
    expect(getComparisonText(null, '무주택세대구성원')).toEqual({
      noticeText: '무주택세대구성원',
      userText: null,
      gapText: null,
    });
  });

  it('기준표에서 금액을 못 찾으면 금액 없이 기준 이름을 쓴다(-822)', () => {
    const comparison = createComparison({
      threshold: {
        op: '<=',
        value: null,
        unit: null,
        ref: {
          lookupTableId: 'LT-1',
          axes: {},
          sourceLabel: '2025년 도시근로자 가구원수별 월평균 소득 (70%)',
        },
      },
      userValue: null,
    });

    expect(getComparisonText(comparison, '소득 및 자산보유 기준')).toEqual({
      noticeText: '2025년 도시근로자 가구원수별 월평균 소득 (70%) 이하',
      userText: null,
      gapText: null,
    });
  });

  it('금액도 기준 이름도 없으면 원문 조건을 쓴다(-822)', () => {
    const comparison = createComparison({
      threshold: { op: '<=', value: null, unit: null, ref: null },
      userValue: null,
    });

    expect(getComparisonText(comparison, '소득기준').noticeText).toBe('소득기준');
  });
});

describe('예·아니요 비교 문구', () => {
  function createBooleanComparison(
    field: string,
    userValue: boolean | null = true,
    op: Comparison['threshold']['op'] = '==',
    value = false,
  ): Comparison {
    return createComparison({
      field,
      threshold: { op, value, unit: null, ref: null },
      userValue,
    });
  }

  it('칸별 문구로 공고 기준과 내 답을 쓴다', () => {
    expect(getComparisonText(createBooleanComparison('owns_house'), '무주택')).toMatchObject({
      noticeText: '없어야 해요',
      userText: '있음',
    });
    expect(
      getComparisonText(createBooleanComparison('is_near_poor', false, '==', true), '차상위'),
    ).toMatchObject({ noticeText: '해당해야 해요', userText: '해당 아님' });
    expect(
      getComparisonText(createBooleanComparison('is_household_head', false, '==', true), '세대주'),
    ).toMatchObject({ noticeText: '세대주여야 해요', userText: '세대원' });
  });

  // 11/15 서버 규칙의 코드 값(-808). 화면에 영문 코드를 보이지 않는다
  it('코드 값은 그 칸의 프로필 선택지 이름으로 쓴다', () => {
    const school = createComparison({
      field: 'university_school_type',
      threshold: { op: 'in', value: ['UNIVERSITY', 'JUNIOR_COLLEGE'], unit: null, ref: null },
      userValue: 'POLYTECHNIC',
    });
    expect(getComparisonText(school, '대학 재학')).toMatchObject({
      noticeText: '대학(산업대학·교육대학·기술대학 포함) 또는 전문대학',
      userText: '기능대학',
    });
    const merit = createComparison({
      field: 'national_merit_category',
      threshold: { op: '==', value: 'MAY_18_MERIT', unit: null, ref: null },
      userValue: null,
    });
    expect(getComparisonText(merit, '보훈').noticeText).toBe('5·18민주유공자');
  });

  it('선택지가 없는 칸은 화면 표로, 표에도 없는 코드는 「기타」로 쓴다', () => {
    const nationality = createComparison({
      field: 'nationality_status',
      threshold: { op: '!=', value: 'FOREIGNER', unit: null, ref: null },
      userValue: 'OVERSEAS_KOREAN',
    });
    expect(getComparisonText(nationality, '국적')).toMatchObject({
      noticeText: '외국인 아님',
      userText: '재외국민',
    });
    const unknown = createComparison({
      field: 'some_new_field',
      threshold: { op: 'in', value: ['NEW_CODE', '경기도'], unit: null, ref: null },
      userValue: null,
    });
    expect(getComparisonText(unknown, '새 조건').noticeText).toBe('기타 또는 경기도');
  });

  it('!= 비교는 뒤집어서 쓴다', () => {
    expect(
      getComparisonText(createBooleanComparison('owns_house', false, '!=', true), '무주택'),
    ).toMatchObject({ noticeText: '없어야 해요', userText: '없음' });
    expect(
      getComparisonText(createBooleanComparison('new_flag', false, '!=', true), '원문'),
    ).toMatchObject({ noticeText: '아니요', userText: '아니요' });
  });

  it('문구표에 없는 칸은 예·아니요를 쓴다', () => {
    expect(getComparisonText(createBooleanComparison('new_flag'), '원문')).toMatchObject({
      noticeText: '아니요',
      userText: '예',
    });
  });
});

describe('묶은 규칙의 비교 줄', () => {
  function createPart(overrides: Partial<Comparison>): ComparisonPart {
    return { ...createComparison(overrides), result: 'MET' };
  }
  const booleanThreshold = { op: '==', value: false, unit: null, ref: null } as const;

  it('칸 이름과 칸별 문구를 쓴다', () => {
    const part = createPart({
      field: 'owns_house',
      threshold: booleanThreshold,
      userValue: true,
    });
    expect(getComparisonPartLine(part, '무주택')).toEqual({
      label: '주택 소유',
      value: '없어야 해요 · 내 답변 있음',
    });
  });

  it('내 값이 없으면 공고 기준만 쓴다', () => {
    const part = createPart({
      field: 'owns_house',
      threshold: booleanThreshold,
      userValue: null,
    });
    expect(getComparisonPartLine(part, '무주택').value).toBe('없어야 해요');
  });

  it('이름표가 없는 칸은 칸 키를 보이지 않는다', () => {
    const part = createPart({
      field: 'new_flag',
      threshold: booleanThreshold,
      userValue: true,
    });
    expect(getComparisonPartLine(part, '원문')).toEqual({
      label: '기타 기준',
      value: '공고 기준 아니요 · 내 답변 예',
    });
  });

  it('숫자 줄은 내 값을 내 정보로 쓴다', () => {
    const part = createPart({ field: 'applicant_monthly_income' });
    expect(getComparisonPartLine(part, '소득')).toEqual({
      label: '소득',
      value: '월 348만 원 이하 · 내 정보 월 468만 원',
    });
  });

  it('칸 이름을 더한 주택 칸을 빠진 정보 문장에 쓴다', () => {
    expect(getMissingFieldsPhrase([{ field: 'owns_house', relation: 'PARENT' }])).toBe(
      '부모 주택 소유를 입력하면',
    );
  });
});

describe('조사', () => {
  it('받침이 있으면 을, 없으면 를을 붙인다', () => {
    expect(getMissingFieldsPhrase([{ field: 'monthly_income', relation: 'PARENT' }])).toBe(
      '부모 소득을 입력하면',
    );
    expect(getMissingFieldsPhrase([{ field: 'age', relation: null }])).toBe('나이를 입력하면');
  });

  it.each([
    ['해당 지역 거주자', '해당 지역 거주자로 2순위예요.'],
    ['무주택세대구성원', '무주택세대구성원으로 2순위예요.'],
    ['서울', '서울로 2순위예요.'],
  ])('순위 근거 「%s」 뒤에 으로/로를 맞게 붙인다', (sourceLabel, expected) => {
    const rank: RankingResponse['rank'] = {
      state: 'RANKED',
      value: 2,
      basisConditions: [{ conditionId: 'C1', itemCode: 'RESIDENCE', sourceLabel }],
      pendingHigherRanks: [],
      evidenceCount: 0,
    };
    expect(getRankStepCopy(rank, []).description).toBe(expected);
  });
});

describe('순위 미정 안내', () => {
  const undeterminedRank: RankingResponse['rank'] = {
    state: 'UNDETERMINED',
    value: null,
    basisConditions: [],
    pendingHigherRanks: [],
    evidenceCount: 0,
  };

  function createOpenCondition(
    missingFields: MissingField[],
    overrides: Partial<EligibilityCondition> = {},
  ): EligibilityCondition {
    return {
      result: 'NEEDS_INPUT',
      reasonCode: null,
      missingFields,
      ...overrides,
    } as unknown as EligibilityCondition;
  }

  const rankCondition = createOpenCondition([{ field: 'residence_move_in_date', relation: null }]);
  const commonCondition = createOpenCondition([
    { field: 'household_total_assets', relation: null },
  ]);

  it('순위 조건을 모르면 그 칸을 알려 달라고 한다', () => {
    expect(getRankStepCopy(undeterminedRank, [rankCondition], [commonCondition])).toMatchObject({
      state: 'need',
      result: '순위를 아직 몰라요',
      description: '현재 거주지 전입일을 입력하면 순위를 알 수 있어요.',
    });
  });

  it('순위 조건이 다 정해졌으면 순위를 막는 공통 조건의 칸을 알려 달라고 한다', () => {
    expect(getRankStepCopy(undeterminedRank, [], [commonCondition]).description).toBe(
      '세대 자산을 입력하면 순위를 알 수 있어요.',
    );
  });

  it('공고문을 봐야 하는 공통 조건은 입력할 칸으로 세지 않는다', () => {
    const settled = createOpenCondition([{ field: 'household_total_assets', relation: null }], {
      result: 'MET',
    });
    const directCheck = createOpenCondition([{ field: 'household_total_assets', relation: null }], {
      result: 'NEEDS_REVIEW',
      reasonCode: 'DIRECT_CHECK',
    });
    expect(getRankStepCopy(undeterminedRank, [], [settled, directCheck]).description).toBe(
      '공고문에서 순위 조건을 확인해 주세요.',
    );
  });

  it('공통 조건을 넘기지 않아도 지금처럼 동작한다', () => {
    expect(getRankStepCopy(undeterminedRank, []).description).toBe(
      '공고문에서 순위 조건을 확인해 주세요.',
    );
  });
});

describe('일정 문구', () => {
  it('날짜가 확정이 아니면 원문을 쓰고, 원문이 없으면 기본 문구를 쓴다', () => {
    expect(getScheduleDateText(createEvent({ dateStatus: 'TBD', start: null }))).toBe('추후 공지');
    expect(
      getScheduleDateText(
        createEvent({
          dateStatus: 'INDIVIDUAL_NOTICE',
          start: null,
          sourceText: '당첨자에게 문자 안내',
        }),
      ),
    ).toBe('당첨자에게 문자 안내');
    expect(getScheduleDateText(createEvent({ start: null, end: null }))).toBe('날짜 미확인');
  });

  it('끝 날짜만 있으면 그날까지로 쓴다(-822)', () => {
    expect(
      getScheduleDateText(createEvent({ start: null, end: { date: '2027-02-24', time: null } })),
    ).toBe('2027.02.24까지');
  });

  it('확정 날짜는 기간과 원문 시각을 함께 보인다', () => {
    expect(getScheduleDateText(createEvent())).toBe('2026.11.03 10:00 ~ 2026.11.07 17:00');
    expect(
      getScheduleDateText(
        createEvent({
          start: { date: '2026-11-03', time: '16:00' },
          end: null,
          timeQualifier: 'AFTER',
        }),
      ),
    ).toBe('2026.11.03 16:00 이후');
  });
});

function createComparison(overrides: Partial<Comparison> = {}): Comparison {
  return {
    field: 'monthly_income',
    aggregate: null,
    threshold: { op: '<=', value: 3_480_000, unit: 'KRW/month', ref: null },
    userValue: 4_680_000,
    baseDate: null,
    ...overrides,
  };
}

function createEvent(overrides: Partial<ScheduleEvent> = {}): ScheduleEvent {
  return {
    event: 'APPLY',
    sourceLabel: null,
    trackId: null,
    recruitGroup: null,
    dateStatus: 'FIXED',
    start: { date: '2026-11-03', time: '10:00' },
    end: { date: '2026-11-07', time: '17:00' },
    timeQualifier: null,
    sourceText: null,
    condition: null,
    ...overrides,
  };
}

/** 첨부 한 줄(A10). 내려받기 양식을 기본으로 필요한 칸만 바꾼다. */
function createNoticeFile(overrides: Partial<NoticeFile> = {}): NoticeFile {
  return {
    fileId: 'DOC-test',
    kind: 'FORM',
    format: 'HWPX',
    categoryLabel: null,
    fileName: '청약신청서.hwpx',
    openAction: 'DOWNLOAD',
    sourceUrl: 'https://example.com/form',
    originalFile: null,
    ...overrides,
  };
}

/** 줄 문구에서 제목·설명만 꺼낸다. */
function pickRowCopy(rows: ReturnType<typeof getNoticeFileSections>['documents']) {
  return rows.map(({ title, description }) => ({ title, description }));
}

describe('공고 정보 첨부 줄 문구', () => {
  test('하나뿐인 종류는 종류 이름을 쓰고 설명은 받을 형식이다. 양식은 묶음으로 뺀다', () => {
    const notice = createNoticeFile({
      fileId: 'n',
      kind: 'NOTICE',
      format: 'PDF',
      fileName: '공고문.pdf',
      openAction: 'PDF_VIEWER',
    });
    const form = createNoticeFile({ fileId: 'f' });
    const sections = getNoticeFileSections([form, notice]);
    expect(pickRowCopy(sections.documents)).toEqual([{ title: '공고문', description: 'PDF' }]);
    expect(pickRowCopy(sections.forms)).toEqual([{ title: '1. 청약신청서', description: 'HWPX' }]);
  });

  test('원본도 받을 수 있는 PDF는 두 형식을 잇는다', () => {
    const notice = createNoticeFile({
      kind: 'NOTICE',
      format: 'PDF',
      openAction: 'PDF_VIEWER',
      originalFile: {
        fileId: 'n-original',
        format: 'HWPX',
        openAction: 'DOWNLOAD',
        sourceUrl: 'https://example.com/n',
      },
    });
    expect(getNoticeFileSections([notice]).documents[0].description).toBe('PDF · HWPX');
  });

  test('공고문을 다른 첨부보다 앞에 둔다', () => {
    const houseList = createNoticeFile({ fileId: 'h', kind: 'HOUSE_LIST', format: 'XLSX' });
    const notice = createNoticeFile({ fileId: 'n', kind: 'NOTICE', format: 'PDF' });
    const { documents } = getNoticeFileSections([houseList, notice]);
    expect(documents.map((row) => row.file.fileId)).toEqual(['n', 'h']);
  });

  test('따로 온 같은 이름의 공고문 PDF·HWPX는 한 줄로 합친다(-768, 실서버 LH 모양)', () => {
    const pdf = createNoticeFile({
      fileId: 'DOC-e45ec6cb0e0cfe9d',
      kind: 'NOTICE',
      format: 'PDF',
      categoryLabel: '공고문(PDF)',
      fileName: '26.10.27영구임대예비입주자표준모집공고문(그린리모델링A형-광주하남1).pdf',
      openAction: 'PDF_VIEWER',
    });
    const hwpx = createNoticeFile({
      fileId: 'DOC-URL-c7d094211281',
      kind: 'NOTICE',
      format: 'HWPX',
      categoryLabel: '공고문(hwp)',
      fileName: '26.10.27영구임대예비입주자표준모집공고문(그린리모델링A형-광주하남1).hwpx',
      openAction: 'EXTERNAL_LINK',
      sourceUrl: 'https://apply.lh.or.kr/lhapply/lhFile.do?fileid=69173001',
    });
    const { documents } = getNoticeFileSections([pdf, hwpx]);
    expect(pickRowCopy(documents)).toEqual([{ title: '공고문', description: 'PDF · HWPX' }]);
    expect(documents[0].file.originalFile).toEqual({
      fileId: 'DOC-URL-c7d094211281',
      format: 'HWPX',
      openAction: 'EXTERNAL_LINK',
      sourceUrl: 'https://apply.lh.or.kr/lhapply/lhFile.do?fileid=69173001',
    });
  });

  test('이름이 다르거나 PDF에 이미 원본이 있으면 합치지 않는다', () => {
    const pdf = createNoticeFile({
      fileId: 'a',
      kind: 'NOTICE',
      format: 'PDF',
      fileName: '정정공고문.pdf',
      openAction: 'PDF_VIEWER',
    });
    const other = createNoticeFile({ fileId: 'b', kind: 'NOTICE', fileName: '최초공고문.hwpx' });
    expect(getNoticeFileSections([pdf, other]).documents).toHaveLength(2);

    const withOriginal = {
      ...pdf,
      fileName: '공고문.pdf',
      originalFile: {
        fileId: 'a-original',
        format: 'HWP' as const,
        openAction: 'DOWNLOAD' as const,
        sourceUrl: 'https://example.com/a',
      },
    };
    const sameName = createNoticeFile({ fileId: 'c', kind: 'NOTICE', fileName: '공고문.hwpx' });
    expect(getNoticeFileSections([withOriginal, sameName]).documents).toHaveLength(2);
  });

  test('같은 종류가 여럿이고 형식이 다르면 종류와 형식으로 구분하고, 받는 줄 설명은 겹쳐 뺀다', () => {
    const pdf = createNoticeFile({
      fileId: 'a',
      kind: 'NOTICE',
      format: 'PDF',
      fileName: '입주자모집공고문.pdf',
      openAction: 'PDF_VIEWER',
    });
    const hwpx = createNoticeFile({
      fileId: 'b',
      kind: 'NOTICE',
      fileName: '입주자모집공고문(별첨).hwpx',
    });
    const { documents } = getNoticeFileSections([pdf, hwpx]);
    expect(pickRowCopy(documents)).toEqual([
      { title: '공고문 PDF', description: null },
      { title: '공고문 HWPX', description: null },
    ]);
  });

  test('같은 종류의 형식이 겹치면 정리한 파일명을 쓰고 설명 앞에 종류를 붙인다', () => {
    const first = createNoticeFile({ fileId: 'a', kind: 'QNA', fileName: '[참고]Q&A 1차.hwpx' });
    const second = createNoticeFile({ fileId: 'b', kind: 'QNA', fileName: 'Q&A 2차.hwpx' });
    const { documents } = getNoticeFileSections([first, second]);
    expect(documents.map((row) => row.title)).toEqual(['Q&A 1차', 'Q&A 2차']);
    expect(documents[1].description).toBe('Q&A · HWPX');
  });

  test('양식은 머리말을 떼고 그 번호를 쓰며 「필수」는 쓰지 않는다', () => {
    const forms = [
      createNoticeFile({
        fileId: 'a',
        fileName: '[양식1-필수]개인정보수집이용및제3자제공동의서(개정).hwpx',
      }),
      createNoticeFile({ fileId: 'b', fileName: '[양식3-필수]자산보유사실확인서.hwpx' }),
      createNoticeFile({ fileId: 'c', fileName: '[양식4-선택]확인서.hwpx' }),
    ];
    const rows = getNoticeFileSections(forms).forms;
    expect(pickRowCopy(rows)).toEqual([
      { title: '1. 개인정보수집이용및제3자제공동의서(개정)', description: 'HWPX' },
      { title: '3. 자산보유사실확인서', description: 'HWPX' },
      { title: '4. 확인서', description: 'HWPX' },
    ]);
    expect(rows[0]).not.toHaveProperty('isRequired');
  });

  test('보기용 PDF로 바뀐 양식은 원본을 받고, 원본이 없는 PDF 양식은 그 파일을 받는다', () => {
    const converted = createNoticeFile({
      fileId: 'a',
      format: 'PDF',
      openAction: 'PDF_VIEWER',
      originalFile: {
        fileId: 'a-original',
        format: 'HWPX',
        openAction: 'DOWNLOAD',
        sourceUrl: 'https://example.com/a',
      },
    });
    const pdfOnly = createNoticeFile({ fileId: 'b', format: 'PDF', openAction: 'PDF_VIEWER' });
    const external = createNoticeFile({ fileId: 'c', openAction: 'EXTERNAL_LINK' });
    const rows = getNoticeFileSections([converted, pdfOnly, external]).forms;
    expect(rows.map((row) => [row.target.fileId, row.target.openAction, row.description])).toEqual([
      ['a-original', 'DOWNLOAD', 'HWPX'],
      ['b', 'DOWNLOAD', 'PDF'],
      ['c', 'EXTERNAL_LINK', 'HWPX'],
    ]);
  });

  test('번호가 없는 양식이 하나라도 있으면 받은 순서로 번호를 매긴다', () => {
    const forms = [
      createNoticeFile({ fileId: 'a', fileName: '[양식2]금융정보제공동의서.hwpx' }),
      createNoticeFile({ fileId: 'b', fileName: '청약신청서.hwpx' }),
    ];
    expect(getNoticeFileSections(forms).forms.map((row) => row.title)).toEqual([
      '1. 금융정보제공동의서',
      '2. 청약신청서',
    ]);
  });

  test('기관이 「기타」로 붙인 첨부(단지 그림·카탈로그 등)는 보이지 않는다', () => {
    const notice = createNoticeFile({ fileId: 'n', kind: 'NOTICE', format: 'PDF' });
    const image = createNoticeFile({
      fileId: 'i',
      kind: 'OTHER',
      format: 'OTHER',
      categoryLabel: '단지조감도',
      fileName: '완주삼례_단지조감도.JPG',
    });
    const catalog = createNoticeFile({
      fileId: 'c',
      kind: 'OTHER',
      format: 'PDF',
      categoryLabel: '카탈로그',
      fileName: '팸플릿.pdf',
      openAction: 'EXTERNAL_LINK',
    });
    const { documents } = getNoticeFileSections([image, notice, catalog]);
    expect(documents.map((row) => row.file.fileId)).toEqual(['n']);
  });

  test('앱이 받아 두지 못한 기관 원문 줄도 설명은 형식 이름이다(-768)', () => {
    const houseList = createNoticeFile({
      kind: 'HOUSE_LIST',
      format: 'PDF',
      fileName: '공급대상주택.pdf',
      openAction: 'EXTERNAL_LINK',
    });
    expect(pickRowCopy(getNoticeFileSections([houseList]).documents)).toEqual([
      { title: '주택목록', description: 'PDF' },
    ]);
  });

  test('형식이 OTHER면 코드 대신 파일명 확장자를 쓰고, 확장자도 없으면 설명이 없다', () => {
    const image = createNoticeFile({
      fileId: 'a',
      kind: 'APPENDIX',
      format: 'OTHER',
      fileName: '별표1_소득기준.jpg',
    });
    const noExtension = createNoticeFile({
      fileId: 'b',
      kind: 'QNA',
      format: 'OTHER',
      fileName: 'Q&A',
    });
    expect(pickRowCopy(getNoticeFileSections([image, noExtension]).documents)).toEqual([
      { title: '별표', description: 'JPG' },
      { title: 'Q&A', description: null },
    ]);
  });

  test('양식 파일명이 비었으면 기관 라벨 → 「양식」으로 돌아간다', () => {
    const empty = createNoticeFile({ fileId: 'a', fileName: '' });
    const labeled = createNoticeFile({ fileId: 'b', fileName: '', categoryLabel: '제출서류' });
    expect(getNoticeFileSections([empty, labeled]).forms.map((row) => row.title)).toEqual([
      '1. 양식',
      '2. 제출서류',
    ]);
  });
});

describe('추첨 단계 문구(-485)', () => {
  it.each([[['RANK', 'POINTS', 'LOTTERY']], [['RANK', 'LOTTERY']], [['LOTTERY']]])(
    '선정 단계 %j와 상관없이 같은 문구다',
    (stepCodes) => {
      const method = {
        stepCodes,
        waitlistValidity: { value: 6, unit: 'MONTHS' },
      } as unknown as SelectionMethodTrack;

      expect(getPlainStepCopy('LOTTERY', method)).toEqual({
        result: '자격을 갖춘 신청자 중에서 추첨해요',
        description: '예비 순번을 받을 수 있어요',
      });
    },
  );
});

describe('유형 한 줄 요약', () => {
  test('신청 가능인데 순위 요약이 null이면 순위 없이 신청 가능만 보인다', () => {
    const track = { result: 'ELIGIBLE', rank: null } as AssessmentTrack;
    expect(getTrackSummary(track)).toBe('신청 가능');
  });

  test('예상 순위가 있으면 순위를 붙인다', () => {
    const track = { result: 'ELIGIBLE', rank: { state: 'RANKED', value: 2 } } as AssessmentTrack;
    expect(getTrackSummary(track)).toBe('신청 가능 · 예상 2순위');
  });
});

describe('신청 방법·순위별 일정(-617)', () => {
  const online1 = createEvent({
    appliesIf: [
      { key: 'CHANNEL', values: ['ONLINE'] },
      { key: 'RANK', values: ['1'] },
    ],
  });
  const onsite1 = createEvent({
    appliesIf: [
      { key: 'CHANNEL', values: ['ONSITE'] },
      { key: 'RANK', values: ['1'] },
    ],
  });
  const common = createEvent({ event: 'NOTICE', appliesIf: [] });
  const onlineOnly = createEvent({
    event: 'DOC_TARGET_ANNOUNCE',
    appliesIf: [{ key: 'CHANNEL', values: ['ONLINE'] }],
  });

  test('신청 방법 무리가 둘 이상이면 인터넷·현장 탭을 둔다', () => {
    expect(listScheduleChannelTabs([common, online1, onsite1, onlineOnly])).toEqual([
      'ONLINE',
      'OFFLINE',
    ]);
  });

  test('무리가 하나 이하이거나 구분이 없으면 탭이 없다', () => {
    expect(listScheduleChannelTabs([common, onlineOnly])).toEqual([]);
    expect(listScheduleChannelTabs([createEvent()])).toEqual([]);
    // 인터넷 PC·모바일은 같은 무리다(LH 995)
    const pc = createEvent({ appliesIf: [{ key: 'CHANNEL', values: ['ONLINE_PC'] }] });
    const mobile = createEvent({ appliesIf: [{ key: 'CHANNEL', values: ['ONLINE_MOBILE'] }] });
    expect(listScheduleChannelTabs([pc, mobile])).toEqual([]);
  });

  test('탭에는 그 무리 일정과 공통 일정을 원래 순서로 보인다', () => {
    const events = [common, online1, onsite1, onlineOnly];
    expect(filterScheduleEventsByChannel(events, 'OFFLINE')).toEqual([common, onsite1]);
    expect(filterScheduleEventsByChannel(events, 'ONLINE')).toEqual([common, online1, onlineOnly]);
    expect(filterScheduleEventsByChannel(events, null)).toEqual(events);
  });

  test('신청 방법 구분이 빠진 일정은 이름으로 탭을 나눈다(-836, LH 동탄·화성 계약)', () => {
    const eContract = createEvent({ event: 'CONTRACT', sourceLabel: '계약체결 전자계약' });
    const onsiteContract = createEvent({ event: 'CONTRACT', sourceLabel: '계약체결 현장계약' });
    const both = createEvent({ event: 'CONTRACT', sourceLabel: '인터넷·현장 계약' });
    const events = [common, online1, onsite1, eContract, onsiteContract, both];
    expect(filterScheduleEventsByChannel(events, 'ONLINE')).toEqual([
      common,
      online1,
      eContract,
      both,
    ]);
    expect(filterScheduleEventsByChannel(events, 'OFFLINE')).toEqual([
      common,
      onsite1,
      onsiteContract,
      both,
    ]);
    expect(listScheduleChannelTabs([common, eContract, onsiteContract])).toEqual([]);
  });

  test('순위·소득 구간 배지를 붙이고, 탭이 없으면 신청 방법 이름도 붙인다', () => {
    expect(listScheduleConditionLabels(online1, true)).toEqual(['1순위']);
    expect(listScheduleConditionLabels(online1, false)).toEqual(['인터넷', '1순위']);
    expect(
      listScheduleConditionLabels(
        createEvent({
          appliesIf: [
            { key: 'INCOME', values: ['50TO70'] },
            { key: 'RANK', values: ['1', '2', '3'] },
          ],
        }),
        false,
      ),
    ).toEqual(['1·2·3순위', '소득 50~70%']);
    expect(
      listScheduleConditionLabels(
        createEvent({ appliesIf: [{ key: 'RANK', values: ['1_GENERAL', '2'] }] }),
        false,
      ),
    ).toEqual(['1순위 일반·2순위']);
    expect(
      listScheduleConditionLabels(
        createEvent({ appliesIf: [{ key: 'CHANNEL', values: ['ONLINE_PC'] }] }),
        true,
      ),
    ).toEqual(['PC']);
  });

  test('모르는 키·값이나 구분 없는 일정은 배지가 없다', () => {
    expect(listScheduleConditionLabels(createEvent(), false)).toEqual([]);
    expect(
      listScheduleConditionLabels(
        createEvent({
          appliesIf: [
            { key: 'INCOME', values: ['PRESENT'] },
            { key: 'GROUP', values: ['A'] },
          ],
        }),
        false,
      ),
    ).toEqual([]);
  });
});

describe('일정 단계 이름(-617)', () => {
  test('공고 원문 표기를 쓰고, 원문이 없을 때만 코드 이름을 쓴다', () => {
    expect(getScheduleEventName(createEvent({ sourceLabel: '신청접수' }))).toBe('신청접수');
    expect(getScheduleEventName(createEvent({ sourceLabel: null }))).toBe('접수');
    expect(getScheduleEventName(createEvent({ sourceLabel: '  ' }))).toBe('접수');
    expect(getScheduleEventName(createEvent({ event: 'OTHER', sourceLabel: null }))).toBe(
      '기타 일정',
    );
  });

  test('모집 구분이 있으면 앞에 붙인다', () => {
    expect(
      getScheduleEventName(
        createEvent({ sourceLabel: '신청접수', recruitGroup: { id: 'RG-2', name: '재공급' } }),
      ),
    ).toBe('재공급 · 신청접수');
  });

  test('날짜 줄과 겹치는 끝 괄호는 뗀다(-764)', () => {
    expect(
      getScheduleEventName(
        createEvent({
          sourceLabel: '서류제출 대상자 발표(17:00 이후)',
          dateStatus: 'FIXED',
          start: { date: '2026-11-13', time: '17:00' },
          end: null,
        }),
      ),
    ).toBe('서류제출 대상자 발표');
    expect(
      getScheduleEventName(
        createEvent({
          sourceLabel: '계약 체결(당첨자 개별 통보)',
          dateStatus: 'INDIVIDUAL_NOTICE',
          start: null,
          end: null,
        }),
      ),
    ).toBe('계약 체결');
  });

  test('날짜 줄에 없는 내용의 괄호는 그대로 둔다', () => {
    expect(
      getScheduleEventName(
        createEvent({
          sourceLabel: '서류제출 대상자 발표(17:00 이후)',
          dateStatus: 'FIXED',
          start: { date: '2026-11-13' },
          end: null,
        }),
      ),
    ).toBe('서류제출 대상자 발표(17:00 이후)');
    expect(
      getScheduleEventName(
        createEvent({
          sourceLabel: '서류 제출(방문)',
          dateStatus: 'FIXED',
          start: { date: '2026-11-16', time: '10:00' },
          end: null,
        }),
      ),
    ).toBe('서류 제출(방문)');
  });
});

describe('주변 시설 수 문장(-746)', () => {
  test('있으면 종류·곳 수를 굵게 쓸 부분으로 나눈다', () => {
    expect(getNearbyCountText('지하철역', 1, 1000)).toEqual({
      lead: '1km 안에',
      strong: '지하철역 1곳',
    });
    expect(getNearbyCountText('버스 정류장', 3, 500)).toEqual({
      lead: '500m 안에',
      strong: '버스 정류장 3곳',
    });
  });

  test('없으면 받침에 맞춰 이·가를 붙인 한 문장이다', () => {
    expect(getNearbyCountText('지하철역', 0, 1000)).toEqual({
      lead: '1km 안에 지하철역이 없어요',
      strong: null,
    });
    expect(getNearbyCountText('카페', 0, 1000)).toEqual({
      lead: '1km 안에 카페가 없어요',
      strong: null,
    });
  });
});

describe('getNoticeApplyButtonLabel', () => {
  it('접수 중에만 신청으로 보낸다', () => {
    expect(getNoticeApplyButtonLabel('OPEN', 'LH')).toBe('신청하러 가기 ↗');
  });

  it('접수 전·마감에는 기관 웹페이지를 연다고 말한다', () => {
    expect(getNoticeApplyButtonLabel('UPCOMING', 'LH')).toBe('LH에서 보기 ↗');
    expect(getNoticeApplyButtonLabel('CLOSED', 'SH')).toBe('SH에서 보기 ↗');
  });

  it('모르는 기관 코드는 「공급기관」으로 말한다', () => {
    expect(getNoticeApplyButtonLabel('CLOSED', 'XX' as 'LH')).toBe('공급기관에서 보기 ↗');
  });
});
describe('순위·소득별 접수일 묶기(-836)', () => {
  /** GH (의정부)탑석센트럴자이 장기전세(N-GH-845) 꼴: 소득 50% 이하 1·2·3순위 하루씩, 50~70%는 1~3순위 하루 */
  function createSplitApply(
    date: string,
    rank: string[],
    income: string | null,
    sourceLabel = '신청접수',
  ): ScheduleEvent {
    return createEvent({
      sourceLabel,
      start: { date, time: '10:00' },
      end: { date, time: '16:00' },
      appliesIf: [
        ...(rank.length > 0 ? [{ key: 'RANK', values: rank }] : []),
        ...(income ? [{ key: 'INCOME', values: [income] }] : []),
      ],
    });
  }
  const notice = createEvent({
    event: 'NOTICE',
    sourceLabel: '입주자 모집공고일',
    start: { date: '2026-11-06' },
    end: null,
  });
  const apply1 = createSplitApply('2026-11-16', ['1'], 'LE50');
  const apply2 = createSplitApply('2026-11-17', ['2'], 'LE50');
  const apply3 = createSplitApply('2026-11-18', ['3'], 'LE50');
  const apply4 = createSplitApply('2026-11-19', ['1', '2', '3'], '50TO70');
  const docTarget = createEvent({
    event: 'DOC_TARGET_ANNOUNCE',
    sourceLabel: '서류제출 대상자 발표',
    start: { date: '2026-11-20', time: '17:00' },
    end: null,
  });
  const period = createEvent({
    sourceLabel: '인터넷 청약접수',
    start: { date: '2026-11-16', time: '10:00' },
    end: { date: '2026-11-19', time: '16:00' },
  });

  function getGroup(steps: ReturnType<typeof listScheduleSteps>, index = 0) {
    const group = steps[index];
    if (group.kind !== 'applyGroup') {
      throw new Error('묶은 단계가 아니다');
    }
    return group;
  }

  test('모집공고일은 빼고, 한 단계로 묶어 전체 기간 일정 이름을 제목으로 쓰며 따로 그리지 않는다', () => {
    const steps = listScheduleSteps(
      [notice, apply1, apply2, apply3, apply4, docTarget, period],
      '2026-11-16',
    );
    expect(steps.map((step) => step.kind)).toEqual(['applyGroup', 'event']);
    const group = getGroup(steps);
    expect(group.name).toBe('인터넷 청약접수');
    expect(group.state).toBe('current');
    expect(group.sections).toEqual([
      {
        incomeLabel: '소득 50% 이하',
        rows: [
          {
            key: 'APPLY-0',
            rankLabel: '1순위',
            dateText: '11.16(월) 10:00 ~ 16:00',
            isToday: true,
          },
          {
            key: 'APPLY-1',
            rankLabel: '2순위',
            dateText: '11.17(화) 10:00 ~ 16:00',
            isToday: false,
          },
          {
            key: 'APPLY-2',
            rankLabel: '3순위',
            dateText: '11.18(수) 10:00 ~ 16:00',
            isToday: false,
          },
        ],
      },
      {
        incomeLabel: '소득 50~70%',
        rows: [
          {
            key: 'APPLY-3',
            rankLabel: '1·2·3순위',
            dateText: '11.19(목) 10:00 ~ 16:00',
            isToday: false,
          },
        ],
      },
    ]);
  });

  test('전체 기간 일정이 없으면 「신청접수」를 제목으로 쓰고, 순위가 없는 줄은 배지 없이 둔다', () => {
    const steps = listScheduleSteps(
      [
        createSplitApply('2026-11-23', ['1'], null, '신청접수 인터넷 청약 1순위'),
        createSplitApply('2026-11-24', ['2'], null, '신청접수 인터넷 청약 2순위'),
        createSplitApply('2026-11-25', [], '50TO70'),
      ],
      '2026-11-10',
    );
    expect(steps).toHaveLength(1);
    const group = getGroup(steps);
    expect(group.name).toBe('신청접수');
    expect(group.state).toBe('upcoming');
    expect(group.sections.map((section) => section.incomeLabel)).toEqual([null, '소득 50~70%']);
    expect(group.sections[1].rows[0].rankLabel).toBeNull();
  });

  test('원문이 순위별 접수를 뒤에 적어도 날짜순으로 놓고, 날짜 없는 단계는 앞 단계 뒤에 붙어 다닌다(GH 다산메트로)', () => {
    const winner = createEvent({
      event: 'WINNER_ANNOUNCE',
      sourceLabel: '당첨자 발표',
      start: { date: '2027-04-30', time: '17:00' },
      end: null,
    });
    const docSubmit = createEvent({
      event: 'DOC_SUBMIT',
      sourceLabel: '서류제출 기간',
      dateStatus: 'TBD',
      start: null,
      end: null,
    });
    const steps = listScheduleSteps(
      [notice, docTarget, docSubmit, winner, apply1, apply2, apply3],
      '2026-11-10',
    );
    expect(
      steps.map((step) => (step.kind === 'applyGroup' ? step.name : step.event.sourceLabel)),
    ).toEqual(['신청접수', '서류제출 대상자 발표', '서류제출 기간', '당첨자 발표']);
  });

  test('줄이 모두 지나면 지남, 사이 빈 날이라도 전체 기간 안이면 진행 중', () => {
    const gapApply = createSplitApply('2026-11-19', ['2'], 'LE50');
    const wide = createEvent({
      sourceLabel: '인터넷 청약접수',
      start: { date: '2026-11-16' },
      end: { date: '2026-11-19' },
    });
    const groupState = (today: string) =>
      getGroup(listScheduleSteps([apply1, gapApply, wide], today)).state;
    expect(groupState('2026-11-17')).toBe('current');
    expect(groupState('2026-11-20')).toBe('done');
  });

  test('순위·소득으로 나뉜 접수 일정이 하나뿐이거나 없으면 지금처럼 일정마다 한 단계다', () => {
    expect(
      listScheduleSteps([notice, apply1, docTarget], '2026-11-16').map((step) => step.kind),
    ).toEqual(['event', 'event']);
    expect(listScheduleSteps([period, docTarget], '2026-11-16')).toEqual([
      { kind: 'event', key: 'APPLY-0', event: period, state: 'current' },
      { kind: 'event', key: 'DOC_TARGET_ANNOUNCE-1', event: docTarget, state: 'upcoming' },
    ]);
  });

  test('기간이 묶인 줄을 다 덮지 못하는 조건 없는 접수 일정은 따로 남긴다', () => {
    const short = createEvent({
      sourceLabel: '현장접수',
      start: { date: '2026-11-16' },
      end: { date: '2026-11-17' },
    });
    expect(
      listScheduleSteps([apply1, apply2, apply3, short], '2026-11-16').map((step) => step.kind),
    ).toEqual(['applyGroup', 'event']);
  });

  test('날짜가 다른 날 끝나면 끝날도 적고, 시각이 없으면 날짜만 적는다', () => {
    const multiDay = createEvent({
      start: { date: '2026-11-16', time: '10:00' },
      end: { date: '2026-11-17', time: '16:00' },
      appliesIf: [{ key: 'RANK', values: ['1'] }],
    });
    const dateOnly = createEvent({
      start: { date: '2026-11-18' },
      end: null,
      appliesIf: [{ key: 'RANK', values: ['2'] }],
    });
    const group = getGroup(listScheduleSteps([multiDay, dateOnly], '2026-11-01'));
    expect(group.sections[0].rows.map((row) => row.dateText)).toEqual([
      '11.16(월) 10:00 ~ 11.17(화) 16:00',
      '11.18(수)',
    ]);
  });

  test('순위·날짜가 똑같은 줄은 한 번만 둔다(GH 안성 현장·방문 탭)', () => {
    const onsite = (rank: string, date: string, channel: string) =>
      createEvent({
        sourceLabel: '신청접수',
        start: { date, time: '10:00' },
        end: { date, time: '16:00' },
        appliesIf: [
          { key: 'CHANNEL', values: [channel] },
          { key: 'RANK', values: [rank] },
        ],
      });
    const group = getGroup(
      listScheduleSteps(
        [
          onsite('1', '2026-11-24', 'ONSITE'),
          onsite('2', '2026-11-25', 'ONSITE'),
          onsite('1', '2026-11-24', 'VISIT'),
          onsite('2', '2026-11-25', 'VISIT'),
        ],
        '2026-11-10',
      ),
    );
    expect(group.sections[0].rows.map((row) => row.rankLabel)).toEqual(['1순위', '2순위']);
  });

  test('날짜 없는 단계는 일정 종류 순서로 자리를 찾는다(계약은 당첨자 발표 뒤)', () => {
    const contract = createEvent({
      event: 'CONTRACT',
      sourceLabel: '계약체결',
      dateStatus: 'INDIVIDUAL_NOTICE',
      start: null,
      end: null,
    });
    const winner = createEvent({
      event: 'WINNER_ANNOUNCE',
      sourceLabel: '당첨자 발표',
      start: { date: '2027-04-16', time: '17:00' },
      end: null,
    });
    const docSubmit = createEvent({
      event: 'DOC_SUBMIT',
      sourceLabel: '서류제출 기간',
      dateStatus: 'TBD',
      start: null,
      end: null,
    });
    const steps = listScheduleSteps(
      [apply1, apply2, contract, docTarget, docSubmit, winner],
      '2026-11-10',
    );
    expect(
      steps.map((step) => (step.kind === 'applyGroup' ? step.name : step.event.sourceLabel)),
    ).toEqual(['신청접수', '서류제출 대상자 발표', '서류제출 기간', '당첨자 발표', '계약체결']);
  });
});

describe('원문 한 줄이 코드 둘로 온 일정(-822)', () => {
  const apply = createEvent({
    event: 'APPLY',
    sourceLabel: '신청접수 및 서류제출',
    start: { date: '2026-10-27', time: '10:00' },
    end: { date: '2026-10-29', time: '15:00' },
    appliesIf: [{ key: 'CHANNEL', values: ['VISIT'] }],
  });
  const docSubmit = { ...apply, event: 'DOC_SUBMIT' };

  test('원문 이름·날짜·대상이 같으면 한 단계만 남긴다', () => {
    const steps = listScheduleSteps([apply, docSubmit], '2026-11-19');
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ kind: 'event', event: apply });
  });

  test('날짜나 대상이 다르면 둘 다 남긴다', () => {
    const otherDate = { ...docSubmit, end: { date: '2026-10-30', time: '15:00' } };
    const otherChannel = { ...docSubmit, appliesIf: [{ key: 'CHANNEL', values: ['ONLINE'] }] };
    expect(listScheduleSteps([apply, otherDate], '2026-11-19')).toHaveLength(2);
    expect(listScheduleSteps([apply, otherChannel], '2026-11-19')).toHaveLength(2);
  });

  test('원문 이름이 없으면 합치지 않는다', () => {
    const noLabel = { ...apply, sourceLabel: null };
    expect(
      listScheduleSteps([noLabel, { ...noLabel, event: 'DOC_SUBMIT' }], '2026-11-19'),
    ).toHaveLength(2);
  });
});
