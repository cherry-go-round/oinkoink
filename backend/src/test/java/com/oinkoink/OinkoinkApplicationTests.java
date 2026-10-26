package com.oinkoink;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import com.oinkoink.support.TestcontainersConfiguration;

// 테스트 클래스패스에 DB 부품이 있어 Spring이 DB를 찾으므로 테스트용 PostgreSQL을 함께 띄운다
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class OinkoinkApplicationTests {

    @Test
    void contextLoads() {
    }

}
