package com.oinkoink.domain.member.profile.application;



/**
 * 프로필을 고치면 결과가 달라질 수 있는 공고 수(저장 전 확인, CHG). 회원이 진행 중(미종료)으로 둔, 공고에 연결된
 * (LINKED) 신청 기록이 있는 공고를 센다. 신청 기록은 뒤 모듈(housingapplication)에 있어 member가 이 인터페이스를
 * 정하고 그 모듈이 구현한다. 공고 없는 직접 입력(MANUAL)은 공고가 없어 세지 않는다.
 */
public interface AffectedApplicationCountQueryRepository {

    /**
     * @return 진행 중 LINKED 신청 기록이 있는 서로 다른 공고 수. 없으면 0
     */
    int countActiveLinkedNotices(long memberId);
}
