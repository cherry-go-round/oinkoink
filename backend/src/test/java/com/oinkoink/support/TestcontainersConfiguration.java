package com.oinkoink.support;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * 테스트용 PostgreSQL을 Docker로 띄우고 Spring에 연결한다.
 * DB를 쓰는 테스트는 이 설정을 {@code @Import(TestcontainersConfiguration.class)}로 가져온다.
 *
 * <p>같은 설정을 쓰는 테스트끼리는 Spring 컨텍스트와 컨테이너를 재사용하므로 테스트 실행 동안 한 번만 뜬다.
 * 테스트가 끝나면 컨테이너는 지워진다. 실행하려면 Docker(로컬은 Docker Desktop)가 켜져 있어야 한다.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    // @ServiceConnection: 컨테이너의 주소·계정을 spring.datasource.*로 자동 설정한다
    @Bean
    @ServiceConnection
    PostgreSQLContainer postgresContainer(
        @Value("${oinkoink.test.postgres.image}") String image,
        @Value("${oinkoink.test.postgres.database}") String database,
        @Value("${oinkoink.test.postgres.username}") String username,
        @Value("${oinkoink.test.postgres.password}") String password) {
        //noinspection resource
        return new PostgreSQLContainer(image)
            .withDatabaseName(database)
            .withUsername(username)
            .withPassword(password);
    }

}
