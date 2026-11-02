package com.oinkoink.global.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import com.oinkoink.domain.judgment.application.NoticeJudgmentService;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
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

    @MockitoBean
    private NoticeJudgmentService judgmentService;

    private final JsonMapper mapper = JsonMapper.builder().build();

    @Test
    void generatedDocumentDescribesPublicApiContract() throws Exception {
        HttpResponse<String> response = getResponse("/v3/api-docs");
        assertThat(response.statusCode()).isEqualTo(200);
        JsonNode document = mapper.readTree(response.body());
        assertThat(document.path("servers").path(0).path("url").asString()).isEqualTo("/");
        JsonNode paths = document.path("paths");
        // 판정 1개 + 인증 4개(-166·-335): 로그인 주소·로그인·토큰 재발급·로그아웃
        assertThat(paths.size()).isEqualTo(5);
        assertThat(paths.path("/api/auth/kakao/authorize-url").path("get").path("summary").asString())
            .isEqualTo("카카오 로그인 주소");
        assertThat(paths.path("/api/auth/kakao/login").path("post").path("summary").asString())
            .isEqualTo("카카오 로그인");
        assertThat(paths.has("/api/auth/token/refresh")).isTrue();
        assertThat(paths.has("/api/auth/logout")).isTrue();
        JsonNode operation = paths.path("/api/notices/{noticeVersionId}/judgment").path("get");
        assertThat(operation.path("summary").asString()).isEqualTo("공고 버전의 내 판정 결과 조회");
        assertThat(operation.path("parameters").toString()).contains("X-User-Id", "noticeVersionId", "minsu");
        JsonNode responses = operation.path("responses");
        assertThat(responses.path("200").path("content").path("application/json").path("schema").toString())
            .contains("ApiResponseNoticeJudgmentResponse");
        assertThat(responses.path("404").toString()).contains("NOTICE_VERSION_NOT_FOUND", "ApiFailure");
        assertThat(responses.path("400").toString()).contains("MISSING_REQUIRED_HEADER");
        assertThat(responses.path("500").toString()).contains("INTERNAL_SERVER_ERROR");
        JsonNode schemas = document.path("components").path("schemas");
        assertThat(schemas.path("ApiResponseNoticeJudgmentResponse").path("properties").path("data").toString())
            .contains("NoticeJudgmentResponse");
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
    void documentedApiKeepsSuccessAndErrorEnvelopes() throws Exception {
        when(judgmentService.getNoticeJudgment("minsu", "NV-M08-1"))
            .thenReturn(NoticeJudgmentResponse.failed("NV-M08-1", JudgmentFailureReason.TIMEOUT));
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl() + "/api/notices/NV-M08-1/judgment"))
            .timeout(Duration.ofSeconds(10)).header("X-User-Id", "minsu").GET().build();
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(200);
            JsonNode body = mapper.readTree(response.body());
            assertThat(body.path("success").asBoolean()).isTrue();
            assertThat(body.path("data").path("judgmentStatus").asString()).isEqualTo("FAILED");
            assertThat(body.path("data").path("failureReason").asString()).isEqualTo("TIMEOUT");
        }
        HttpResponse<String> missingHeader = getResponse("/api/notices/NV-M08-1/judgment");
        assertThat(missingHeader.statusCode()).isEqualTo(400);
        assertThat(mapper.readTree(missingHeader.body()).path("error").path("code").asString())
            .isEqualTo("MISSING_REQUIRED_HEADER");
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
