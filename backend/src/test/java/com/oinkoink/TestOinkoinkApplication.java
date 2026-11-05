package com.oinkoink;

import org.springframework.boot.SpringApplication;

import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 로컬 실행용 진입점: 테스트용 PostgreSQL(Testcontainers)을 띄우고 붙여서 앱을 실행한다.
 * {@code ./gradlew bootTestRun}으로 실행한다. Docker Desktop이 켜져 있어야 하고, 앱을 끄면 DB 데이터도 사라진다.
 *
 * <p>DB 컨테이너 설정이 application-test.yml에 있어 test 프로필을 켠다. 그래서 판정 API 주소도 테스트용 가짜 주소가 된다.
 * 로컬 판정 API에 붙이려면 {@code --args='--oinkoink.judgment.base-url=http://localhost:8000'}을 붙인다.
 */
public class TestOinkoinkApplication {

    public static void main(String[] args) {
        SpringApplication.from(OinkoinkApplication::main)
            .with(TestcontainersConfiguration.class)
            .withAdditionalProfiles("test")
            .run(args);
    }

}
