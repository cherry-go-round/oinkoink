// 내 정보의 추가 질문 칸. backend/src/main/resources/catalog/column-catalog.json의 질문을 옮긴 표다(scratchpad 생성 스크립트).
// 프로필에 저장해 다른 공고에서 다시 쓰는 질문만 담는다. 「이 공고만」 질문, 공고가 있어야 뜻이 정해지는 질문,
// 세대원·자녀 행에 저장하는 값(U3에 없음), 질문이 없는 검토 후보 칼럼은 넣지 않았다.
// id는 칼럼 키다. 칼럼 없이 뒤 질문만 여는 앞 질문은 `gate:질문 코드`이고, 답은 뒤 칸의 상태로 정해진다.

export type AdditionalFieldType =
  'DATE' | 'AMOUNT' | 'NUMBER' | 'YES_NO' | 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'REGION';

/** 칸을 보일 조건. 칼럼은 온보딩·추가 질문 칼럼 키다. */
export type FieldCondition =
  | { all: FieldCondition[] }
  | { any: FieldCondition[] }
  | { column: string; op: string; value: unknown };

export interface AdditionalField {
  group: string;
  /** 카탈로그 질문 코드. 질문 없이 받는 합계 칼럼은 없다 */
  questionCode?: string;
  label: string;
  type: AdditionalFieldType;
  /** NUMBER의 단위 */
  unit?: string;
  options?: { code: string; label: string }[];
  /** REGION은 시·군·구 칸 하나로 보이고, 저장할 때 시·도 칸을 함께 보낸다 */
  sidoKey?: string;
  allowUnknown: boolean;
  shownWhen?: FieldCondition;
  /** 앞 질문. 앞 질문 답이 opensOn에 있을 때만 보인다 */
  gate?: { id: string; opensOn: (boolean | string)[] };
  /** 칼럼 없는 앞 질문(`gate:`)이 여는 칸 */
  dependentKeys?: string[];
  /** 검색에 쓰는 다른 이름(칼럼 이름·질문 문장) */
  aliases?: string[];
}

/** 화면 순서. step은 이 묶음을 붙일 온보딩 단계다. */
export const ADDITIONAL_GROUPS: { code: string; title: string; step: number }[] = [
  { code: 'Q07', title: '직계존속 부양', step: 1 },
  { code: 'Q02', title: '근무지', step: 2 },
  { code: 'Q03', title: '재학 학교', step: 2 },
  { code: 'Q04', title: '졸업·중퇴', step: 2 },
  { code: 'Q16', title: '직업 대상', step: 2 },
  { code: 'Q17', title: '구직·퇴직', step: 2 },
  { code: 'Q09', title: '배우자 정보', step: 3 },
  { code: 'Q06', title: '주택 처분 이력', step: 5 },
  { code: 'Q11', title: '공공임대 이력', step: 5 },
  { code: 'Q22', title: '사람별 소득·자산·주택', step: 6 },
  { code: 'Q08', title: '장애 상세', step: 7 },
  { code: 'Q10', title: '부모 정보', step: 7 },
  { code: 'Q12', title: '보훈 대상', step: 7 },
  { code: 'Q13', title: '피해자 지원 대상', step: 7 },
  { code: 'Q14', title: '시설 퇴소·아동 보호', step: 7 },
  { code: 'Q15', title: '주거취약·이주', step: 7 },
  { code: 'Q18', title: '기타 대상', step: 7 },
  { code: 'Q23', title: '청약통장', step: 8 },
];

/** 예/아니오 항목을 체크 목록 + 「해당 없음」으로 받는 대상 묶음 */
export const CHECKLIST_GROUP_CODES: string[] = ['Q12', 'Q13', 'Q14', 'Q15', 'Q16', 'Q18'];

/** 질문 순서대로 둔다. */
export const ADDITIONAL_FIELDS: Record<string, AdditionalField> = {
  workplace_sigungu: {
    group: 'Q02',
    questionCode: 'Q02-1',
    label: '본인 근무지',
    type: 'REGION',
    sidoKey: 'workplace_sido',
    allowUnknown: true,
    shownWhen: {
      column: 'applicant_monthly_income',
      op: 'GT',
      value: 0,
    },
    aliases: ['본인 근무지 시·군·구', '소득근거지', '일하는 곳은 어느 시·도에 있나요?'],
  },
  university_location_sigungu: {
    group: 'Q03',
    questionCode: 'Q03-1',
    label: '대학 소재',
    type: 'REGION',
    sidoKey: 'university_location_sido',
    allowUnknown: false,
    shownWhen: {
      all: [
        {
          column: 'is_university_student',
          op: 'EQ',
          value: true,
        },
        {
          column: 'is_university_student',
          op: 'EQ',
          value: true,
        },
      ],
    },
    aliases: ['다니는 학교(캠퍼스)는 어느 시·도에 있나요?', '대학', '대학 소재 시·군·구'],
  },
  university_school_type: {
    group: 'Q03',
    questionCode: 'Q03-2',
    label: '대학 유형',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'UNIVERSITY',
        label: '대학(산업대학·교육대학·기술대학 포함)',
      },
      {
        code: 'JUNIOR_COLLEGE',
        label: '전문대학',
      },
      {
        code: 'TECHNICAL_SCHOOL',
        label: '전공대학(평생교육법 고등기술학교)',
      },
      {
        code: 'POLYTECHNIC',
        label: '기능대학',
      },
      {
        code: 'REMOTE_UNIVERSITY',
        label: '원격대학(방송통신대학·사이버대학 등)',
      },
      {
        code: 'CORPORATE_UNIVERSITY',
        label: '사내대학',
      },
      {
        code: 'GRADUATE_SCHOOL',
        label: '대학원·대학원대학',
      },
      {
        code: 'CREDIT_BANK',
        label: '학점은행제',
      },
    ],
    allowUnknown: false,
    shownWhen: {
      all: [
        {
          column: 'is_university_student',
          op: 'EQ',
          value: true,
        },
        {
          column: 'is_university_student',
          op: 'EQ',
          value: true,
        },
      ],
    },
    aliases: ['다니는 학교는 어떤 유형인가요?'],
  },
  last_school_type: {
    group: 'Q04',
    questionCode: 'Q04-2',
    label: '최종 졸업·중퇴 학교 유형',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'HIGH_SCHOOL',
        label: '고등학교·고등기술학교(방송통신·특수·대안학교, 고졸 검정고시 포함)',
      },
      {
        code: 'UNIVERSITY',
        label: '대학(산업대학·교육대학·기술대학 포함)',
      },
      {
        code: 'JUNIOR_COLLEGE',
        label: '전문대학',
      },
      {
        code: 'TECHNICAL_SCHOOL',
        label: '전공대학(평생교육법 고등기술학교)',
      },
      {
        code: 'POLYTECHNIC',
        label: '기능대학',
      },
      {
        code: 'REMOTE_UNIVERSITY',
        label: '원격대학(방송통신대학·사이버대학 등)',
      },
      {
        code: 'CORPORATE_UNIVERSITY',
        label: '사내대학',
      },
      {
        code: 'GRADUATE_SCHOOL',
        label: '대학원·대학원대학',
      },
      {
        code: 'CREDIT_BANK',
        label: '학점은행제',
      },
      {
        code: 'FOREIGN_UNIVERSITY',
        label: '해외 대학',
      },
      {
        code: 'FOREIGN_HIGH_SCHOOL',
        label: '해외 고등학교',
      },
      {
        code: 'MIDDLE_SCHOOL',
        label: '중학교',
      },
    ],
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'is_job_seeker',
          op: 'EQ',
          value: true,
        },
        {
          column: 'is_job_seeker',
          op: 'EQ',
          value: true,
        },
      ],
    },
    aliases: ['마지막으로 졸업·중퇴한 학교는 어떤 유형인가요?'],
  },
  'gate:Q06-1p': {
    group: 'Q06',
    questionCode: 'Q06-1p',
    label: '주택 처분 여부',
    type: 'YES_NO',
    allowUnknown: true,
    dependentKeys: ['last_house_disposal_date'],
    aliases: ['가지고 있던 집을 팔거나 넘긴 적이 있나요?'],
  },
  last_house_disposal_date: {
    group: 'Q06',
    questionCode: 'Q06-1',
    label: '본인·배우자 최근 무주택자가 된 날',
    type: 'DATE',
    allowUnknown: true,
    gate: {
      id: 'gate:Q06-1p',
      opensOn: [true],
    },
    aliases: ['본인·배우자 주택 처분일', '마지막으로 집을 팔거나 넘긴 날은 언제인가요?'],
  },
  senior_parent_support_start_date: {
    group: 'Q07',
    questionCode: 'Q07-1',
    label: '직계존속 동일 등본 등재',
    type: 'DATE',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'co_registered_relations',
          op: 'CONTAINS_ANY',
          value: ['PARENT', 'GRANDPARENT', 'SPOUSE_PARENT_OR_GRANDPARENT'],
        },
        {
          column: 'co_registered_relations',
          op: 'CONTAINS_ANY',
          value: ['PARENT', 'GRANDPARENT', 'SPOUSE_PARENT_OR_GRANDPARENT'],
        },
      ],
    },
    aliases: ['직계존속 부양 시작일', '직계존속이 같은 등본에 함께 등재된 날은 언제인가요?'],
  },
  disability_severity: {
    group: 'Q08',
    questionCode: 'Q08-1',
    label: '장애 정도',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'SEVERE',
        label: '장애의 정도가 심한 장애인',
      },
      {
        code: 'NOT_SEVERE',
        label: '장애의 정도가 심하지 않은 장애인',
      },
    ],
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: ['SELF'],
        },
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: ['SELF'],
        },
      ],
    },
    aliases: ['장애 정도를 알려주세요'],
  },
  is_severely_disabled_employment_act: {
    group: 'Q08',
    questionCode: 'Q08-2',
    label: '중증장애인',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: ['SELF'],
        },
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: ['SELF'],
        },
      ],
    },
    aliases: ['장애인고용촉진법상 중증장애인에 해당하나요?', '중증장애인 확인'],
  },
  household_has_wheelchair_user: {
    group: 'Q08',
    questionCode: 'Q08-3',
    label: '세대 내 휠체어 사용 장애인 유무',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: [
            'SELF',
            'SPOUSE',
            'CHILD',
            'PARENT',
            'GRANDPARENT',
            'SPOUSE_PARENT_OR_GRANDPARENT',
            'GRANDCHILD',
          ],
        },
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: [
            'SELF',
            'SPOUSE',
            'CHILD',
            'PARENT',
            'GRANDPARENT',
            'SPOUSE_PARENT_OR_GRANDPARENT',
            'GRANDCHILD',
          ],
        },
      ],
    },
    aliases: ['세대 내 휠체어 사용자', '세대에 휠체어를 사용하는 장애인이 있나요?'],
  },
  resides_in_disability_facility: {
    group: 'Q08',
    questionCode: 'Q08-4',
    label: '서울시 운영 장애인 거주시설 입소 여부',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: ['SELF'],
        },
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: ['SELF'],
        },
      ],
    },
    aliases: ['서울시 운영 장애인 거주시설에 입소해 있나요?', '장애인 거주시설 입소'],
  },
  spouse_owns_house: {
    group: 'Q09',
    questionCode: 'Q09-1',
    label: '배우자 주택 소유',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          all: [
            {
              column: 'is_married_or_engaged',
              op: 'EQ',
              value: true,
            },
            {
              column: 'household_member_owns_house',
              op: 'EQ',
              value: true,
            },
          ],
        },
        {
          all: [
            {
              column: 'is_married_or_engaged',
              op: 'EQ',
              value: true,
            },
            {
              column: 'household_member_owns_house',
              op: 'EQ',
              value: true,
            },
          ],
        },
      ],
    },
    aliases: ['배우자 명의의 주택이 있나요?', '배우자 주택 소유 여부'],
  },
  spouse_disability_type: {
    group: 'Q09',
    questionCode: 'Q09-2',
    label: '배우자 장애 유형',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'INTELLECTUAL',
        label: '지적장애',
      },
      {
        code: 'MENTAL',
        label: '정신장애',
      },
      {
        code: 'SEVERE_BRAIN_LESION',
        label: '장애의 정도가 심한 뇌병변장애',
      },
      {
        code: 'OTHER',
        label: '그 밖의 장애',
      },
    ],
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: ['SPOUSE'],
        },
        {
          column: 'registered_disabled_relations',
          op: 'CONTAINS_ANY',
          value: ['SPOUSE'],
        },
      ],
    },
    aliases: ['배우자의 장애 유형을 알려주세요'],
  },
  'gate:Q09-3p': {
    group: 'Q09',
    questionCode: 'Q09-3p',
    label: '배우자 청약통장 유무',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      column: 'is_married_or_engaged',
      op: 'EQ',
      value: true,
    },
    dependentKeys: ['spouse_subscription_payment_count'],
    aliases: ['배우자에게 청약통장이 있나요?'],
  },
  spouse_subscription_payment_count: {
    group: 'Q09',
    questionCode: 'Q09-3',
    label: '배우자 청약통장 납입 인정 회차',
    type: 'NUMBER',
    unit: '회',
    allowUnknown: true,
    shownWhen: {
      column: 'is_married_or_engaged',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'gate:Q09-3p',
      opensOn: [true],
    },
    aliases: ['배우자 청약통장의 납입 인정 횟수는 몇 회인가요?'],
  },
  spouse_residence_sigungu: {
    group: 'Q09',
    questionCode: 'Q09-4',
    label: '배우자 거주',
    type: 'REGION',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'is_married_or_engaged',
          op: 'EQ',
          value: true,
        },
        {
          column: 'is_married_or_engaged',
          op: 'EQ',
          value: true,
        },
      ],
    },
    aliases: ['(예비)배우자는 어느 시·군·구에 살고 있나요?', '배우자 거주 시·군·구'],
  },
  spouse_workplace_sigungu: {
    group: 'Q09',
    questionCode: 'Q09-5',
    label: '배우자 근무지',
    type: 'REGION',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          all: [
            {
              column: 'is_married_or_engaged',
              op: 'EQ',
              value: true,
            },
            {
              column: 'spouse_has_income',
              op: 'EQ',
              value: true,
            },
          ],
        },
        {
          all: [
            {
              column: 'is_married_or_engaged',
              op: 'EQ',
              value: true,
            },
            {
              column: 'spouse_has_income',
              op: 'EQ',
              value: true,
            },
          ],
        },
      ],
    },
    aliases: ['(예비)배우자의 근무지는 어느 시·군·구인가요?', '배우자 근무지 시·군·구'],
  },
  parents_recipient_status: {
    group: 'Q10',
    questionCode: 'Q10-2',
    label: '부모의 수급·차상위·한부모 자격',
    type: 'MULTI_CHOICE',
    options: [
      {
        code: 'RECIPIENT',
        label: '수급자',
      },
      {
        code: 'NEAR_POOR',
        label: '차상위계층',
      },
      {
        code: 'SINGLE_PARENT',
        label: '지원대상 한부모가족',
      },
    ],
    allowUnknown: true,
    aliases: ['부모 수급·차상위·한부모 자격', '부모님이 수급자나 차상위계층인가요?'],
  },
  parents_recipient_benefit_types: {
    group: 'Q10',
    questionCode: 'Q10-3',
    label: '부모 수급 급여 종류',
    type: 'MULTI_CHOICE',
    options: [
      {
        code: 'LIVELIHOOD',
        label: '생계급여',
      },
      {
        code: 'MEDICAL',
        label: '의료급여',
      },
      {
        code: 'HOUSING',
        label: '주거급여',
      },
      {
        code: 'EDUCATION',
        label: '교육급여',
      },
    ],
    allowUnknown: true,
    gate: {
      id: 'parents_recipient_status',
      opensOn: ['RECIPIENT'],
    },
    aliases: ['부모님이 받는 급여를 모두 골라주세요'],
  },
  parents_residence_sigungu: {
    group: 'Q10',
    questionCode: 'Q10-4',
    label: '부모 거주',
    type: 'REGION',
    sidoKey: 'parents_residence_sido',
    allowUnknown: true,
    aliases: ['부모 거주 시·군·구', '부모 거주 시·도', '부모님은 어느 시·도에 살고 있나요?'],
  },
  'gate:Q11-1p': {
    group: 'Q11',
    questionCode: 'Q11-1p',
    label: '같은 유형 주택 계약 여부',
    type: 'YES_NO',
    allowUnknown: true,
    dependentKeys: ['existing_same_type_contract_sigungu'],
    aliases: ['같은 유형 주택을 계약 중인가요?'],
  },
  existing_same_type_contract_sigungu: {
    group: 'Q11',
    questionCode: 'Q11-1',
    label: '기존 동일 유형 공공임대 지역',
    type: 'REGION',
    allowUnknown: true,
    gate: {
      id: 'gate:Q11-1p',
      opensOn: [true],
    },
    aliases: ['기계약 주택 소재 시·군·구', '이미 계약한 같은 유형 주택은 어느 시·군·구에 있나요?'],
  },
  'gate:Q11-2p': {
    group: 'Q11',
    questionCode: 'Q11-2p',
    label: '국민임대 계약 여부',
    type: 'YES_NO',
    allowUnknown: true,
    dependentKeys: ['last_national_rental_contract_date'],
    aliases: ['국민임대를 계약한 적이 있나요?'],
  },
  last_national_rental_contract_date: {
    group: 'Q11',
    questionCode: 'Q11-2',
    label: '과거 국민임대 계약일',
    type: 'DATE',
    allowUnknown: true,
    gate: {
      id: 'gate:Q11-2p',
      opensOn: [true],
    },
    aliases: ['가장 최근 국민임대 계약일은 언제인가요?', '최근 국민임대 계약일'],
  },
  'gate:Q11-3p': {
    group: 'Q11',
    questionCode: 'Q11-3p',
    label: '장기전세 계약 여부',
    type: 'YES_NO',
    allowUnknown: true,
    dependentKeys: ['last_long_jeonse_contract_date'],
    aliases: ['장기전세를 계약한 적이 있나요?'],
  },
  last_long_jeonse_contract_date: {
    group: 'Q11',
    questionCode: 'Q11-3',
    label: 'GH 장기전세주택 최근 계약일',
    type: 'DATE',
    allowUnknown: true,
    gate: {
      id: 'gate:Q11-3p',
      opensOn: [true],
    },
    aliases: ['가장 최근 장기전세주택 계약일은 언제인가요?', '최근 GH 장기전세 계약일'],
  },
  'gate:Q11-4p': {
    group: 'Q11',
    questionCode: 'Q11-4p',
    label: '통합공공임대 계약 여부',
    type: 'YES_NO',
    allowUnknown: true,
    dependentKeys: ['last_gh_integrated_rental_contract_date'],
    aliases: ['통합공공임대를 계약한 적이 있나요?'],
  },
  last_gh_integrated_rental_contract_date: {
    group: 'Q11',
    questionCode: 'Q11-4',
    label: '최근 GH 통합공공임대 계약일',
    type: 'DATE',
    allowUnknown: true,
    gate: {
      id: 'gate:Q11-4p',
      opensOn: [true],
    },
    aliases: ['가장 최근 통합공공임대 계약일은 언제인가요?'],
  },
  rental_move_reason: {
    group: 'Q11',
    questionCode: 'Q11-5',
    label: '감점 배제 사유',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'CHILDBIRTH',
        label: '출산',
      },
      {
        code: 'ELDERLY_PARENT_SUPPORT',
        label: '노부모 부양',
      },
      {
        code: 'HOUSEHOLD_MEMBER_DEATH',
        label: '가구원 사망',
      },
      {
        code: 'OTHER_HOUSEHOLD_CHANGE',
        label: '그 밖의 사유로 가구원 수가 바뀜',
      },
      {
        code: 'NONE',
        label: '해당 없음',
      },
    ],
    allowUnknown: true,
    aliases: ['가족 수가 달라져서 크기가 다른 집으로 옮기려는 건가요?'],
  },
  long_jeonse_minus_exception: {
    group: 'Q11',
    questionCode: 'Q11-6',
    label: '재당첨 감점 적용 예외 해당',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['재당첨 감점 예외', '재당첨 감점을 받지 않는 예외 대상인가요?'],
  },
  subscription_account_used_for_winning: {
    group: 'Q11',
    questionCode: 'Q11-7',
    label: '청약통장 사용 분양 당첨 이력',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'has_subscription_account',
          op: 'EQ',
          value: true,
        },
        {
          column: 'has_subscription_account',
          op: 'EQ',
          value: true,
        },
      ],
    },
    aliases: ['청약통장 사용 당첨 이력', '청약통장을 사용해 분양에 당첨된 적이 있나요?'],
  },
  is_national_merit: {
    group: 'Q12',
    questionCode: 'Q12-1',
    label: '국가유공자 등 해당 여부',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['국가유공자나 보훈보상대상자 등에 해당하나요?'],
  },
  national_merit_category: {
    group: 'Q12',
    questionCode: 'Q12-2',
    label: '국가유공자 등 구분',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'NATIONAL_MERIT',
        label: '국가유공자',
      },
      {
        code: 'VETERANS_COMPENSATION',
        label: '보훈보상대상자',
      },
      {
        code: 'MAY_18_MERIT',
        label: '5·18민주유공자',
      },
      {
        code: 'SPECIAL_MISSION_MERIT',
        label: '특수임무유공자',
      },
      {
        code: 'MILITARY_POLICE_EQUIVALENT',
        label: '국가유공자에 준하는 군경',
      },
      {
        code: 'WAR_VETERAN',
        label: '참전유공자',
      },
      {
        code: 'AGENT_ORANGE',
        label: '고엽제후유의증환자',
      },
    ],
    allowUnknown: true,
    shownWhen: {
      column: 'is_national_merit',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'is_national_merit',
      opensOn: [true],
    },
    aliases: ['국가유공자 등 구분을 알려주세요'],
  },
  national_merit_injury_grade: {
    group: 'Q12',
    questionCode: 'Q12-3',
    label: '국가유공자 등 상이·장해 등급',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'GRADE_1',
        label: '상이 1급',
      },
      {
        code: 'GRADE_2',
        label: '상이 2급',
      },
      {
        code: 'GRADE_3',
        label: '상이 3급',
      },
      {
        code: 'GRADE_4',
        label: '상이 4급',
      },
      {
        code: 'GRADE_5',
        label: '상이 5급',
      },
      {
        code: 'GRADE_6',
        label: '상이 6급',
      },
      {
        code: 'GRADE_7',
        label: '상이 7급',
      },
      {
        code: 'NONE',
        label: '해당 없음',
      },
    ],
    allowUnknown: true,
    shownWhen: {
      column: 'is_national_merit',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'is_national_merit',
      opensOn: [true],
    },
    aliases: ['부상·장해 등급을 알려주세요', '상이·장해 등급'],
  },
  national_merit_mpva_rank: {
    group: 'Q12',
    questionCode: 'Q12-4',
    label: '국가보훈부 통보 순위',
    type: 'NUMBER',
    unit: '순위',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'is_national_merit',
          op: 'EQ',
          value: true,
        },
        {
          column: 'is_national_merit',
          op: 'EQ',
          value: true,
        },
      ],
    },
    aliases: ['국가보훈부에서 통보받은 순위를 알려주세요'],
  },
  is_independence_merit: {
    group: 'Q12',
    questionCode: 'Q12-5',
    label: '독립유공자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['독립유공자에 해당하나요?'],
  },
  is_returned_pow: {
    group: 'Q12',
    questionCode: 'Q12-6',
    label: '등록포로',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['등록포로에 해당하나요?'],
  },
  is_long_term_discharged_veteran: {
    group: 'Q12',
    questionCode: 'Q12-7',
    label: '장기복무 제대군인',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['장기복무 제대군인에 해당하나요?'],
  },
  is_injured_discharged_veteran: {
    group: 'Q12',
    questionCode: 'Q12-8',
    label: '군 복무 중 부상 제대',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['군 복무 중 부상 제대군인', '군 복무 중 부상으로 제대했나요?'],
  },
  is_comfort_woman_victim: {
    group: 'Q13',
    questionCode: 'Q13-1',
    label: '일본군위안부 피해자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['일본군위안부 피해자에 해당하나요?'],
  },
  is_abductee_victim: {
    group: 'Q13',
    questionCode: 'Q13-2',
    label: '납북피해자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['납북피해자에 해당하나요?'],
  },
  is_crime_victim: {
    group: 'Q13',
    questionCode: 'Q13-3',
    label: '범죄피해자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['범죄피해자에 해당하나요?'],
  },
  is_sexual_violence_victim: {
    group: 'Q13',
    questionCode: 'Q13-4',
    label: '성폭력피해자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['성폭력피해자(보호가족 포함)에 해당하나요?'],
  },
  is_domestic_violence_victim: {
    group: 'Q13',
    questionCode: 'Q13-5',
    label: '가정폭력 피해자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['가정폭력 피해자에 해당하나요?'],
  },
  is_child_welfare_facility_leaver: {
    group: 'Q14',
    questionCode: 'Q14-1',
    label: '아동복지시설 퇴소자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['아동복지시설에서 퇴소했나요?'],
  },
  child_welfare_facility_leave_date: {
    group: 'Q14',
    questionCode: 'Q14-2',
    label: '보호종료·시설 퇴소일',
    type: 'DATE',
    allowUnknown: true,
    shownWhen: {
      column: 'is_child_welfare_facility_leaver',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'is_child_welfare_facility_leaver',
      opensOn: [true],
    },
    aliases: ['보호종료일 또는 시설 퇴소일은 언제인가요?'],
  },
  is_youth_welfare_facility_leaver: {
    group: 'Q14',
    questionCode: 'Q14-3',
    label: '청소년쉼터 퇴소자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['청소년쉼터에서 퇴소했거나 퇴소할 예정인가요?'],
  },
  youth_welfare_facility_stay_months: {
    group: 'Q14',
    questionCode: 'Q14-4',
    label: '청소년쉼터 이용기간',
    type: 'NUMBER',
    unit: '개월',
    allowUnknown: true,
    shownWhen: {
      column: 'is_youth_welfare_facility_leaver',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'is_youth_welfare_facility_leaver',
      opensOn: [true],
    },
    aliases: ['청소년쉼터를 이용한 기간은 얼마나 되나요?'],
  },
  is_child_headed_household: {
    group: 'Q14',
    questionCode: 'Q14-5',
    label: '소년소녀가장',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['소년소녀가장에 해당하나요?'],
  },
  is_foster_care_family: {
    group: 'Q14',
    questionCode: 'Q14-6',
    label: '아동위탁가정',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['아동위탁가정에 해당하나요?'],
  },
  is_grandparent_headed_family: {
    group: 'Q14',
    questionCode: 'Q14-7',
    label: '조손가정',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['조손가정에 해당하나요?'],
  },
  minor_head_exception_type: {
    group: 'Q14',
    questionCode: 'Q14-8',
    label: '미성년 세대주 예외 유형',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'HAS_CHILD',
        label: '자녀가 있는 미성년 세대주',
      },
      {
        code: 'SUPPORTS_SIBLINGS',
        label: '직계존속의 사망·실종선고·행방불명 등으로 형제자매를 부양하는 미성년 세대주',
      },
      {
        code: 'FOREIGN_PARENT_SINGLE_PARENT',
        label: '부 또는 모가 외국인인 한부모가족의 미성년 자녀(내국인) 세대주',
      },
      {
        code: 'NONE',
        label: '해당 없음',
      },
    ],
    allowUnknown: false,
    aliases: ['미성년자도 세대주로 신청할 수 있는 경우 중 해당하는 것을 골라주세요'],
  },
  has_housing_vulnerable_certificate: {
    group: 'Q15',
    questionCode: 'Q15-1',
    label: '주거취약계층 확인서',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['주거취약계층 주거지원 대상자 확인서가 있나요?'],
  },
  is_vinyl_house_resident: {
    group: 'Q15',
    questionCode: 'Q15-2',
    label: '비닐간이공작물 거주자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['비닐간이공작물에 거주하고 있나요?'],
  },
  is_demolition_or_disaster_relocatee: {
    group: 'Q15',
    questionCode: 'Q15-3',
    label: '철거·재해 이주자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['철거지역·재해 이주자', '철거지역·재해·위험건물 철거로 이주했나요?'],
  },
  is_unlicensed_building_tenant_compensated: {
    group: 'Q15',
    questionCode: 'Q15-4',
    label: '무허가건축물 세입자 보상',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['무허가 건물 세입자로 이사 비용을 보상받았나요?'],
  },
  is_permanent_rental_disqualified_leaver: {
    group: 'Q15',
    questionCode: 'Q15-5',
    label: '영구임대 자격상실 퇴거자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['영구임대에 살다가 입주 자격을 잃어 나가야 하나요?'],
  },
  is_permanent_rental_need_recognized: {
    group: 'Q15',
    questionCode: 'Q15-6',
    label: '영구임대 입주 필요 인정자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['장관이나 시·도지사에게 영구임대 입주가 필요하다고 인정받았나요?'],
  },
  'gate:Q15-7p': {
    group: 'Q15',
    questionCode: 'Q15-7p',
    label: '비주택 거주 여부',
    type: 'YES_NO',
    allowUnknown: true,
    dependentKeys: ['non_housing_residence_type'],
    aliases: ['고시원·쪽방처럼 집이 아닌 곳에 살고 있나요?'],
  },
  non_housing_residence_type: {
    group: 'Q15',
    questionCode: 'Q15-7',
    label: '비주택 거주 유형',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'JJOKBANG',
        label: '쪽방',
      },
      {
        code: 'GOSIWON',
        label: '고시원',
      },
      {
        code: 'INN',
        label: '여인숙',
      },
      {
        code: 'HOMELESS_FACILITY',
        label: '노숙인시설',
      },
      {
        code: 'CONTAINER_OR_HUT',
        label: '컨테이너·움막',
      },
      {
        code: 'PC_OR_COMIC_ROOM',
        label: 'PC방·만화방',
      },
      {
        code: 'BASEMENT',
        label: '지하층',
      },
      {
        code: 'OTHER',
        label: '그 외',
      },
    ],
    allowUnknown: true,
    gate: {
      id: 'gate:Q15-7p',
      opensOn: [true],
    },
    aliases: ['지금 살고 있는 곳의 유형을 골라주세요'],
  },
  'gate:Q15-8p': {
    group: 'Q15',
    questionCode: 'Q15-8p',
    label: '주거취약 거처 거주 여부',
    type: 'YES_NO',
    allowUnknown: true,
    dependentKeys: ['vulnerable_housing_type', 'vulnerable_housing_start_date'],
    aliases: ['고시원·쪽방처럼 집이 아닌 곳에 살고 있나요?'],
  },
  vulnerable_housing_type: {
    group: 'Q15',
    questionCode: 'Q15-8',
    label: '주거취약 거처 유형',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'JJOKBANG',
        label: '쪽방',
      },
      {
        code: 'GOSIWON',
        label: '고시원',
      },
      {
        code: 'BASEMENT',
        label: '지하층',
      },
      {
        code: 'VINYL_HOUSE',
        label: '비닐하우스',
      },
      {
        code: 'OTHER',
        label: '그 외',
      },
    ],
    allowUnknown: true,
    gate: {
      id: 'gate:Q15-8p',
      opensOn: [true],
    },
    aliases: ['주거취약 거처 유형을 골라주세요'],
  },
  vulnerable_housing_start_date: {
    group: 'Q15',
    questionCode: 'Q15-9',
    label: '주거취약 거처 거주 시작일',
    type: 'DATE',
    allowUnknown: true,
    gate: {
      id: 'gate:Q15-8p',
      opensOn: [true],
    },
    aliases: ['지금 사는 곳에 언제부터 살고 있나요?'],
  },
  is_sme_worker: {
    group: 'Q16',
    questionCode: 'Q16-1',
    label: '중소기업 근로자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['중소기업 근로자인가요?'],
  },
  sme_employment_months: {
    group: 'Q16',
    questionCode: 'Q16-2',
    label: '중소기업 근무기간',
    type: 'NUMBER',
    unit: '개월',
    allowUnknown: true,
    shownWhen: {
      column: 'is_sme_worker',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'is_sme_worker',
      opensOn: [true],
    },
    aliases: ['중소기업 근무 기간은 얼마나 되나요?'],
  },
  is_sme_manufacturing_worker: {
    group: 'Q16',
    questionCode: 'Q16-3',
    label: '중소기업 제조업체 근로자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['중소기업 제조업체 근로자인가요?'],
  },
  has_sme_long_tenure_certificate: {
    group: 'Q16',
    questionCode: 'Q16-4',
    label: '중소기업 장기근속 확인서',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['중소기업 장기근속 우선공급 확인서가 있나요?'],
  },
  is_non_regular_worker: {
    group: 'Q16',
    questionCode: 'Q16-5',
    label: '비정규직 근로자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['비정규직 근로자 우선공급 대상', '비정규직 근로자 우선공급 대상인가요?'],
  },
  is_construction_worker_1yr: {
    group: 'Q16',
    questionCode: 'Q16-6',
    label: '건설근로자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['건설근로자로 1년 이상 이력이 있나요?'],
  },
  construction_mutual_aid_period: {
    group: 'Q16',
    questionCode: 'Q16-7',
    label: '건설근로자 퇴직공제 적립기간',
    type: 'NUMBER',
    unit: '일',
    allowUnknown: true,
    shownWhen: {
      column: 'is_construction_worker_1yr',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'is_construction_worker_1yr',
      opensOn: [true],
    },
    aliases: ['건설근로자 퇴직공제금이 적립된 기간은 며칠인가요?'],
  },
  construction_daily_worker_insured_period: {
    group: 'Q16',
    questionCode: 'Q16-8',
    label: '건설일용근로자 고용보험 피보험 이력기간',
    type: 'NUMBER',
    unit: '개월',
    allowUnknown: true,
    shownWhen: {
      column: 'is_construction_worker_1yr',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'is_construction_worker_1yr',
      opensOn: [true],
    },
    aliases: ['건설일용근로자 고용보험 가입 기간은 얼마나 되나요?', '건설일용근로자 고용보험 기간'],
  },
  is_artist: {
    group: 'Q16',
    questionCode: 'Q16-9',
    label: '예술인',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['예술활동증명이 있는 예술인인가요?'],
  },
  is_germany_dispatched_worker: {
    group: 'Q16',
    questionCode: 'Q16-10',
    label: '파독근로자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['1963~1977년에 독일에서 간호사·광부 등으로 일했나요?'],
  },
  is_coal_miner: {
    group: 'Q16',
    questionCode: 'Q16-11',
    label: '탄광근로자',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['탄광에서 일했거나 탄광근로자의 유족인가요?'],
  },
  is_unemployment_benefit_eligible: {
    group: 'Q17',
    questionCode: 'Q17-1',
    label: '구직급여 수급자격 인정 여부',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['구직급여 수급자격 인정', '실업급여(구직급여) 수급자격을 인정받았나요?'],
  },
  retirement_date: {
    group: 'Q17',
    questionCode: 'Q17-2',
    label: '최종 퇴직일',
    type: 'DATE',
    allowUnknown: true,
    aliases: ['최종 퇴직일은 언제인가요?'],
  },
  is_north_korean_defector: {
    group: 'Q18',
    questionCode: 'Q18-1',
    label: '북한이탈주민',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: ['북한이탈주민에 해당하나요?'],
  },
  is_long_term_overseas_korean_returnee: {
    group: 'Q18',
    questionCode: 'Q18-2',
    label: '장기 해외거주 영구귀국 재외동포',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: [
      '장기 해외거주 후 영구귀국 재외동포',
      '해외에 15년 이상 거주한 뒤 영구귀국한 재외동포인가요?',
    ],
  },
  long_term_care_grade: {
    group: 'Q18',
    questionCode: 'Q18-3',
    label: '노인장기요양 등급',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'GRADE_1',
        label: '1등급',
      },
      {
        code: 'GRADE_2',
        label: '2등급',
      },
      {
        code: 'GRADE_3',
        label: '3등급',
      },
      {
        code: 'GRADE_4',
        label: '4등급',
      },
      {
        code: 'GRADE_5',
        label: '5등급',
      },
      {
        code: 'COGNITIVE_SUPPORT',
        label: '인지지원등급',
      },
      {
        code: 'NONE',
        label: '해당 없음',
      },
    ],
    allowUnknown: true,
    aliases: ['노인장기요양 등급을 알려주세요'],
  },
  spouse_total_assets: {
    group: 'Q22',
    questionCode: 'Q22-6',
    label: '배우자 총자산',
    type: 'AMOUNT',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'is_married_or_engaged',
          op: 'EQ',
          value: true,
        },
        {
          column: 'is_married_or_engaged',
          op: 'EQ',
          value: true,
        },
      ],
    },
    aliases: ['배우자의 총자산은 얼마인가요?'],
  },
  'gate:Q22-7p': {
    group: 'Q22',
    questionCode: 'Q22-7p',
    label: '배우자 자동차 유무',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      column: 'is_married_or_engaged',
      op: 'EQ',
      value: true,
    },
    dependentKeys: ['spouse_car_value'],
    aliases: ['배우자 명의의 자동차가 있나요?'],
  },
  spouse_car_value: {
    group: 'Q22',
    questionCode: 'Q22-7',
    label: '배우자 자동차가액',
    type: 'AMOUNT',
    allowUnknown: true,
    shownWhen: {
      column: 'is_married_or_engaged',
      op: 'EQ',
      value: true,
    },
    gate: {
      id: 'gate:Q22-7p',
      opensOn: [true],
    },
    aliases: ['배우자의 자동차 가격(차량가액)은 얼마인가요?'],
  },
  supported_ascendant_owns_house: {
    group: 'Q22',
    questionCode: 'Q22-12',
    label: '직계존속 주택 소유',
    type: 'YES_NO',
    allowUnknown: true,
    aliases: [
      '부양하는 직계존속과 그 배우자 명의의 주택이 있나요?',
      '부양하는 직계존속과 그 배우자의 주택 소유 여부',
    ],
  },
  subscription_account_type: {
    group: 'Q23',
    questionCode: 'Q23-1',
    label: '청약통장 종류',
    type: 'SINGLE_CHOICE',
    options: [
      {
        code: 'COMPREHENSIVE_SAVINGS',
        label: '주택청약종합저축',
      },
      {
        code: 'SUBSCRIPTION_SAVINGS',
        label: '청약저축',
      },
      {
        code: 'SUBSCRIPTION_DEPOSIT',
        label: '청약예금',
      },
      {
        code: 'SUBSCRIPTION_INSTALLMENT',
        label: '청약부금',
      },
    ],
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'has_subscription_account',
          op: 'EQ',
          value: true,
        },
        {
          column: 'has_subscription_account',
          op: 'EQ',
          value: true,
        },
      ],
    },
    aliases: ['청약통장 종류를 알려주세요'],
  },
  co_registered_parents_monthly_income: {
    group: 'Q22',
    label: '같은 등본 부모 세전 월평균 소득 합계',
    type: 'AMOUNT',
    allowUnknown: true,
    shownWhen: {
      column: 'co_registered_relations',
      op: 'CONTAINS_ANY',
      value: ['PARENT'],
    },
  },
  co_registered_parents_total_assets: {
    group: 'Q22',
    label: '같은 등본 부모 총자산 합계',
    type: 'AMOUNT',
    allowUnknown: true,
    shownWhen: {
      column: 'co_registered_relations',
      op: 'CONTAINS_ANY',
      value: ['PARENT'],
    },
  },
  co_registered_parents_car_value: {
    group: 'Q22',
    label: '같은 등본 부모 자동차가액',
    type: 'AMOUNT',
    allowUnknown: true,
    shownWhen: {
      column: 'co_registered_relations',
      op: 'CONTAINS_ANY',
      value: ['PARENT'],
    },
  },
  co_registered_parents_owns_house: {
    group: 'Q22',
    label: '같은 등본 부모 중 주택 소유자 있음',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'co_registered_relations',
          op: 'CONTAINS_ANY',
          value: ['PARENT'],
        },
        {
          column: 'household_member_owns_house',
          op: 'EQ',
          value: true,
        },
      ],
    },
  },
  co_registered_members_monthly_income: {
    group: 'Q22',
    label: '같은 등본 세대원(부모 제외) 세전 월평균 소득 합계',
    type: 'AMOUNT',
    allowUnknown: true,
    shownWhen: {
      column: 'co_registered_relations',
      op: 'CONTAINS_ANY',
      value: ['GRANDPARENT', 'SPOUSE_PARENT_OR_GRANDPARENT', 'GRANDCHILD'],
    },
  },
  co_registered_members_total_assets: {
    group: 'Q22',
    label: '같은 등본 세대원(부모 제외) 총자산 합계',
    type: 'AMOUNT',
    allowUnknown: true,
    shownWhen: {
      column: 'co_registered_relations',
      op: 'CONTAINS_ANY',
      value: ['GRANDPARENT', 'SPOUSE_PARENT_OR_GRANDPARENT', 'GRANDCHILD'],
    },
  },
  co_registered_members_car_value: {
    group: 'Q22',
    label: '같은 등본 세대원(부모 제외) 자동차가액',
    type: 'AMOUNT',
    allowUnknown: true,
    shownWhen: {
      column: 'co_registered_relations',
      op: 'CONTAINS_ANY',
      value: ['GRANDPARENT', 'SPOUSE_PARENT_OR_GRANDPARENT', 'GRANDCHILD'],
    },
  },
  co_registered_members_owns_house: {
    group: 'Q22',
    label: '같은 등본 세대원(부모 제외) 중 주택 소유자 있음',
    type: 'YES_NO',
    allowUnknown: true,
    shownWhen: {
      all: [
        {
          column: 'co_registered_relations',
          op: 'CONTAINS_ANY',
          value: ['GRANDPARENT', 'SPOUSE_PARENT_OR_GRANDPARENT', 'GRANDCHILD'],
        },
        {
          column: 'household_member_owns_house',
          op: 'EQ',
          value: true,
        },
      ],
    },
  },
};
