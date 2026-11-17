package com.oinkoink.global.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 실제 웹 서버에서 명세·Swagger 리소스와 문서에 표시한 업무 API의 응답을 확인한다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {"management.server.port=0", "springdoc.api-docs.enabled=true", "springdoc.swagger-ui.enabled=true"})
@Import(TestcontainersConfiguration.class)
class OpenApiDocumentationTest {

    @Value("${local.server.port}")
    private int port;

    private final JsonMapper mapper = JsonMapper.builder().build();

    @Test
    void generatedDocumentDescribesPublicApiContract() throws Exception {
        HttpResponse<String> response = getResponse("/v3/api-docs");
        assertThat(response.statusCode()).isEqualTo(200);
        JsonNode document = mapper.readTree(response.body());
        assertThat(document.path("servers").path(0).path("url").asString()).isEqualTo("/");
        JsonNode paths = document.path("paths");
        // 직접 입력 등록은 200 없이 201로 문서에 나온다. 상태 코드를 ResponseEntity로 지정하므로 계약에 201을 적어 두었다(-436)
        JsonNode manualResponses = paths.path("/api/me/housing-applications/manual").path("post").path("responses");
        assertThat(manualResponses.propertyNames()).contains("201").doesNotContain("200");
        // 직접 추가 할 일 경로 3개(-379)는 -635에서 지웠다
        assertThat(paths.has("/api/me/custom-tasks")).isFalse();
        // HTTP 메서드가 달라도 같은 URL은 하나의 경로로 센다.
        assertThat(paths.size()).isEqualTo(75);
        assertOptionalParameters(paths, "/api/me/housing-applications", "get", "scope", "noticeId");
        assertOptionalParameters(paths, "/api/me/preparation/schedules", "get", "month", "date");
        assertOptionalParameters(paths, "/api/me/home/schedules", "get", "region");
        assertOptionalParameters(paths, "/api/me/housing-applications/{applicationId}/documents", "get", "stage");
        assertOptionalParameters(paths, "/api/me/notices/{noticeId}/additional-questions", "get", "questionIds");
        assertOptionalParameters(paths, "/api/me/assessments/{assessmentId}/evidences", "get", "subjectType",
            "subjectId");
        assertOptionalParameters(paths, "/api/notices/{noticeId}/evidences", "get", "subjectType", "subjectId");
        assertOptionalParameters(paths, "/api/notices/{noticeId}/recruit-units", "get", "trackId");
        assertOptionalParameters(paths, "/api/notices/{noticeId}/schedule", "get", "trackId");
        assertOptionalParameters(paths, "/api/notices/{noticeId}/rent-conditions", "get", "recruitUnitId", "trackId");
        assertOptionalParameters(paths, "/api/me/notices/{noticeId}/house-likes", "get", "trackId");
        String houseLikePath = "/api/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}";
        assertOptionalParameters(paths, houseLikePath, "put", "trackId");
        assertOptionalParameters(paths, houseLikePath, "delete", "trackId");
        assertThat(paths.path("/api/me/home/schedules").path("get").path("tags").toString()).isEqualTo("[\"홈\"]");
        assertThat(paths.path("/api/me/home/applications").path("get").path("tags").toString()).isEqualTo("[\"홈\"]");
        assertThat(paths.path("/api/me/preparation/schedules").path("get").path("tags").toString())
            .isEqualTo("[\"일정\"]");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/next-tasks").path("get").path("tags")
            .toString()).isEqualTo("[\"일정\"]");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/document-progress").path("get")
            .path("tags").toString()).isEqualTo("[\"서류\"]");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/document-checks").path("put")
            .path("tags").toString()).isEqualTo("[\"서류\"]");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/documents").path("get")
            .path("tags").toString()).isEqualTo("[\"서류\"]");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/documents/{requirementId}").path("get")
            .path("tags").toString()).isEqualTo("[\"서류\"]");
        assertThat(paths.path("/api/me/notices/{noticeId}/bookmark").has("put")).isTrue();
        assertThat(paths.path("/api/me/notices/{noticeId}/bookmark").has("delete")).isTrue();
        assertThat(paths.path("/api/me/notice-bookmarks").has("get")).isTrue();
        JsonNode directCheck = paths.path("/api/me/assessments/{assessmentId}/direct-checks/{conditionId}");
        assertThat(directCheck.path("put").path("summary").asString())
            .isEqualTo("직접 확인 조건 「해당 없음」 체크(A31)");
        assertThat(directCheck.path("delete").path("summary").asString())
            .isEqualTo("직접 확인 조건 「해당 없음」 체크 풀기(A32)");
        assertThat(directCheck.path("put").path("responses").path("404").toString())
            .contains("ASSESSMENT_RECORD_NOT_FOUND", "SUBJECT_NOT_FOUND");
        assertThat(paths.path("/api/me/notification-preferences").has("get")).isTrue();
        assertThat(paths.path("/api/me/notification-preferences").has("put")).isTrue();
        assertThat(paths.path("/api/me/push-devices/{installationId}").has("put")).isTrue();
        assertThat(paths.path("/api/me/push-devices/{installationId}").has("delete")).isTrue();
        assertThat(paths.path("/api/me/notices/{noticeId}/house-likes").path("get").path("summary").asString())
            .isEqualTo("공고별 찜 목록(F1)");
        assertThat(paths.path("/api/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}").path("put")
            .path("summary").asString()).isEqualTo("찜하기(F2)");
        assertThat(paths.path("/api/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}").path("delete")
            .path("summary").asString()).isEqualTo("찜 풀기(F3)");
        assertThat(paths.path("/api/me/places/search").has("get")).isTrue();
        assertThat(paths.path("/api/me/places").has("get")).isTrue();
        assertThat(paths.path("/api/me/places/{placeId}").has("put")).isTrue();
        assertThat(paths.path("/api/me/commutes").path("post").path("summary").asString())
            .isEqualTo("출퇴근 경로(A29)");
        assertThat(paths.path("/api/me/notices/{noticeId}/saved-house/{recruitUnitId}/{houseType}").path("put")
            .path("summary").asString()).isEqualTo("저장하기(F4)");
        assertThat(paths.path("/api/me/notices/{noticeId}/saved-house").path("delete").path("summary").asString())
            .isEqualTo("저장 취소(F5)");
        assertThat(paths.path("/api/me/saved-houses").path("get").path("summary").asString())
            .isEqualTo("저장한 주택 목록(F6)");
        assertThat(paths.path("/api/auth/kakao/token-login").path("post").path("summary").asString())
            .isEqualTo("카카오 앱 로그인(SDK 액세스 토큰)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/document-progress").path("get")
            .path("summary").asString()).isEqualTo("서류 준비 진행률(B22)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/documents").path("get").path("summary")
            .asString()).isEqualTo("서류 목록(B20)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/documents/{requirementId}").path("get")
            .path("summary").asString()).isEqualTo("서류 발급 기준(B21)");
        assertThat(paths.path("/api/members/me/profile/steps/{step}").path("put").path("summary").asString())
            .isEqualTo("내 정보 단계 수정(CHG)");
        assertThat(paths.path("/api/members/me/profile/steps/{step}/change-preview").path("post").path("summary")
            .asString()).isEqualTo("저장 전 확인(CHG)");
        assertThat(paths.path("/api/me/housing-applications/status-confirmations").path("get").path("summary")
            .asString()).isEqualTo("상태 확인 건 목록(B18)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/status-confirmations/hidden").path("put")
            .path("summary").asString()).isEqualTo("상태 확인 건 숨김(B19)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/next-tasks").path("get")
            .path("summary").asString()).isEqualTo("다음 할 일(B17)");
        assertThat(paths.path("/api/notices/{noticeId}/complexes").path("get").path("summary").asString())
            .isEqualTo("단지 위치·생활환경(A28)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/document-checks").path("put")
            .path("summary").asString()).isEqualTo("서류 체크 저장(B16)");
        assertThat(paths.path("/api/me/housing-applications").path("post").path("summary").asString())
            .isEqualTo("신청 기록 등록 — 공고 연결(B10)");
        assertThat(paths.path("/api/me/housing-applications/manual").path("post").path("summary").asString())
            .isEqualTo("신청 기록 등록 — 직접 입력(B11)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/answers").path("put").path("summary")
            .asString()).isEqualTo("입력 내용 수정 — 공고 연결(B12)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/manual-notice").path("put")
            .path("summary").asString()).isEqualTo("입력 내용 수정 — 직접 입력(B13)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}").path("delete").path("summary")
            .asString()).isEqualTo("앱 기록 삭제(B7)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/status").path("put").path("summary")
            .asString()).isEqualTo("신청 상태 변경(B4)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/submissions/{stage}").has("put"))
            .isTrue();
        assertThat(paths.path("/api/me/housing-applications/{applicationId}/submissions/{stage}").has("delete"))
            .isTrue();
        assertThat(paths.path("/api/me/notices/{noticeId}/additional-questions").path("get").path("summary")
            .asString()).isEqualTo("추가 질문 목록(A22)");
        assertThat(paths.path("/api/me/notices/{noticeId}/additional-questions/{questionId}/answer").has("put"))
            .isTrue();
        assertThat(paths.path("/api/me/household-members").path("post").path("summary").asString())
            .isEqualTo("세대원 추가(A24)");
        assertThat(paths.path("/api/me/household-members/{memberId}").has("put")).isTrue();
        assertThat(paths.path("/api/me/household-members/{memberId}").has("delete")).isTrue();
        assertThat(paths.path("/api/me/children").path("post").path("summary").asString()).isEqualTo("자녀 추가(A27)");
        assertThat(paths.path("/api/me/preparation/schedules").has("get")).isTrue();
        assertThat(paths.path("/api/members/me/onboarding/steps/{step}").path("put").path("summary").asString())
            .isEqualTo("온보딩 단계 저장(U1)");
        assertThat(paths.path("/api/members/me/onboarding/complete").path("post").path("summary").asString())
            .isEqualTo("온보딩 완료(U2)");
        assertThat(paths.path("/api/members/me/profile").path("get").path("summary").asString())
            .isEqualTo("내 프로필(U3)");
        assertThat(paths.path("/api/members/me/profile").path("get").path("parameters").toString())
            .doesNotContain("memberId");
        assertThat(paths.path("/api/me/notices/{noticeId}/housing-application-form").path("get").path("summary")
            .asString())
            .isEqualTo("신청 기록 입력 정보(B9)");
        assertThat(paths.path("/api/me/notices/{noticeId}/multiple-application-notices").path("get").path("summary")
            .asString())
            .isEqualTo("공고 상세 중복신청 안내(B14)");
        assertThat(paths.path("/api/me/housing-applications/multiple-application-notices").path("get").path("summary")
            .asString())
            .isEqualTo("신청 기록 카드 중복신청 안내(B15)");
        String b14Example = paths.path("/api/me/notices/{noticeId}/multiple-application-notices").path("get")
            .path("responses").path("200").path("content").path("application/json").toString();
        String b15Example = paths.path("/api/me/housing-applications/multiple-application-notices").path("get")
            .path("responses").path("200").path("content").path("application/json").toString();
        assertThat(b14Example).contains("RESERVE_FUTURE_MAY_BE_REPLACED", "affectedNoticeId");
        assertThat(b15Example).contains("RESERVE_MAY_BE_REPLACED")
            .doesNotContain("RESERVE_FUTURE_MAY_BE_REPLACED", "affectedNoticeId");
        assertThat(paths.path("/api/me/home/applications").path("get").path("summary").asString())
            .isEqualTo("홈 신청 기록 카드(A22)");
        assertThat(paths.path("/api/me/housing-applications/notice-search").path("get").path("summary").asString())
            .isEqualTo("신청 기록용 공고 검색(B8)");
        assertThat(paths.path("/api/me/housing-applications").path("get").path("summary").asString())
            .isEqualTo("내 신청 목록(B2)");
        assertThat(paths.path("/api/me/housing-applications/{applicationId}").path("get").path("summary")
            .asString()).isEqualTo("신청 상세(B3)");
        for (String path : List.of("/api/me/housing-applications/notice-search", "/api/me/housing-applications",
            "/api/me/housing-applications/{applicationId}", "/api/me/notices/{noticeId}/housing-application-form",
            "/api/me/notices/{noticeId}/multiple-application-notices")) {
            assertThat(paths.path(path).path("get").path("tags").toString()).isEqualTo("[\"신청 기록\"]");
        }
        assertThat(paths.path("/api/me/home/schedules").path("get").path("summary").asString())
            .isEqualTo("홈 공고 일정(A21)");
        assertThat(paths.path("/api/notices/{noticeId}/jeonse-estimate")
            .path("get").path("summary").asString()).isEqualTo("전세임대 예상 금액(A19)");
        assertThat(paths.path("/api/notices/{noticeId}/rent-conditions/{rentConditionId}/conversion")
            .path("get").path("summary").asString()).isEqualTo("보증금 전환 예상 금액(A18)");
        assertThat(paths.path("/api/files/{fileId}/access").path("get").path("summary").asString())
            .isEqualTo("파일 열기(A9)");
        assertThat(paths.path("/api/me/assessments/{assessmentId}/evidences").path("get").path("summary").asString())
            .isEqualTo("내 판정 근거(A7)");
        assertThat(paths.path("/api/notices/{noticeId}/selection-methods").path("get").path("summary").asString())
            .isEqualTo("선정 방식(A5)");
        JsonNode home = paths.path("/api/me/home/notice-counts").path("get");
        assertThat(home.path("summary").asString()).isEqualTo("홈 공고 건수(A20)");
        assertThat(home.path("parameters").toString()).contains("region").doesNotContain("memberId");
        assertThat(document.path("components").path("schemas").path("NoticeStatusCountResponse")
            .path("properties").toString())
            .contains("upcomingCount", "openCount", "closedCount");
        assertThat(home.has("requestBody")).isFalse();
        assertThat(paths.path("/api/notices/{noticeId}/rent-conditions").path("get").path("summary").asString())
            .isEqualTo("임대조건 표(A17)");
        assertThat(paths.path("/api/me/notices/{noticeId}/my-track").path("put").path("summary").asString())
            .isEqualTo("내 신청 구분 지정(A6)");
        assertThat(paths.path("/api/me/assessments/{assessmentId}/ranking").path("get").path("summary").asString())
            .isEqualTo("선택 신청 구분의 순위·가점(A4)");
        assertThat(paths.path("/api/me/assessments/{assessmentId}/conditions").path("get").path("summary").asString())
            .isEqualTo("선택 신청 구분의 조건별 판정(A3)");
        JsonNode assessment = paths.path("/api/me/notices/{noticeId}/assessment");
        assertThat(assessment.path("get").path("summary").asString()).isEqualTo("공고의 내 판정 조회(A1)");
        assertThat(assessment.path("post").path("summary").asString()).isEqualTo("공고의 내 판정 실행(A2)");
        assertThat(assessment.path("get").path("responses").path("404").toString())
            .contains("ASSESSMENT_NOT_FOUND", "NOTICE_NOT_FOUND");
        assertThat(assessment.path("get").path("parameters").toString()).doesNotContain("memberId");
        assertThat(paths.path("/api/notices").path("get").path("parameters").toString())
            .contains("region", "receiptStatus", "regionUnknown", "result", "q", "size")
            .doesNotContain("X-User-Id", "memberId", "includeClosed");
        // 필터 선택지 A12는 -480에서 지웠다
        assertThat(paths.has("/api/notices/filter-options")).isFalse();
        assertThat(paths.has("/api/notices/count")).isTrue();
        assertThat(paths.path("/api/auth/kakao/authorize-url").path("get").path("summary").asString())
            .isEqualTo("카카오 로그인 주소");
        assertThat(paths.path("/api/auth/kakao/login").path("post").path("summary").asString())
            .isEqualTo("카카오 로그인");
        assertThat(paths.path("/api/auth/login").path("post").path("summary").asString())
            .isEqualTo("아이디·비밀번호 로그인");
        assertThat(paths.has("/api/auth/token/refresh")).isTrue();
        assertThat(paths.has("/api/auth/logout")).isTrue();
        assertThat(paths.path("/api/auth/signup").path("post").path("summary").asString()).isEqualTo("회원가입");
        assertThat(paths.path("/api/auth/register").path("post").path("summary").asString())
            .isEqualTo("아이디 회원가입");
        assertThat(paths.path("/api/auth/login-id/available").path("get").path("summary").asString())
            .isEqualTo("아이디 중복확인");
        assertThat(paths.path("/api/members/me/term-agreements").path("get").path("parameters").toString())
            .doesNotContain("memberId");
        // 기존 판정 조회(-176)는 -355에서 지웠다
        assertThat(paths.has("/api/notices/{noticeVersionId}/judgment")).isFalse();
        JsonNode responses = assessment.path("get").path("responses");
        assertThat(responses.path("200").path("content").path("application/json").path("schema").toString())
            .contains("ApiResponseAssessmentResponse");
        assertThat(responses.path("404").toString()).contains("ApiFailure");
        assertThat(responses.path("401").toString()).contains("UNAUTHORIZED");
        JsonNode schemas = document.path("components").path("schemas");
        assertThat(schemas.path("ApiResponseAssessmentResponse").path("properties").path("data").toString())
            .contains("AssessmentResponse");
        assertThat(schemas.path("ApiFailure").path("properties").has("data")).isFalse();
        assertThat(schemas.path("ApiError").path("properties").has("code")).isTrue();
    }

    @Test
    void swaggerUiLoadsResourcesAndSameServerConfiguration() throws Exception {
        HttpResponse<String> entry = getResponse("/swagger-ui.html");
        assertThat(entry.statusCode()).isEqualTo(302);
        assertThat(entry.headers().firstValue("location")).hasValue("/swagger-ui/index.html");
        assertThat(getResponse("/swagger-ui/index.html").body()).contains("swagger-ui.css", "swagger-ui-bundle.js");
        assertThat(getResponse("/swagger-ui/swagger-ui.css").statusCode()).isEqualTo(200);
        assertThat(getResponse("/swagger-ui/swagger-ui-bundle.js").statusCode()).isEqualTo(200);
        JsonNode config = mapper.readTree(getResponse("/v3/api-docs/swagger-config").body());
        assertThat(config.path("url").asString()).isEqualTo("/v3/api-docs");
    }

    @Test
    void documentedApiKeepsErrorEnvelopeWithoutToken() throws Exception {
        // 성공 응답 모양은 NoticeAssessmentControllerTest가 본다. 여기서는 실제 서버의 인증 실패 공통 응답을 본다
        HttpResponse<String> response = getResponse("/api/me/notices/N-M08/assessment");
        assertThat(response.statusCode()).isEqualTo(401);
        JsonNode body = mapper.readTree(response.body());
        assertThat(body.path("success").asBoolean()).isFalse();
        assertThat(body.path("error").path("code").asString()).isEqualTo("UNAUTHORIZED");
        // 예전 공개 판정 조회 경로는 이제 없고, 공고 경로도 공개가 아니다
        assertThat(getResponse("/api/notices/NV-M08-1/judgment").statusCode()).isEqualTo(401);
        assertThat(getResponse("/api/me/notices/N-M08/multiple-application-notices").statusCode()).isEqualTo(401);
    }

    private static void assertOptionalParameters(JsonNode paths, String path, String method, String... names) {
        List<String> found = new ArrayList<>();
        for (JsonNode parameter : paths.path(path).path(method).path("parameters")) {
            String name = parameter.path("name").asString();
            if (List.of(names).contains(name)) {
                assertThat(parameter.path("required").asBoolean()).as("%s %s: %s", method, path, name).isFalse();
                found.add(name);
            }
        }
        assertThat(found).containsExactlyInAnyOrder(names);
    }

    private HttpResponse<String> getResponse(String path) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl() + path))
            .timeout(Duration.ofSeconds(30)).GET().build();
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request, HttpResponse.BodyHandlers.ofString());
        }
    }

    private String baseUrl() {
        return "http://localhost:" + port;
    }
}
