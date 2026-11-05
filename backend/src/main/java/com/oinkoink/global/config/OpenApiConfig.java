package com.oinkoink.global.config;

import java.util.List;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.BooleanSchema;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.servers.Server;

/**
 * 현재 구현된 공개 API의 문서 정보. 목표 계약과 업무 규칙은 저장소 API 명세에서 관리한다.
 */
@Configuration(proxyBeanMethods = false)
public class OpenApiConfig {

    @Bean
    public OpenAPI createOpenApi() {
        BooleanSchema success = new BooleanSchema();
        success.setEnum(List.of(false));
        ObjectSchema failure = new ObjectSchema();
        failure.addProperty("success", success);
        failure.addProperty("error", new Schema<>().$ref("#/components/schemas/ApiError"));
        failure.setRequired(List.of("success", "error"));
        return new OpenAPI().info(new Info()
            .title("어디살까 Backend API")
            .version("v0")
            .description("현재 구현된 API입니다. 로그인·토큰 재발급 외에는 Authorization: Bearer 토큰이 필요합니다. "
                + "판정 FAILED·UPDATING 등의 업무 상태도 HTTP 200·success=true로 반환합니다. "
                + "목표 계약과 미결정 사항은 저장소 docs/api/notice-analysis-api.md를 참고하세요."))
            // Nginx 뒤의 HTTPS와 로컬 HTTP 모두 문서를 연 origin으로 호출한다.
            .servers(List.of(new Server().url("/")))
            .components(new Components().addSchemas("ApiFailure", failure));
    }
}
