package com.oinkoink.global.error;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.servlet.HandlerMapping;

import jakarta.servlet.http.HttpServletRequest;

/**
 * HTTP 예외의 최종 기록 지점. 실제 URI·쿼리·헤더·본문을 기록하지 않는다.
 */
public final class ApiErrorLogger {

    private static final Logger log = LoggerFactory.getLogger(ApiErrorLogger.class);
    private static final String FORMAT = "code={} status={} method={} path={}";

    private ApiErrorLogger() {
    }

    public static void logError(ApiError error, int status, HttpServletRequest request, Exception exception) {
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        String path = pattern == null ? "<unmatched>" : sanitize(pattern.toString());
        String method = sanitize(request.getMethod());
        if (status >= 500) {
            log.error(FORMAT, error.code(), status, method, path, exception);
        } else {
            log.info(FORMAT, error.code(), status, method, path);
        }
    }

    private static String sanitize(String value) {
        return value.replace('\r', '_').replace('\n', '_').replace('\t', '_');
    }
}
