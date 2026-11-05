// 개발용 「추가 질문 전체」 시나리오의 질문. mockCatalog.json은 Figma 섹션 `1133:3611` 프레임의 문구를 옮긴 것이다.
// 입력 형식·칸 이름·응답 모양은 API 문서 A22를 따르고, 칸 이름(fieldKey)만 질문 코드로 대신한다.

import catalog from './mockCatalog.json';
import type {
  AdditionalQuestion,
  HouseholdMember,
  QuestionField,
  QuestionFlow,
  QuestionInputType,
  QuestionList,
  QuestionOption,
  QuestionPurpose,
  QuestionSubject,
  QuestionTarget,
  SaveScope,
} from './types';

interface CatalogEntry {
  code: string;
  label: string;
  title: string;
  reason: string;
  target: string;
  saveScope: string;
  allowUnknown: boolean;
  checkGuide: string | null;
  inputType: string;
  unit: string | null;
  options: { code: string; label: string; answerState: string; exclusive: boolean }[];
  quickValues: { label: string; value: number }[];
  gate: { dependents: string[]; opensOn: (boolean | string)[] } | null;
  gateOf: string | null;
  /** 따로 사는 가족에게 한 분씩 물을 때의 제목. `{부모}`·`{세대원}` 자리에 이름이 들어간다 */
  separateTitle?: string;
}

export interface CatalogState {
  trackIds: string[];
  children: QuestionSubject[];
  /** Q19-1에서 입양이라고 답한 자녀. Q19-2는 이 자녀만 묻는다 */
  adoptedChildIds: string[];
  members: HouseholdMember[];
}

const ENTRIES = catalog as CatalogEntry[];
const PERSON_QUESTION_CODES = ['Q22-1', 'Q22-2', 'Q22-3p', 'Q22-3', 'Q22-4'];
const MEMBER_QUESTION_CODES = ['Q22-8', 'Q22-9', 'Q22-10p', 'Q22-10'];
// 온보딩 `household_member_owns_house`와 같은 질문이라 따로 사는 가족에게만 묻는다.
const SEPARATE_ONLY_QUESTION_CODE = 'Q22-11';
const SELF: QuestionSubject = { subjectId: 'SELF', relation: 'SELF', label: '본인', child: null };
const SPOUSE: QuestionSubject = {
  subjectId: 'SPOUSE',
  relation: 'SPOUSE',
  label: '배우자',
  child: null,
};
// 같은 등본 부모는 몇 분이든 질문 한 건이다. ID는 초안이고 -456에서 확정한다.
const PARENTS_TOGETHER: QuestionSubject = {
  subjectId: 'parents-together',
  relation: 'PARENT',
  label: '같이 사는 부모님',
  child: null,
};
// 같은 등본 세대원(부모 제외)도 몇 분이든 질문 한 건이다.
const MEMBERS_TOGETHER: QuestionSubject = {
  subjectId: 'members-together',
  relation: 'HOUSEHOLD_MEMBER',
  label: '같이 사는 다른 세대원',
  child: null,
};
const SEPARATE_PARENT_REASON = '따로 사는 부모님은 한 분씩 물어요.';
const SEPARATE_MEMBER_REASON = '따로 사는 가족은 한 분씩 물어요.';
const PERIOD_LIST: QuestionList = {
  kind: 'PERIOD',
  itemFields: [
    { fieldKey: 'start_date', label: '시작일', inputType: 'DATE' },
    { fieldKey: 'end_date', label: '종료일', inputType: 'DATE' },
  ],
  items: [],
};

function createField(fieldKey: string, overrides: Partial<QuestionField> = {}): QuestionField {
  return {
    fieldKey,
    label: null,
    unit: null,
    placeholder: null,
    regionLevel: null,
    options: [],
    quickValues: [],
    ...overrides,
  };
}

function listFields(entry: CatalogEntry): QuestionField[] {
  if (entry.inputType === 'REGION') {
    return [
      createField(`${entry.code}_sido`, { label: '시·도', regionLevel: 'SIDO' }),
      createField(`${entry.code}_sigungu`, { label: '시·군·구', regionLevel: 'SIGUNGU' }),
    ];
  }
  return [
    createField(entry.code, {
      unit: entry.unit,
      options: entry.options as QuestionOption[],
      quickValues: entry.quickValues,
    }),
  ];
}

function getFlow(entry: CatalogEntry, suffix: string): QuestionFlow | null {
  if (entry.gate) {
    return {
      role: 'GATE',
      opensOn: entry.gate.opensOn,
      dependentQuestionIds: entry.gate.dependents.map((code) => `${code}${suffix}`),
    };
  }
  return entry.gateOf ? { role: 'DEPENDENT', gateQuestionId: `${entry.gateOf}${suffix}` } : null;
}

function listSubjects(entry: CatalogEntry, state: CatalogState): QuestionSubject[] {
  if (entry.code === 'Q19-2') {
    return state.children.filter((child) => state.adoptedChildIds.includes(child.subjectId));
  }
  if (entry.target === 'CHILD') {
    return state.children;
  }
  return entry.target === 'SPOUSE' ? [SPOUSE] : [SELF];
}

function getList(entry: CatalogEntry, state: CatalogState): QuestionList | null {
  if (entry.code === 'Q05-1') {
    return { kind: 'HOUSEHOLD_MEMBER', itemFields: null, items: state.members };
  }
  return entry.code === 'Q21-6' ? PERIOD_LIST : null;
}

function createQuestion(
  entry: CatalogEntry,
  order: number,
  state: CatalogState,
  person: QuestionSubject | null,
): AdditionalQuestion {
  const suffix = person ? `:${person.subjectId}` : '';
  const isSeparate = person !== null && person !== PARENTS_TOGETHER && person !== MEMBERS_TOGETHER;
  const separateReason =
    person?.relation === 'PARENT' ? SEPARATE_PARENT_REASON : SEPARATE_MEMBER_REASON;
  return {
    questionId: `${entry.code}${suffix}`,
    questionCode: entry.code,
    label: entry.label,
    title:
      isSeparate && entry.separateTitle
        ? entry.separateTitle.replace(/\{(부모|세대원)\}/, person.label)
        : entry.title,
    reason: isSeparate ? separateReason : entry.reason,
    termHelp: null,
    purpose: 'ELIGIBILITY' as QuestionPurpose,
    order,
    applyTrackIds: state.trackIds,
    target: entry.target as QuestionTarget,
    saveScope: entry.saveScope as SaveScope,
    allowUnknown: entry.allowUnknown,
    checkGuide: entry.checkGuide ? { text: entry.checkGuide, url: null } : null,
    inputType: entry.inputType as QuestionInputType,
    fields: listFields(entry),
    subjects: person ? [person] : listSubjects(entry, state),
    list: getList(entry, state),
    flow: getFlow(entry, suffix),
    currentAnswers: [],
  };
}

/** `+ 따로 사는 가족 추가`로 더한 가족. 이 가족만 한 분씩 묻는다. */
function listSeparateMembers(state: CatalogState, isParent: boolean): QuestionSubject[] {
  return state.members
    .filter((member) => member.origin === 'MANUAL' && (member.relation === 'PARENT') === isParent)
    .map((member) => ({
      subjectId: member.memberId,
      relation: member.relation,
      label: member.label,
      child: null,
    }));
}

/** 카탈로그 전체. 사람별 질문은 사람마다 한 건이고, 뒤 질문도 들어 있다. */
export function listCatalogQuestions(state: CatalogState): AdditionalQuestion[] {
  return ENTRIES.flatMap((entry, index) => {
    if (PERSON_QUESTION_CODES.includes(entry.code)) {
      return [PARENTS_TOGETHER, ...listSeparateMembers(state, true)].map((person) =>
        createQuestion(entry, index, state, person),
      );
    }
    if (MEMBER_QUESTION_CODES.includes(entry.code)) {
      return [MEMBERS_TOGETHER, ...listSeparateMembers(state, false)].map((person) =>
        createQuestion(entry, index, state, person),
      );
    }
    if (entry.code === SEPARATE_ONLY_QUESTION_CODE) {
      return listSeparateMembers(state, false).map((person) =>
        createQuestion(entry, index, state, person),
      );
    }
    return [createQuestion(entry, index, state, null)];
  });
}

/** 개발용 칩에 쓰는 묶음 이름. Q01~Q23 중 v1에 있는 묶음이다. */
export function listCatalogGroups(): string[] {
  return [...new Set(ENTRIES.map((entry) => entry.code.split('-')[0]))];
}
