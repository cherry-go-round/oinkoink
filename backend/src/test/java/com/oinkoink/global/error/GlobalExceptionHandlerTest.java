package com.oinkoink.global.error;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.server.ResponseStatusException;

import com.oinkoink.global.response.ApiResponse;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * DB 없는 웹 계층에서 기술 오류 계약, 표준 헤더, 최종 예외 로그를 검증한다.
 */
@WebMvcTest(GlobalExceptionHandlerTest.TestController.class)
@Import(GlobalExceptionHandlerTest.TestController.class)
// Security 필터는 이 슬라이스 범위 밖이다. 전역 예외 계약만 본다(-166)
@AutoConfigureMockMvc(addFilters = false)
class GlobalExceptionHandlerTest {

    @Autowired
    private MockMvc mockMvc;

    @SuppressWarnings("LoggerInitializedWithForeignClass") // 테스트 대상 로거의 출력을 수집한다.
    private final Logger logger = (Logger)LoggerFactory.getLogger(ApiErrorLogger.class);
    private final Logger pageNotFoundLogger =
        (Logger)LoggerFactory.getLogger("org.springframework.web.servlet.PageNotFound");
    private ListAppender<ILoggingEvent> appender;

    @BeforeEach
    void captureLogs() {
        appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        pageNotFoundLogger.addAppender(appender);
    }

    @AfterEach
    void releaseLogs() {
        logger.detachAppender(appender);
        pageNotFoundLogger.detachAppender(appender);
        appender.stop();
    }

    @Test
    void malformedJsonDoesNotExposeBodyOrException() throws Exception {
        String response = mockMvc.perform(post("/test/body")
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\": secret-body}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("MALFORMED_REQUEST"))
            .andExpect(jsonPath("$.data").doesNotExist())
            .andExpect(jsonPath("$.error.errors").doesNotExist())
            .andReturn().getResponse().getContentAsString();

        assertThat(response).doesNotContain("secret-body", "Exception", "trace");
        assertSingleLog(Level.INFO, "MALFORMED_REQUEST", "path=/test/body", false);
        assertThat(appender.list.getFirst().getFormattedMessage()).doesNotContain("secret-body");
    }

    @Test
    void invalidBodyListsFieldsWithoutInterpolatedInput() throws Exception {
        mockMvc.perform(post("/test/body").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.error.errors[0].field").value("name"))
            .andExpect(jsonPath("$.error.errors[0].message").value("필수 입력값입니다."))
            .andExpect(jsonPath("$.error.errors[0].rejectedValue").doesNotExist());
        assertSingleLog(Level.INFO, "VALIDATION_FAILED", "path=/test/body", false);
    }

    @Test
    void missingParameterHasDistinctCode() throws Exception {
        mockMvc.perform(get("/test/parameter"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("MISSING_REQUIRED_PARAMETER"));
    }

    @Test
    void typeMismatchDoesNotLogPathValueQueryOrHeaders() throws Exception {
        mockMvc.perform(get("/test/number/secret-value").queryParam("token", "secret-query")
                .header("Authorization", "secret-header"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("TYPE_MISMATCH"));
        assertSingleLog(Level.INFO, "TYPE_MISMATCH", "path=/test/number/{number}", false);
        assertThat(appender.list.getFirst().getFormattedMessage())
            .doesNotContain("secret-value", "secret-query", "secret-header");
    }

    @Test
    void unsupportedMethodPreservesAllowHeader() throws Exception {
        mockMvc.perform(post("/test/parameter"))
            .andExpect(status().isMethodNotAllowed())
            .andExpect(header().string("Allow", "GET"))
            .andExpect(jsonPath("$.error.code").value("METHOD_NOT_ALLOWED"));
        assertSingleLog(Level.INFO, "METHOD_NOT_ALLOWED", "path=", false);
    }

    @Test
    void unsupportedContentTypePreservesStatus() throws Exception {
        mockMvc.perform(post("/test/body").contentType(MediaType.TEXT_PLAIN).content("secret-body"))
            .andExpect(status().isUnsupportedMediaType())
            .andExpect(jsonPath("$.error.code").value("UNSUPPORTED_MEDIA_TYPE"));
    }

    @Test
    void unacceptableResponsePreservesStatus() throws Exception {
        mockMvc.perform(get("/test/json").accept(MediaType.APPLICATION_XML))
            .andExpect(status().isNotAcceptable())
            .andExpect(jsonPath("$.error.code").value("NOT_ACCEPTABLE"));
    }

    @Test
    void missingResourceUsesCommonResponse() throws Exception {
        mockMvc.perform(get("/missing-secret-path").queryParam("secret", "secret-query"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("RESOURCE_NOT_FOUND"));
        assertThat(appender.list).hasSize(1);
        assertThat(appender.list.getFirst().getFormattedMessage())
            .doesNotContain("missing-secret-path", "secret-query");
    }

    @Test
    void unexpectedExceptionIsLoggedOnceWithStackButHasGenericResponse() throws Exception {
        String response = mockMvc.perform(get("/test/failure"))
            .andExpect(status().isInternalServerError())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("INTERNAL_SERVER_ERROR"))
            .andExpect(jsonPath("$.error.message").value("서버 오류가 발생했습니다."))
            .andExpect(jsonPath("$.data").doesNotExist())
            .andReturn().getResponse().getContentAsString();
        assertThat(response).doesNotContain("internal-diagnostic", "IllegalStateException", "trace");
        assertSingleLog(Level.ERROR, "INTERNAL_SERVER_ERROR", "path=/test/failure", true);
        assertThat(appender.list.getFirst().getThrowableProxy().getClassName())
            .isEqualTo(IllegalStateException.class.getName());
    }

    @Test
    void responseStatusExceptionPreservesStatusWithoutLeakingReason() throws Exception {
        mockMvc.perform(get("/test/rejected"))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("REQUEST_REJECTED"))
            .andExpect(jsonPath("$.error.message").value("요청을 처리할 수 없습니다."));
        assertSingleLog(Level.INFO, "REQUEST_REJECTED", "path=/test/rejected", false);
        assertThat(appender.list.getFirst().getFormattedMessage()).doesNotContain("private-reason");
    }

    @Test
    void returnValueValidationIsServerError() throws Exception {
        mockMvc.perform(get("/test/invalid-return"))
            .andExpect(status().isInternalServerError())
            .andExpect(jsonPath("$.error.code").value("INTERNAL_SERVER_ERROR"))
            .andExpect(jsonPath("$.error.errors").doesNotExist());
        assertSingleLog(Level.ERROR, "INTERNAL_SERVER_ERROR", "path=/test/invalid-return", true);
    }

    @Test
    void successIsExplicitAndOtherResponsesAreNotAutomaticallyWrapped() throws Exception {
        mockMvc.perform(get("/test/json"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data").value("ok"))
            .andExpect(jsonPath("$.error").doesNotExist());
        mockMvc.perform(get("/test/raw"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("UP"))
            .andExpect(jsonPath("$.success").doesNotExist());
        assertThat(appender.list).isEmpty();
    }

    @Test
    void successWithoutDataPreservesOmittedFields() throws Exception {
        mockMvc.perform(get("/test/empty"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data").doesNotExist())
            .andExpect(jsonPath("$.error").doesNotExist());
    }

    @Test
    void committedResponseIsNotReplacedOrLogged() {
        MockHttpServletResponse response = new MockHttpServletResponse();
        response.setCommitted(true);
        ServletWebRequest request = new ServletWebRequest(new MockHttpServletRequest(), response);

        assertThat(new GlobalExceptionHandler().handleUnexpectedException(
            new IllegalStateException("already-sent"), request)).isNull();
        assertThat(response.getContentAsByteArray()).isEmpty();
        assertThat(appender.list).isEmpty();
    }

    private void assertSingleLog(Level level, String code, String path, boolean hasStack) {
        assertThat(appender.list).hasSize(1);
        ILoggingEvent event = appender.list.getFirst();
        assertThat(event.getLevel()).isEqualTo(level);
        assertThat(event.getFormattedMessage()).contains("code=" + code, "status=", "method=", path);
        assertThat(event.getThrowableProxy() != null).isEqualTo(hasStack);
    }

    @RestController
    static class TestController {

        @PostMapping(value = "/test/body", consumes = MediaType.APPLICATION_JSON_VALUE)
        ApiResponse<String> createBody(@Valid @RequestBody TestBody body) {
            return ApiResponse.success(body.name());
        }

        @GetMapping("/test/parameter")
        ApiResponse<Integer> getParameter(@RequestParam int count) {
            return ApiResponse.success(count);
        }

        @GetMapping("/test/number/{number}")
        ApiResponse<Integer> getNumber(@PathVariable int number) {
            return ApiResponse.success(number);
        }

        @GetMapping(value = "/test/json", produces = MediaType.APPLICATION_JSON_VALUE)
        ApiResponse<String> getJson() {
            return ApiResponse.success("ok");
        }

        @GetMapping("/test/empty")
        ApiResponse<Void> getEmpty() {
            return ApiResponse.success(null);
        }

        @GetMapping("/test/raw")
        Map<String, String> getRaw() {
            return Map.of("status", "UP");
        }

        @GetMapping("/test/failure")
        ApiResponse<String> getFailure() {
            throw new IllegalStateException("internal-diagnostic");
        }

        @GetMapping("/test/rejected")
        ApiResponse<String> getRejected() {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "private-reason");
        }

        @NotNull
        @GetMapping("/test/invalid-return")
        String getInvalidReturn() {
            return null;
        }
    }

    record TestBody(@NotBlank(message = "private-validation-message") String name) {
    }
}
