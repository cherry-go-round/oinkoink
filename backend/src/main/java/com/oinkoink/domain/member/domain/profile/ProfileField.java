package com.oinkoink.domain.member.domain.profile;

import java.util.List;

/**
 * 컬럼 카탈로그 항목 하나. {@link #key()}가 DB 값 칼럼 이름이고 상태 칼럼은 {@code key + "_state"}다
 * ({@link ProfileValueType#COUNTS}만 인원 칼럼 4개, {@link ProfileCatalog#getCountColumns()}).
 *
 * @param key 카탈로그 컬럼명
 * @param section 저장하는 표
 * @param type 값 자료형
 * @param step 온보딩 단계(1~8). 온보딩에서 받지 않는 항목은 0
 * @param skippable 「잘 모르겠어요, 넘어갈게요」로 UNKNOWN을 저장할 수 있는지
 * @param codes {@link ProfileValueType#CODES}에서 허용하는 코드. 비어 있으면 아직 검사하지 않는다
 * @param hasAsOf 금액 입력일 칼럼({@code key + "_as_of"})이 있는지
 */
public record ProfileField(
    String key,
    ProfileSection section,
    ProfileValueType type,
    int step,
    boolean skippable,
    List<String> codes,
    boolean hasAsOf) {

    public String stateColumn() {
        return key + "_state";
    }

    public String asOfColumn() {
        return key + "_as_of";
    }

    public boolean isOnboarding() {
        return step > 0;
    }
}
