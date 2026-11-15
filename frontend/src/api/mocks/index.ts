// mock 모드에서 쓰는 경로별 응답. 백엔드 응답의 `data` 부분만 둔다(껍데기는 client가 씌운다).
// 새 엔드포인트를 mock으로 쓰려면 JSON 파일(또는 응답을 만드는 함수)을 두고 아래 표에 한 줄 더한다.
// api에서 features를 import하는 곳은 이 파일뿐이다. client.ts가 mock 모드 빌드에서만 불러온다(S15P31A303-728).
/* eslint-disable import/no-restricted-paths */

import {
  applyMockAnswersToAssessment,
  findMockComplexes,
  findMockConditions,
  findMockDepositConversion,
  findMockFileAccess,
  findMockFloorPlans,
  findMockNoticeFiles,
  findMockRanking,
  findMockRecruitUnits,
  findMockRentConditions,
  findMockSchedule,
  findMockSummary,
  mockAssessmentScenarios,
  saveMockDirectCheck,
} from '@/features/noticeDetail/mocks';
import type { MyTrackRequest } from '@/features/noticeDetail/types';
import {
  createMockPlace,
  deleteMockPlace,
  findMockCommute,
  listMockPlaces,
  searchMockPlaces,
  updateMockPlace,
} from '@/features/commute/mocks';
import type { CommuteOrigin, PlaceSaveRequest } from '@/features/commute/types';
import {
  cancelMockSubmission,
  changeMockApplicationStatus,
  deleteMockHousingApplication,
  findMockHousingApplicationDetail,
  findMockHousingApplications,
  findMockLinkedNotice,
  findMockNextTasks,
  recordMockSubmission,
} from '@/features/housingApplication/mocks';
import type { ApplicationScope, StatusChangeRequest } from '@/features/housingApplication/types';
import {
  findMockApplicationDocuments,
  findMockDocumentDetail,
  findMockDocumentProgress,
  saveMockDocumentCheck,
  type MockApplicationState,
} from '@/features/documentCheck/mocks';
import type { DocumentCheckRequest, DocumentStage } from '@/features/documentCheck/types';
import {
  clearMockSavedHouse,
  likeMockHouse,
  listMockHouseLikes,
  listMockSavedHouses,
  saveMockHouse,
  unlikeMockHouse,
} from '@/features/houseLike/mocks';
import {
  findMockStatusConfirmations,
  hideMockStatusConfirmation,
} from '@/features/statusConfirmation/mocks';
import {
  DEFAULT_MOCK_SCENARIO,
  findMockHomeSchedules,
  findMockPreparationSchedules,
  mockNoticeCounts,
  mockScenarios as mockHomeScenarios,
} from '@/features/home/mocks';
import {
  countMockNotices,
  findMockBookmarkedNoticeList,
  findMockNoticeList,
  isMockNoticeBookmarked,
  setMockNoticeBookmark,
} from '@/features/notice/mocks';
import {
  DEFAULT_MOCK_LOGIN_SCENARIO,
  findMockLoginIdAvailability,
  isMockLoginScenarioKey,
  mockLoginScenarios,
  mockTokens,
  signupMockWithPassword,
} from '@/features/auth/mocks';
import type { KakaoLoginRequest, PasswordSignupRequest } from '@/features/auth/types';
import {
  addMockChild,
  addMockHouseholdMember,
  deleteMockHouseholdMember,
  findMockAdditionalQuestions,
  saveMockAnswer,
  updateMockHouseholdMember,
} from '@/features/additionalQuestions/mocks';
import type {
  ChildAddRequest,
  HouseholdMemberRequest,
  SaveAnswerRequest,
} from '@/features/additionalQuestions/types';
import {
  findMockApplicationForm,
  mockRecordCreated,
  searchMockApplicationNotices,
} from '@/features/housingApplicationForm/mocks';
import { findMockEvidenceFileAccess, findMockEvidences } from '@/features/evidence/mocks';
import {
  findMockApplicationNotices,
  findMockNoticeNotices,
} from '@/features/multipleApplication/mocks';
import {
  completeMockOnboarding,
  getMockProfile,
  saveMockOnboardingStep,
} from '@/features/onboarding/mocks';
import type { OnboardingStepRequest } from '@/features/onboarding/profileMapping';
import {
  getMockNotificationPreferences,
  replaceMockNotificationPreferences,
} from '@/features/notification/mocks';
import type { NotificationPreferencesRequest } from '@/features/notification/types';
import { saveMockProfileSection } from '@/features/profile/mocks';
import type { SaveProfileSectionRequest } from '@/features/profile/types';
import type { EvidenceSubjectType } from '@/features/evidence/types';

import type { ApiQuery } from '../client';

import selectionMethods from './selection-methods.json';

type MockResponder = (params: Record<string, string>, body: unknown, query: ApiQuery) => unknown;

interface MockRoute {
  method: string;
  /** `:이름` 자리는 아무 값이나 받는다. 예: /notices/:noticeId/selection-methods */
  pattern: string;
  /**
   * 응답. 경로 값·요청 본문·쿼리마다 응답이 다르면 그 값을 받아 응답을 만드는 함수로 둔다.
   * 함수는 Promise를 돌려주거나 `ApiError`를 던져 실패를 흉내 낼 수 있다.
   */
  data: unknown | MockResponder;
}

// 공고 상세 A1~A4·A6과 A9·A10·A14~A17은 화면 목 데이터(features/noticeDetail/mocks.ts)를 그대로 쓴다.
// `:이름` 자리가 앞의 고정 경로(/notices/count 등)를 가리지 않도록 고정 경로를 먼저 둔다.
const MOCK_ROUTES: MockRoute[] = [
  // 인증. mock 모드에서는 카카오 화면을 열지 않고 인가 코드 자리에 목 시나리오 이름을 보낸다(features/auth/mocks.ts).
  {
    method: 'GET',
    pattern: '/auth/kakao/authorize-url',
    data: { url: 'https://kauth.kakao.com/oauth/authorize?response_type=code' },
  },
  {
    method: 'POST',
    pattern: '/auth/kakao/login',
    data: (_params: Record<string, string>, body: unknown) => {
      const { authorizationCode } = body as KakaoLoginRequest;
      const scenario = isMockLoginScenarioKey(authorizationCode)
        ? authorizationCode
        : DEFAULT_MOCK_LOGIN_SCENARIO;
      return mockLoginScenarios[scenario].response;
    },
  },
  { method: 'POST', pattern: '/auth/login', data: mockLoginScenarios.member.response },
  { method: 'POST', pattern: '/auth/signup', data: mockTokens },
  // 아이디 가입·중복 확인(-467, BE -470). qx001·qx15은 이미 쓰는 아이디로 응답한다.
  {
    method: 'POST',
    pattern: '/auth/register',
    data: (_params: Record<string, string>, body: unknown) =>
      signupMockWithPassword(body as PasswordSignupRequest),
  },
  {
    method: 'GET',
    pattern: '/auth/login-id/available',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockLoginIdAvailability(getQueryText(query, 'loginId') ?? ''),
  },
  { method: 'POST', pattern: '/auth/token/refresh', data: mockTokens },
  // 로그아웃은 응답에 data가 없다. undefined는 "mock 없음"이라 null로 둔다.
  { method: 'POST', pattern: '/auth/logout', data: null },
  // 온보딩 U1~U3(features/onboarding/mocks.ts). 앱이 켜져 있는 동안 메모리에 저장한다.
  {
    method: 'PUT',
    pattern: '/members/me/onboarding/steps/:step',
    data: ({ step }: Record<string, string>, body: unknown) =>
      saveMockOnboardingStep(Number(step), body as OnboardingStepRequest),
  },
  {
    method: 'POST',
    pattern: '/members/me/onboarding/complete',
    data: () => completeMockOnboarding(),
  },
  { method: 'GET', pattern: '/members/me/profile', data: () => getMockProfile() },
  // 내 정보 영역 저장(features/profile/mocks.ts). -244 계약 전 가정 경로다.
  {
    method: 'PUT',
    pattern: '/members/me/profile/steps/:step',
    data: ({ step }: Record<string, string>, body: unknown) =>
      saveMockProfileSection(Number(step), body as SaveProfileSectionRequest),
  },
  // 신청 기록 등록 B2·B8~B11(features/housingApplicationForm/mocks.ts). 기록은 저장하지 않는다.
  {
    method: 'GET',
    pattern: '/me/housing-applications/notice-search',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      searchMockApplicationNotices(getQueryText(query, 'q') ?? ''),
  },
  {
    method: 'GET',
    pattern: '/me/notices/:noticeId/housing-application-form',
    data: ({ noticeId }: Record<string, string>) => findMockApplicationForm(noticeId),
  },
  // 신청 관리 목록 B2(features/housingApplication/mocks.ts). 등록 화면의 중복 확인도 같은 진행 중 목록을 본다.
  {
    method: 'GET',
    pattern: '/me/housing-applications',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockHousingApplications(toApplicationScope(getQueryText(query, 'scope'))),
  },
  // 07-5 지난 일정 확인 건 B18·B19(features/statusConfirmation/mocks.ts). B18은 B3 경로보다 먼저 둔다.
  {
    method: 'GET',
    pattern: '/me/housing-applications/status-confirmations',
    data: () => findMockStatusConfirmations(),
  },
  {
    method: 'PUT',
    pattern: '/me/housing-applications/:applicationId/status-confirmations/hidden',
    data: ({ applicationId }: Record<string, string>, body: unknown) =>
      hideMockStatusConfirmation(
        applicationId,
        body as Parameters<typeof hideMockStatusConfirmation>[1],
      ),
  },
  // 중복신청 안내 B15·B14(features/multipleApplication/mocks.ts). B15는 B3 경로보다 먼저 둔다.
  {
    method: 'GET',
    pattern: '/me/housing-applications/multiple-application-notices',
    data: () => findMockApplicationNotices(),
  },
  {
    method: 'GET',
    pattern: '/me/notices/:noticeId/multiple-application-notices',
    data: ({ noticeId }: Record<string, string>) => findMockNoticeNotices(noticeId),
  },
  // 신청 상세 B3·B17과 상태 변경·제출 기록 B4~B6. 목록과 같은 mock 저장소를 고친다.
  {
    method: 'GET',
    pattern: '/me/housing-applications/:applicationId',
    data: ({ applicationId }: Record<string, string>) =>
      findMockHousingApplicationDetail(applicationId),
  },
  {
    method: 'DELETE',
    pattern: '/me/housing-applications/:applicationId',
    data: ({ applicationId }: Record<string, string>) =>
      deleteMockHousingApplication(applicationId),
  },
  {
    method: 'GET',
    pattern: '/me/housing-applications/:applicationId/next-tasks',
    data: ({ applicationId }: Record<string, string>) => findMockNextTasks(applicationId),
  },
  // 서류 체크 B16·B20·B21·B22(features/documentCheck/mocks.ts). 상세(B21)를 목록(B20)보다 먼저 둔다.
  {
    method: 'GET',
    pattern: '/me/housing-applications/:applicationId/documents/:requirementId',
    data: ({ applicationId, requirementId }: Record<string, string>) =>
      findMockDocumentDetail(applicationId, requirementId),
  },
  {
    method: 'GET',
    pattern: '/me/housing-applications/:applicationId/documents',
    data: ({ applicationId }: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockApplicationDocuments(
        applicationId,
        findMockApplicationState(applicationId),
        (getQueryText(query, 'stage') as DocumentStage | null) ?? null,
      ),
  },
  {
    method: 'PUT',
    pattern: '/me/housing-applications/:applicationId/document-checks',
    data: ({ applicationId }: Record<string, string>, body: unknown) =>
      saveMockDocumentCheck(applicationId, body as DocumentCheckRequest),
  },
  {
    method: 'GET',
    pattern: '/me/housing-applications/:applicationId/document-progress',
    data: ({ applicationId }: Record<string, string>) =>
      findMockDocumentProgress(applicationId, findMockApplicationState(applicationId)),
  },
  {
    method: 'PUT',
    pattern: '/me/housing-applications/:applicationId/status',
    data: ({ applicationId }: Record<string, string>, body: unknown) =>
      changeMockApplicationStatus(applicationId, body as StatusChangeRequest),
  },
  {
    method: 'PUT',
    pattern: '/me/housing-applications/:applicationId/submissions/:stage',
    data: ({ applicationId }: Record<string, string>) => recordMockSubmission(applicationId),
  },
  {
    method: 'DELETE',
    pattern: '/me/housing-applications/:applicationId/submissions/:stage',
    data: ({ applicationId }: Record<string, string>) => cancelMockSubmission(applicationId),
  },
  { method: 'POST', pattern: '/me/housing-applications', data: mockRecordCreated },
  { method: 'POST', pattern: '/me/housing-applications/manual', data: mockRecordCreated },
  // 추가 질문 A22~A27(features/additionalQuestions/mocks.ts). 앱이 켜져 있는 동안 메모리에 저장한다.
  {
    method: 'GET',
    pattern: '/me/notices/:noticeId/additional-questions',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockAdditionalQuestions(query),
  },
  {
    method: 'PUT',
    pattern: '/me/notices/:noticeId/additional-questions/:questionId/answer',
    data: ({ questionId }: Record<string, string>, body: unknown) =>
      saveMockAnswer(questionId, body as SaveAnswerRequest),
  },
  {
    method: 'POST',
    pattern: '/me/household-members',
    data: (_params: Record<string, string>, body: unknown) =>
      addMockHouseholdMember(body as HouseholdMemberRequest),
  },
  {
    method: 'PUT',
    pattern: '/me/household-members/:memberId',
    data: ({ memberId }: Record<string, string>, body: unknown) =>
      updateMockHouseholdMember(memberId, body as HouseholdMemberRequest),
  },
  {
    method: 'DELETE',
    pattern: '/me/household-members/:memberId',
    data: ({ memberId }: Record<string, string>) => deleteMockHouseholdMember(memberId),
  },
  {
    method: 'POST',
    pattern: '/me/children',
    data: (_params: Record<string, string>, body: unknown) => addMockChild(body as ChildAddRequest),
  },
  // 홈 A20~A22. 내 공고는 기본 시나리오로 답한다(다른 시나리오는 화면의 개발용 칩이 바로 쓴다).
  { method: 'GET', pattern: '/me/home/notice-counts', data: mockNoticeCounts },
  {
    method: 'GET',
    pattern: '/me/home/schedules',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockHomeSchedules(query),
  },
  // 일정 탭 -254. 내 신청 공고 일정만 홈 A21 mock과 같은 일정으로 준다.
  {
    method: 'GET',
    pattern: '/me/preparation/schedules',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockPreparationSchedules(query),
  },
  {
    method: 'GET',
    pattern: '/me/home/applications',
    data: mockHomeScenarios[DEFAULT_MOCK_SCENARIO].response,
  },
  // 공고 목록 A11·A13은 목록 목 데이터(features/notice/mocks.ts)를 쿼리대로 거른다.
  {
    method: 'GET',
    pattern: '/notices',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockNoticeList(query),
  },
  {
    method: 'GET',
    pattern: '/notices/count',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      countMockNotices(query),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId',
    // 신청 관리 mock 기록이 연결한 공고면 이름·유형을 그 기록에 맞춘다.
    data: ({ noticeId }: Record<string, string>) => ({
      ...findMockSummary(noticeId),
      ...findMockLinkedNotice(noticeId),
      bookmarked: isMockNoticeBookmarked(noticeId),
    }),
  },
  // 스크랩한 공고만 보기(-797). 쿼리는 A11과 같고 정렬만 최근 담은 순이다.
  {
    method: 'GET',
    pattern: '/me/notice-bookmarks',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockBookmarkedNoticeList(query),
  },
  // 공고 스크랩(-778, BE -738). 목록·상세의 bookmarked가 같은 기억을 쓴다.
  {
    method: 'PUT',
    pattern: '/me/notices/:noticeId/bookmark',
    data: ({ noticeId }: Record<string, string>) => setMockNoticeBookmark(noticeId, true),
  },
  {
    method: 'DELETE',
    pattern: '/me/notices/:noticeId/bookmark',
    data: ({ noticeId }: Record<string, string>) => setMockNoticeBookmark(noticeId, false),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId/recruit-units',
    data: ({ noticeId }: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockRecruitUnits(noticeId, getQueryText(query, 'trackId')),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId/complexes',
    data: ({ noticeId }: Record<string, string>) => findMockComplexes(noticeId),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId/floor-plans',
    data: ({ noticeId }: Record<string, string>) => findMockFloorPlans(noticeId),
  },
  // 공고별 찜 F1~F3(-593, features/houseLike/mocks.ts). 앱이 켜져 있는 동안 메모리에 저장한다.
  {
    method: 'GET',
    pattern: '/me/notices/:noticeId/house-likes',
    data: ({ noticeId }: Record<string, string>, _body: unknown, query: ApiQuery) =>
      listMockHouseLikes(noticeId, getQueryText(query, 'trackId')),
  },
  {
    method: 'PUT',
    pattern: '/me/notices/:noticeId/house-likes/:recruitUnitId/:houseType',
    data: (
      { noticeId, recruitUnitId, houseType }: Record<string, string>,
      _body: unknown,
      query: ApiQuery,
    ) => likeMockHouse(noticeId, recruitUnitId, houseType, getQueryText(query, 'trackId')),
  },
  {
    method: 'DELETE',
    pattern: '/me/notices/:noticeId/house-likes/:recruitUnitId/:houseType',
    data: (
      { noticeId, recruitUnitId, houseType }: Record<string, string>,
      _body: unknown,
      query: ApiQuery,
    ) => unlikeMockHouse(noticeId, recruitUnitId, houseType, getQueryText(query, 'trackId')),
  },
  // 저장한 주택 F4~F6(-594, features/houseLike/mocks.ts). 공고마다 하나를 메모리에 둔다.
  {
    method: 'PUT',
    pattern: '/me/notices/:noticeId/saved-house/:recruitUnitId/:houseType',
    data: ({ noticeId, recruitUnitId, houseType }: Record<string, string>) =>
      saveMockHouse(noticeId, recruitUnitId, houseType),
  },
  {
    method: 'DELETE',
    pattern: '/me/notices/:noticeId/saved-house',
    data: ({ noticeId }: Record<string, string>) => clearMockSavedHouse(noticeId),
  },
  { method: 'GET', pattern: '/me/saved-houses', data: () => listMockSavedHouses() },
  // 내 장소 U6~U10·출퇴근 경로 A29(-627, features/commute/mocks.ts). 고정 경로 search를 :placeId보다 먼저 둔다.
  {
    method: 'GET',
    pattern: '/me/places/search',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      searchMockPlaces(getQueryText(query, 'query') ?? ''),
  },
  { method: 'GET', pattern: '/me/places', data: () => listMockPlaces() },
  {
    method: 'POST',
    pattern: '/me/places',
    data: (_params: Record<string, string>, body: unknown) =>
      createMockPlace(body as PlaceSaveRequest),
  },
  {
    method: 'PUT',
    pattern: '/me/places/:placeId',
    data: ({ placeId }: Record<string, string>, body: unknown) =>
      updateMockPlace(placeId, body as PlaceSaveRequest),
  },
  {
    method: 'DELETE',
    pattern: '/me/places/:placeId',
    data: ({ placeId }: Record<string, string>) => deleteMockPlace(placeId),
  },
  {
    method: 'POST',
    pattern: '/me/commutes',
    data: (_params: Record<string, string>, body: unknown) =>
      findMockCommute(body as { placeId: string; origins: CommuteOrigin[] }),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId/rent-conditions',
    data: ({ noticeId }: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockRentConditions(
        noticeId,
        getQueryText(query, 'recruitUnitId'),
        getQueryText(query, 'trackId'),
      ),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId/rent-conditions/:rentConditionId/conversion',
    data: ({ rentConditionId }: Record<string, string>) =>
      findMockDepositConversion(rentConditionId),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId/files',
    data: ({ noticeId }: Record<string, string>) => findMockNoticeFiles(noticeId),
  },
  {
    method: 'GET',
    pattern: '/files/:fileId/access',
    // 공고문 PDF·근거 전용 파일은 근거 mock이, 나머지 첨부는 공고 정보 mock이 답한다.
    data: async ({ fileId }: Record<string, string>) =>
      (await findMockEvidenceFileAccess(fileId)) ?? findMockFileAccess(fileId),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId/schedule',
    data: ({ noticeId }: Record<string, string>) => findMockSchedule(noticeId),
  },
  { method: 'GET', pattern: '/notices/:noticeId/selection-methods', data: selectionMethods },
  {
    method: 'GET',
    pattern: '/me/notices/:noticeId/assessment',
    data: () => applyMockAnswersToAssessment(mockAssessmentScenarios.ready.analysis),
  },
  {
    method: 'POST',
    pattern: '/me/notices/:noticeId/assessment',
    data: () => applyMockAnswersToAssessment(mockAssessmentScenarios.ready.analysis),
  },
  {
    method: 'GET',
    pattern: '/me/assessments/:assessmentId/conditions',
    data: ({ assessmentId }: Record<string, string>) => findMockConditions(assessmentId, 'ready'),
  },
  {
    method: 'GET',
    pattern: '/me/assessments/:assessmentId/ranking',
    data: ({ assessmentId }: Record<string, string>) => findMockRanking(assessmentId, 'ready'),
  },
  // 직접 확인 줄 「해당 없음」 체크 A31·A32(-485). 앱이 켜져 있는 동안 메모리에 저장한다.
  {
    method: 'PUT',
    pattern: '/me/assessments/:assessmentId/direct-checks/:conditionId',
    data: ({ conditionId }: Record<string, string>) => saveMockDirectCheck(conditionId, true),
  },
  {
    method: 'DELETE',
    pattern: '/me/assessments/:assessmentId/direct-checks/:conditionId',
    data: ({ conditionId }: Record<string, string>) => saveMockDirectCheck(conditionId, false),
  },
  {
    method: 'PUT',
    pattern: '/me/notices/:noticeId/my-track',
    data: (_params: Record<string, string>, body: unknown) => ({
      trackId: (body as MyTrackRequest).trackId,
      isMyTrack: true,
    }),
  },
  // 알림 설정(FUT-01, features/notification/mocks.ts). 저장한 값을 다음 조회에 돌려준다.
  {
    method: 'GET',
    pattern: '/me/notification-preferences',
    data: () => getMockNotificationPreferences(),
  },
  {
    method: 'PUT',
    pattern: '/me/notification-preferences',
    data: (_params: Record<string, string>, body: unknown) =>
      replaceMockNotificationPreferences(body as NotificationPreferencesRequest),
  },
  // 푸시 기기 등록(-558). 응답에 data가 없어 빈 값만 돌려준다.
  {
    method: 'PUT',
    pattern: '/me/push-devices/:installationId',
    data: {},
  },
  // 근거 A7·A8·A9는 근거 목 데이터(features/evidence/mocks.ts)를 쓴다. 대상마다 근거 모양·실패가 다르다.
  {
    method: 'GET',
    pattern: '/me/assessments/:assessmentId/evidences',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockEvidences(query.subjectType as EvidenceSubjectType, query.subjectId as string),
  },
  {
    method: 'GET',
    pattern: '/notices/:noticeId/evidences',
    data: (_params: Record<string, string>, _body: unknown, query: ApiQuery) =>
      findMockEvidences(query.subjectType as EvidenceSubjectType, query.subjectId as string),
  },
];

/** 쿼리의 문자열 값. 없으면 null */
/** B2 `scope` 쿼리. 모르는 값이면 전체로 본다. */
/**
 * 서류 mock이 지금 단계를 정하도록 신청 관리 mock(B3)의 상태·절차를 꺼낸다(-212).
 * 기능끼리 import하지 않게 이 표에서 잇는다. 기록이 없거나 불러오기 실패 시나리오면 null(기본 단계).
 */
function findMockApplicationState(applicationId: string): MockApplicationState | null {
  try {
    const { status, statusFlow } = findMockHousingApplicationDetail(applicationId);
    return { status, statusFlow };
  } catch {
    return null;
  }
}

function toApplicationScope(value: string | null): ApplicationScope | null {
  return value === 'ACTIVE' || value === 'CLOSED' ? value : null;
}

function getQueryText(query: ApiQuery, name: string): string | null {
  const value = query[name];
  return typeof value === 'string' ? value : null;
}

/** 경로에 맞는 mock 응답. 없으면 undefined. */
export function findMockResponse(
  method: string,
  path: string,
  body?: unknown,
  query: ApiQuery = {},
): unknown {
  const pathParts = path.split('?')[0].split('/');
  const route = MOCK_ROUTES.find((candidate) => {
    const patternParts = candidate.pattern.split('/');
    return (
      candidate.method === method &&
      patternParts.length === pathParts.length &&
      patternParts.every((part, index) => part.startsWith(':') || part === pathParts[index])
    );
  });
  if (!route) {
    return undefined;
  }
  if (typeof route.data !== 'function') {
    return route.data;
  }
  const params: Record<string, string> = {};
  route.pattern.split('/').forEach((part, index) => {
    if (part.startsWith(':')) {
      params[part.slice(1)] = decodeURIComponent(pathParts[index]);
    }
  });
  return (route.data as MockResponder)(params, body, query);
}
