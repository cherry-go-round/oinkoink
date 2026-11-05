package com.oinkoink.support;

import static org.assertj.core.api.Assertions.*;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/**
 * 마이그레이션 검사: 빈 테스트용 PostgreSQL에 db/migration의 SQL을 처음부터 모두 적용하고 엔티티와 비교한다.
 *
 * <p>아래 경우에는 Spring 컨텍스트가 시작되지 않아 이 테스트가 실패한다. CI에서는 be-test가 실행한다.
 * <ul>
 *   <li>SQL 실행 오류, 이름 규칙이 틀린 파일({@code spring.flyway.validate-migration-naming})</li>
 *   <li>엔티티와 테이블의 불일치({@code spring.jpa.hibernate.ddl-auto: validate})</li>
 * </ul>
 * 이미 머지된 파일을 고친 경우(체크섬 불일치)는 테스트 DB가 매번 새로 만들어져 여기서는 잡히지 않고, 개발 서버 배포에서 드러난다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class FlywayMigrationTest {

    @Autowired
    private Flyway flyway;

    @Test
    void appliesAllMigrations() {
        assertThat(flyway.info().pending()).isEmpty();
    }

}
