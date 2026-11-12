package com.oinkoink.domain.member.session.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.oinkoink.domain.member.session.infrastructure.client.KakaoAuthClient;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 카카오 로그인이 외부 호출(카카오) 구간에서 트랜잭션을 잡지 않는지 본다(-471).
 *
 * <p>{@code kakaoLogin}에 메서드 트랜잭션이 있으면 Spring 프록시가 메서드 시작에 트랜잭션을 열어, DB를 쓰지 않는
 * 카카오 호출을 기다리는 동안 커넥션을 선점한다. 프록시된 실제 빈을 띄우고 카카오 클라이언트 호출 시점의 트랜잭션
 * 활성 여부를 캡처해 확인한다. 단위 테스트({@link AuthServiceTest})는 프록시가 없어 이 경계를 검증할 수 없다.
 */
@SpringBootTest(properties = "management.server.port=0")
@Import(TestcontainersConfiguration.class)
class KakaoLoginTransactionBoundaryTest {

    @MockitoBean
    private KakaoAuthClient kakaoAuthClient;

    @Autowired
    private AuthService authService;

    @Test
    void kakaoCallRunsOutsideTransaction() {
        AtomicBoolean transactionActiveDuringKakaoCall = new AtomicBoolean(true);
        when(kakaoAuthClient.fetchKakaoSubject(anyString(), any())).thenAnswer(invocation -> {
            transactionActiveDuringKakaoCall.set(TransactionSynchronizationManager.isActualTransactionActive());
            return "kakao-txn-boundary-" + UUID.randomUUID();
        });

        authService.kakaoLogin("code", null, null);

        assertThat(transactionActiveDuringKakaoCall.get())
            .as("카카오 호출은 트랜잭션 밖에서 실행되어 응답 대기 동안 DB 커넥션을 선점하지 않는다")
            .isFalse();
    }

    @Test
    void kakaoTokenInfoCallRunsOutsideTransaction() {
        AtomicBoolean transactionActiveDuringKakaoCall = new AtomicBoolean(true);
        when(kakaoAuthClient.fetchKakaoSubjectByAccessToken(anyString())).thenAnswer(invocation -> {
            transactionActiveDuringKakaoCall.set(TransactionSynchronizationManager.isActualTransactionActive());
            return "kakao-txn-boundary-" + UUID.randomUUID();
        });

        authService.kakaoTokenLogin("sdk-token", null);

        assertThat(transactionActiveDuringKakaoCall.get())
            .as("앱 SDK 로그인의 카카오 토큰 정보 조회도 트랜잭션 밖에서 실행된다(-575)")
            .isFalse();
    }
}
