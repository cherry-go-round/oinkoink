package com.oinkoink.domain.member.profile.domain.field;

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
 * @param codes 허용하는 코드. {@link ProfileValueType#CODES}는 목록의 각 코드, 코드 하나짜리
 *     {@link ProfileValueType#TEXT}(카탈로그 ENUM)는 값 자체를 검사한다. 비어 있으면 아직 검사하지 않는다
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

    /** 이 코드를 저장할 수 있는지. 허용 코드가 아직 없으면(선택지 미정·자유 글자) 모두 받는다 */
    @SuppressWarnings("BooleanMethodIsAlwaysInverted")
    public boolean allowsCode(String code) {
        return codes.isEmpty() || codes.contains(code);
    }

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
