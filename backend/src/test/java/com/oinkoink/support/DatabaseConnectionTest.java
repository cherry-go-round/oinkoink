package com.oinkoink.support;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 샘플 통합 테스트: Spring이 테스트용 PostgreSQL(Testcontainers)에 실제로 연결되는지 확인한다.
 * 로컬 PC의 DB가 아니라 테스트마다 새로 뜬 컨테이너에 붙었는지를 버전·접속 계정으로 본다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class DatabaseConnectionTest {

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void connectsToTestPostgresContainer() {
        String serverVersion = jdbcClient.sql("show server_version").query(String.class).single();
        String currentUser = jdbcClient.sql("select current_user").query(String.class).single();

        // application-test.yml의 이미지(postgres:18.6)와 테스트용 계정으로 접속했는지
        assertThat(serverVersion).startsWith("18.");
        assertThat(currentUser).isEqualTo("oinkoink_test");
    }

}
