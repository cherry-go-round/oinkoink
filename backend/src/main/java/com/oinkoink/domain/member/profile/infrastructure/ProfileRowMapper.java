package com.oinkoink.domain.member.profile.infrastructure;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;
import com.oinkoink.domain.member.profile.domain.history.FactRecord;

import tools.jackson.databind.json.JsonMapper;

/**
 * 프로필 표의 행을 답으로 바꾼다(ADR 0009). 프로필 저장소({@link ProfileRepository})와 조회
 * ({@link JdbcProfileQueryRepository})가 같은 칼럼 대응을 쓰도록 한곳에 둔다. SQL은 실행하지 않는다.
 */
@Component
class ProfileRowMapper {

    /**
     * {@code member_household_person}에서 사람마다 받는 칸과 자료형. 자녀 전용 칸(입양 등)은 세대원 행에서,
     * 세대원 소득·자산·자동차·주택(-456)은 자녀 행에서 비어 있다(DB CHECK). 금액 칸은 입력일({@code _as_of})이 있다.
     * 카탈로그의 자녀·세대원 항목은 {@link ProfileCatalog}(본인 항목 명단)에 없어 여기서 정한다.
     */
    static final Map<String, ProfileValueType> PERSON_COLUMNS = createPersonColumns();

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private final ProfileCatalog catalog;

    ProfileRowMapper(ProfileCatalog catalog) {
        this.catalog = catalog;
    }

    /** 본인 표 한 행의 칸 → 답. 그 표의 카탈로그 칸을 모두 담는다 */
    Map<String, ProfileAnswer> readSectionAnswers(ResultSet rs, ProfileSection section) throws SQLException {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (ProfileField field : catalog.findFields(section)) {
            AnswerState state = AnswerState.valueOf(rs.getString(field.stateColumn()));
            Object value = readValue(rs, field);
            LocalDate asOf = field.hasAsOf() ? rs.getObject(field.asOfColumn(), LocalDate.class) : null;
            answers.put(field.key(), new ProfileAnswer(state, value, asOf));
        }
        return answers;
    }

    /** 사람 행의 칸 이름 → 답. {@link #PERSON_COLUMNS}의 칸을 모두 담는다 */
    Map<String, ProfileAnswer> readPersonAnswers(ResultSet rs) throws SQLException {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (Map.Entry<String, ProfileValueType> column : PERSON_COLUMNS.entrySet()) {
            String name = column.getKey();
            AnswerState state = AnswerState.valueOf(rs.getString(name + "_state"));
            Object value = switch (column.getValue()) {
                case DATE -> rs.getObject(name, LocalDate.class);
                case LONG -> rs.getObject(name, Long.class);
                default -> rs.getObject(name, Boolean.class);
            };
            LocalDate asOf = column.getValue() == ProfileValueType.LONG
                ? rs.getObject(name + "_as_of", LocalDate.class)
                : null;
            answers.put(name, new ProfileAnswer(state, value, asOf));
        }
        return Collections.unmodifiableMap(answers);
    }

    /** 그 행에서 공고 화면으로 답한 칸({@code notice_answered_keys}) */
    List<String> readNoticeAnsweredKeys(ResultSet rs) throws SQLException {
        return readTexts(rs.getArray("notice_answered_keys"));
    }

    /** 시점별 값 한 행. 값은 JSON 타입(숫자·불·문자·목록)으로 읽는다 */
    FactRecord readFactRecord(ResultSet rs) throws SQLException {
        String value = rs.getString("value");
        return new FactRecord(
            rs.getObject("effective_from", LocalDate.class),
            AnswerState.valueOf(rs.getString("state")),
            value == null ? null : MAPPER.readValue(value, Object.class));
    }

    /** 시점별 값으로 저장할 JSON 글자. 날짜는 판정 요청처럼 "yyyy-MM-dd" 문자열로 둔다 */
    @Nullable String writeFactValue(@Nullable Object value) {
        if (value == null) {
            return null;
        }
        return MAPPER.writeValueAsString(value instanceof LocalDate date ? date.toString() : value);
    }

    private @Nullable Object readValue(ResultSet rs, ProfileField field) throws SQLException {
        String column = field.key();
        return switch (field.type()) {
            case DATE -> rs.getObject(column, LocalDate.class);
            case BOOLEAN -> rs.getObject(column, Boolean.class);
            case LONG -> rs.getObject(column, Long.class);
            case INTEGER -> rs.getObject(column, Integer.class);
            case DECIMAL -> rs.getBigDecimal(column) == null ? null : rs.getBigDecimal(column).stripTrailingZeros();
            case TEXT -> rs.getString(column);
            case CODES -> rs.getArray(column) == null ? null : readTexts(rs.getArray(column));
            case COUNTS -> readCounts(rs);
        };
    }

    // 인원 4칸은 모두 있거나 모두 없다(DB CHECK)
    private @Nullable Map<String, Integer> readCounts(ResultSet rs) throws SQLException {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (Map.Entry<String, String> entry : catalog.getCountColumns().entrySet()) {
            Integer count = rs.getObject(entry.getValue(), Integer.class);
            if (count == null) {
                return null;
            }
            counts.put(entry.getKey(), count);
        }
        return Collections.unmodifiableMap(counts);
    }

    private static List<String> readTexts(Array array) throws SQLException {
        return List.of((String[]) array.getArray());
    }

    private static Map<String, ProfileValueType> createPersonColumns() {
        Map<String, ProfileValueType> columns = new LinkedHashMap<>();
        columns.put("birth_date", ProfileValueType.DATE);
        columns.put("is_resident_together", ProfileValueType.BOOLEAN);
        columns.put("is_adopted", ProfileValueType.BOOLEAN);
        columns.put("adoption_date", ProfileValueType.DATE);
        columns.put("is_from_previous_marriage", ProfileValueType.BOOLEAN);
        columns.put("is_legitimated_out_of_wedlock", ProfileValueType.BOOLEAN);
        // 따로 사는 가족의 소득·자산·자동차·주택(-456). 같은 등본 행은 본인 표 묶음 칸에 합쳐 받아 비어 있다
        columns.put("monthly_income", ProfileValueType.LONG);
        columns.put("total_assets", ProfileValueType.LONG);
        columns.put("car_value", ProfileValueType.LONG);
        columns.put("owns_house", ProfileValueType.BOOLEAN);
        return Collections.unmodifiableMap(columns);
    }
}
