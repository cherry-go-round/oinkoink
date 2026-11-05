package com.oinkoink;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import com.oinkoink.support.TestcontainersConfiguration;

// 테스트 클래스패스에 DB 부품이 있어 Spring이 DB를 찾으므로 테스트용 PostgreSQL을 함께 띄운다
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "management.server.port=0")
@Import(TestcontainersConfiguration.class)
class OinkoinkApplicationTests {

    @Value("${local.management.port}")
    private int managementPort;

    @Test
    void contextLoads() {
    }

    @Test
    void actuatorHealthKeepsOriginalResponse() throws Exception {
        HttpRequest request = HttpRequest.newBuilder(
                URI.create("http://localhost:" + managementPort + "/actuator/health"))
            .timeout(Duration.ofSeconds(5))
            .GET()
            .build();
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(response.body()).contains("\"status\":\"UP\"").doesNotContain("\"success\"", "\"data\"");
        }
    }

}
