package com.oinkoink.domain.member.profile.domain.field;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 저장하는 프로필 항목 명단(컬럼 카탈로그의 본인 항목 114개). 서버가 켜질 때 카탈로그 파일에서 한 번 만들어
 * 주입받는다({@code infrastructure.file.ColumnCatalogFileReader}). 이름·타입은 마이그레이션
 * {@code V202611041638__create_member_profile_tables.sql}과 같아야 하며 테스트가 대조한다.
 *
 * <p>온보딩 항목은 단계·넘어가기·허용 코드까지 있다. 추가 정보·체크리스트는 이름·타입만 쓰고
 * 질문·노출 조건은 추가 질문(-309)에서 더한다.
 * 자녀·세대원(children[]·household_members)은 {@code member_household_person} 행이라 여기 없다.
 */
public final class ProfileCatalog {

    /** 온보딩 단계 수(1/8~8/8). 화면 단계라 카탈로그 파일이 아니라 여기서 정한다 */
    public static final int ONBOARDING_STEPS = 8;

    private final List<ProfileField> fields;

    private final Map<String, ProfileField> byKey;

    private final Map<String, String> countColumns;

    /**
     * @param fields 카탈로그 순서의 항목. 온보딩 항목은 같은 단계 안에서 화면 순서다. key가 겹치면 거부한다
     * @param countColumns {@link ProfileValueType#COUNTS} 항목(1-4-2 관계별 인원)의 관계 코드 → 정수 칼럼. 순서를 지킨다
     */
    public ProfileCatalog(List<ProfileField> fields, Map<String, String> countColumns) {
        this.fields = List.copyOf(fields);
        this.byKey = indexByKey(this.fields);
        this.countColumns = Collections.unmodifiableMap(new LinkedHashMap<>(countColumns));
    }

    public List<ProfileField> findFields() {
        return fields;
    }

    public List<ProfileField> findFields(ProfileSection section) {
        return fields.stream().filter(field -> field.section() == section).toList();
    }

    /** 온보딩 한 단계(1~8)의 항목. 화면 순서다 */
    public List<ProfileField> findOnboardingFields(int step) {
        return fields.stream().filter(field -> field.step() == step).toList();
    }

    public Optional<ProfileField> findField(String key) {
        return Optional.ofNullable(byKey.get(key));
    }

    public ProfileField getField(String key) {
        return findField(key).orElseThrow(() -> new IllegalArgumentException("카탈로그에 없는 키: " + key));
    }

    /**
     * 1-4-2 관계별 인원의 관계 코드와 DB 칼럼. 배우자는 항상 1명이라, 자녀는 자녀 목록에서 세므로 묻지 않는다.
     */
    public Map<String, String> getCountColumns() {
        return countColumns;
    }

    private static Map<String, ProfileField> indexByKey(List<ProfileField> fields) {
        Map<String, ProfileField> byKey = new LinkedHashMap<>();
        for (ProfileField field : fields) {
            if (byKey.put(field.key(), field) != null) {
                throw new IllegalArgumentException("카탈로그 키가 겹칩니다: " + field.key());
            }
        }
        return Collections.unmodifiableMap(byKey);
    }
}
