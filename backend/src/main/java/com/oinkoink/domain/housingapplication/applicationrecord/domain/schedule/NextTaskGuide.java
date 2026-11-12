package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

/** 신청 상태에 맞는 다음 할 일 안내 코드(명세 B17 {@code guide}). 화면 문장은 FE가 만든다. */
public enum NextTaskGuide {
    /** 신청 완료. 서류제출 대상자 발표를 기다린다 */
    WAIT_DOC_TARGET_ANNOUNCE,
    /** 신청 완료(서류제출 대상 단계가 없거나 절차를 모름), 또는 서류를 낸 뒤. 결과 발표를 기다린다 */
    WAIT_RESULT_ANNOUNCE,
    /** 서류를 낼 차례다. 서류제출 대상이거나, 당첨 뒤 서류를 내는 공고에서 당첨됐다 */
    SUBMIT_DOCUMENTS,
    /** 당첨. 주택 선택·계약 안내를 본다 */
    SELECT_HOUSE_AND_CONTRACT,
    /** 예비입주자. 순번이 오면 주택 선택·계약을 한다 */
    WAIT_RESERVE_TURN,
    /** 입주대상자 선정(물색형). 주택을 찾고 권리분석을 맡긴다 */
    SEARCH_HOUSE,
    /** 계약 완료. 계약 관련 할 일이 끝났다 */
    CONTRACTED,
    /** 현재 상태 모름. 상태를 등록하면 맞는 할 일을 보인다 */
    REGISTER_STATUS,
    /** 종료 목록의 기록 */
    CLOSED
}
