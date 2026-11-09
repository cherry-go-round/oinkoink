import { updateAnswer } from '@/features/onboarding/flow';
import { toOnboardingAnswers } from '@/features/onboarding/profileMapping';

import { buildConditionContext, updateChecklist } from './additionalAnswers';
import { ADDITIONAL_FIELDS, ADDITIONAL_GROUPS } from './additionalFields';
import { getMockMyProfile } from './mocks';
import { buildAdditionalAnswerInputs } from './profileDraft';
import {
  listProfileChanges,
  listProfileSections,
  listStepRows,
  toAdditionalAnswers,
} from './profileRows';

const TODAY = '2026-11-06';

function findGroup(step: number, title: string) {
  const sections = listProfileSections(getMockMyProfile(), TODAY);
  return sections[step - 1].groups.find((group) => group.title === title);
}

describe('내 정보 영역', () => {
  const sections = listProfileSections(getMockMyProfile(), TODAY);

  it('온보딩 8단계로 나뉜다', () => {
    expect(sections.map((section) => section.title)).toEqual([
      '기본 정보',
      '학업·취업',
      '혼인',
      '자녀',
      '주택',
      '소득·자산',
      '복지·우선공급',
      '청약',
    ]);
  });

  it('모름과 미입력을 구분한다', () => {
    const basics = sections[0].rows.find((row) => row.id === 'moveInDate');
    const housing = sections[4].rows.find((row) => row.id === 'householdOwnsHouse');

    expect(basics).toMatchObject({ label: '전입일', value: null, status: 'unknown' });
    expect(housing).toMatchObject({ label: '세대원 주택', value: null, status: 'notAnswered' });
  });

  it('값을 화면 글자로 바꾼다', () => {
    const rows = Object.fromEntries(sections[0].rows.map((row) => [row.label, row.value]));

    expect(rows['생년월일']).toBe('1998.03.15');
    expect(rows['거주지']).toBe('서울 강남구');
    expect(rows['함께 등록된 사람']).toBe('부모 1명');
    expect(rows['세대주 여부']).toBe('세대원');
  });

  it('복지 자격 「해당 없음」은 서버의 해당 없음 상태로 와도 줄이 보인다', () => {
    const welfare = sections[6].rows.find((row) => row.id === 'welfareStatuses');

    expect(welfare).toMatchObject({ label: '복지 자격', value: '해당 없음', status: 'answered' });
  });

  it('묻지 않은 후속 질문은 줄이 없다', () => {
    expect(sections[2].rows.map((row) => row.label)).toEqual(['결혼']);
  });

  it('청약통장 칸은 따로 보이고 빈 칸은 모름이다', () => {
    const amount = sections[7].rows.find((row) => row.label === '납입금액');

    expect(sections[7].rows.map((row) => row.label)).toEqual([
      '청약통장',
      '가입일',
      '납입 횟수',
      '납입금액',
    ]);
    expect(amount?.status).toBe('unknown');
  });
});

describe('추가 질문 묶음', () => {
  it('답하지 않은 칸도 「입력하기」로 보인다', () => {
    expect(findGroup(1, '직계존속 부양')?.rows).toEqual([
      expect.objectContaining({ label: '직계존속 동일 등본 등재', status: 'empty' }),
    ]);
  });

  it('온보딩 답에 맞지 않는 묶음은 안 보인다', () => {
    const sections = listProfileSections(getMockMyProfile(), TODAY);

    expect(sections[1].groups.map((group) => group.title)).toEqual([
      '근무지',
      '구직·퇴직',
      '대상 확인',
    ]);
    expect(sections[2].groups).toEqual([]);
    expect(sections[6].groups.map((group) => group.title)).toEqual(['부모 정보', '대상 확인']);
  });

  it('지역은 시·도와 시·군·구를 한 줄로 보인다', () => {
    expect(findGroup(2, '근무지')?.rows).toEqual([
      expect.objectContaining({ label: '본인 근무지', value: '서울 마포구' }),
    ]);
  });

  it('공고가 있어야 뜻이 정해지는 질문은 없다', () => {
    expect(ADDITIONAL_FIELDS.residence_start_date).toBeUndefined();
    expect(ADDITIONAL_FIELDS.sido_residence_start_date).toBeUndefined();
    expect(ADDITIONAL_FIELDS.spouse_residence_start_date).toBeUndefined();
  });

  it('칼럼 없는 앞 질문은 뒤 칸 답으로 정해지고, 열리면 뒤 칸이 보인다', () => {
    const rows = findGroup(5, '공공임대 이력')?.rows ?? [];

    expect(rows.find((row) => row.id === 'gate:Q11-2p')).toMatchObject({ value: '네' });
    expect(rows.find((row) => row.id === 'last_national_rental_contract_date')).toMatchObject({
      value: '2022.04.01',
    });
    expect(rows.find((row) => row.id === 'existing_same_type_contract_sigungu')).toBeUndefined();
  });

  it('앞 질문이 닫혀 있으면 뒤 칸이 안 보인다', () => {
    const rows = findGroup(7, '부모 정보')?.rows ?? [];

    expect(rows.map((row) => row.label)).toEqual(['부모의 수급·차상위·한부모 자격', '부모 거주']);
    expect(rows[0].value).toBe('해당 없음');
  });

  it('대상 묶음은 묶음 하나가 한 줄이다', () => {
    const studyRows = findGroup(2, '대상 확인')?.rows ?? [];
    const welfareRows = findGroup(7, '대상 확인')?.rows ?? [];

    expect(studyRows[0]).toMatchObject({ label: '직업 대상', value: '중소기업 근로자' });
    expect(studyRows[1]).toMatchObject({ label: '중소기업 근무기간', status: 'empty' });
    expect(welfareRows.find((row) => row.id === 'checklist:Q12')).toMatchObject({
      value: '해당 없음',
    });
    expect(welfareRows.find((row) => row.id === 'checklist:Q13')).toMatchObject({
      status: 'empty',
    });
  });

  it('additionalAnswers가 없는 서버면 공고에서 답한 항목을 쓴다', () => {
    const answers = toAdditionalAnswers({
      ...getMockMyProfile(),
      additionalAnswers: undefined,
      noticeAnswers: [{ key: 'is_artist', state: 'ANSWERED', value: true }],
    });

    expect(Object.keys(answers)).toEqual(['is_artist']);
  });

  it('추가 질문 답에 온보딩 칸이 섞여 와도 온보딩 칸은 뺀다', () => {
    const profile = getMockMyProfile();
    const answers = toAdditionalAnswers({
      ...profile,
      additionalAnswers: [
        ...(profile.additionalAnswers ?? []),
        { key: 'birth_date', state: 'ANSWERED', value: '1998-03-15' },
      ],
    });

    expect(answers.birth_date).toBeUndefined();
  });

  it('모든 칸의 묶음이 표에 있고 이름이 비어 있지 않다', () => {
    const codes = ADDITIONAL_GROUPS.map((group) => group.code);

    Object.values(ADDITIONAL_FIELDS).forEach((field) => {
      expect(codes).toContain(field.group);
      expect(field.label.trim()).not.toBe('');
    });
  });
});

describe('체크 목록', () => {
  const answers = toAdditionalAnswers(getMockMyProfile());
  const items = ['is_crime_victim', 'is_domestic_violence_victim'].filter(
    (id) => ADDITIONAL_FIELDS[id] !== undefined,
  );

  it('하나를 고르면 나머지는 아니요가 된다', () => {
    const [first, second] = items;
    const next = updateChecklist(answers, items, first);

    expect(next[first]).toMatchObject({ state: 'ANSWERED', value: true });
    expect(next[second]).toMatchObject({ state: 'ANSWERED', value: false });
  });

  it('「해당 없음」은 모두 아니요다', () => {
    const next = updateChecklist(updateChecklist(answers, items, items[0]), items, null);

    items.forEach((id) => expect(next[id]).toMatchObject({ value: false }));
  });
});

describe('바뀐 값', () => {
  const profile = getMockMyProfile();
  const before = {
    answers: toOnboardingAnswers(profile),
    additionalAnswers: toAdditionalAnswers(profile),
  };

  it('안 바꾸면 없다', () => {
    expect(listProfileChanges(6, before, before, TODAY)).toEqual([]);
  });

  it('이전 값과 새 값을 준다', () => {
    const after = {
      ...before,
      answers: updateAnswer(before.answers, 'monthlyIncome', {
        status: 'answered',
        value: 3000000,
      }),
    };

    expect(listProfileChanges(6, before, after, TODAY)).toEqual([
      { id: 'monthlyIncome', label: '월평균 소득', before: '250만원', after: '300만원' },
    ]);
  });

  it('체크 목록은 묶음 요약으로 센다', () => {
    const after = {
      ...before,
      additionalAnswers: {
        ...before.additionalAnswers,
        is_national_merit: { key: 'is_national_merit', state: 'ANSWERED' as const, value: true },
      },
    };

    expect(listProfileChanges(7, before, after, TODAY)).toContainEqual({
      id: 'checklist:Q12',
      label: '보훈 대상',
      before: '해당 없음',
      after: '국가유공자 등 해당 여부',
    });
  });

  it('앞 답으로 새로 나타난 빈 칸은 세지 않는다', () => {
    const after = {
      ...before,
      additionalAnswers: {
        ...before.additionalAnswers,
        is_sme_worker: { key: 'is_sme_worker', state: 'ANSWERED' as const, value: false },
        is_construction_worker_1yr: {
          key: 'is_construction_worker_1yr',
          state: 'ANSWERED' as const,
          value: true,
        },
      },
    };

    expect(listProfileChanges(2, before, after, TODAY).map((change) => change.label)).toEqual([
      '직업 대상',
    ]);
  });

  it('앞 답을 바꾸면 후속 줄이 사라진다', () => {
    const answers = updateAnswer(before.answers, 'hasSubscription', {
      status: 'answered',
      value: false,
    });

    expect(listStepRows(8, answers, TODAY).map((row) => row.label)).toEqual(['청약통장']);
  });
});

describe('추가 질문 저장 요청', () => {
  const profile = getMockMyProfile();
  const answers = toOnboardingAnswers(profile);
  const before = toAdditionalAnswers(profile);

  function build(after: typeof before) {
    return buildAdditionalAnswerInputs(before, after, buildConditionContext(answers, after));
  }

  it('바뀐 칸만 보낸다', () => {
    expect(
      build({
        ...before,
        long_jeonse_minus_exception: {
          key: 'long_jeonse_minus_exception',
          state: 'ANSWERED',
          value: false,
        },
      }),
    ).toEqual([{ key: 'long_jeonse_minus_exception', state: 'ANSWERED', value: false }]);
  });

  it('지역은 시·도 칸을 함께 보낸다', () => {
    expect(
      build({
        ...before,
        workplace_sigungu: { key: 'workplace_sigungu', state: 'ANSWERED', value: '26110' },
      }),
    ).toEqual([
      { key: 'workplace_sido', state: 'ANSWERED', value: '26000' },
      { key: 'workplace_sigungu', state: 'ANSWERED', value: '26110' },
    ]);
  });

  it('칼럼 없는 앞 질문을 아니요로 바꾸면 뒤 칸을 해당 없음으로 보낸다', () => {
    expect(
      build({
        ...before,
        'gate:Q11-2p': { key: 'gate:Q11-2p', state: 'ANSWERED', value: false },
      }),
    ).toEqual([{ key: 'last_national_rental_contract_date', state: 'NOT_APPLICABLE' }]);
  });

  it('앞 질문을 아니요로 바꾸면 답이 있던 뒤 칸을 해당 없음으로 보낸다', () => {
    expect(
      build({
        ...before,
        is_sme_worker: { key: 'is_sme_worker', state: 'ANSWERED', value: false },
        sme_employment_months: { key: 'sme_employment_months', state: 'ANSWERED', value: 12 },
      }).map((input) => input.key),
    ).toEqual(['is_sme_worker', 'sme_employment_months']);
  });
});
