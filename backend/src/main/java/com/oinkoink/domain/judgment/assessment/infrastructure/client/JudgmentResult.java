package com.oinkoink.domain.judgment.assessment.infrastructure.client;

/**
 * 공고 하나의 판정 API 호출 결과. 호출한 쪽이 switch로 실패 종류를 구분한다(-249).
 *
 * <p>{@link Success}만 판정 결과를 담는다. NOT_SUPPORTED·NOT_READY는 판정을 열지 않았거나 공개된 규칙이 없는 것,
 * {@link JudgmentError}는 엔진이 이 공고 계산에 실패한 것(재사용 금지), {@link RequestFailure}는 응답을 받지 못한 것이다.
 *
 * @param <T> 성공 응답 타입(상세 응답 또는 묶음 응답의 공고 한 건)
 */
@SuppressWarnings("unused") // 성공·실패 결과의 공통 제네릭 타입을 유지한다.
public sealed interface JudgmentResult<T> {

    record Success<T>(T response) implements JudgmentResult<T> {
    }

    record NotSupported<T>() implements JudgmentResult<T> {
    }

    record NotReady<T>() implements JudgmentResult<T> {
    }

    record JudgmentError<T>() implements JudgmentResult<T> {
    }

    record RequestFailure<T>(RequestFailureReason reason) implements JudgmentResult<T> {
    }

}
