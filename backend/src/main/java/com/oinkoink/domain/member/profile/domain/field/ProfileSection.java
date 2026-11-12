package com.oinkoink.domain.member.profile.domain.field;

/**
 * 프로필 본인 항목을 나눠 저장하는 1:1 표(ADR 0009). 카탈로그 절과 대응한다.
 */
public enum ProfileSection {
    /** 1 온보딩 본인 항목 */
    BASIC("member_profile_basic"),
    /** 2-1·2-3·2-4 필요할 때 받는 본인 추가 정보 */
    EXTRA("member_profile_extra"),
    /** 2-2 대상 체크리스트·후속 정보 */
    CHECKLIST("member_profile_checklist");

    private final String tableName;

    ProfileSection(String tableName) {
        this.tableName = tableName;
    }

    /** {@code housing} 스키마의 표 이름 */
    public String getTableName() {
        return tableName;
    }
}
