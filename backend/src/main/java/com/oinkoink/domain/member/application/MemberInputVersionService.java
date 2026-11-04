package com.oinkoink.domain.member.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.infrastructure.persistence.MemberInputVersionRepository;

/**
 * 회원 입력 버전 공통 처리(-281). 판정에 쓰는 회원 입력을 바꾸는 쓰기 API는 모두 이 서비스를 부른다
 * (프로필 저장·수정·항목 삭제, 추가 질문 답, 신청 기록·상태·제출 기록·배점 항목).
 *
 * <p>규칙: 한 요청에서 여러 항목을 저장해도 한 번만 올리고, 값이 실제로 바뀌지 않았으면 부르지 않는다.
 * 저장할 때 판정은 돌리지 않는다. 호출자의 트랜잭션 안에서 실행된다.
 */
@Service
public class MemberInputVersionService {

    private final MemberInputVersionRepository inputVersionRepository;

    public MemberInputVersionService(MemberInputVersionRepository inputVersionRepository) {
        this.inputVersionRepository = inputVersionRepository;
    }

    /** 요청 하나에서 회원 입력이 실제로 바뀌었을 때 한 번 부른다 */
    @Transactional(propagation = Propagation.MANDATORY)
    public void increaseInputVersion(long memberId) {
        inputVersionRepository.incrementInputVersion(memberId);
    }
}
