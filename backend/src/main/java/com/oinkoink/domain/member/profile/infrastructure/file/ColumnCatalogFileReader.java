package com.oinkoink.domain.member.profile.infrastructure.file;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.jspecify.annotations.Nullable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

/**
 * 컬럼 카탈로그 파일(BE 복사본)을 읽어 {@link ProfileCatalog}를 만든다. 원본은 ai 패키지의
 * {@code column_catalog.json}이고 {@code uv run python -m oinkoink_ai.catalog.export}가 복사본을 만든다.
 *
 * <p>저장 위치가 본인 표({@code member_profile_basic}·{@code _extra}·{@code _checklist})인 칼럼만 쓴다.
 * 파일이 명단 규칙에 맞지 않으면 {@link IllegalStateException}을 던져 서버 시작을 멈춘다.
 *
 * <table>
 *     <caption>카탈로그 → {@link ProfileField}</caption>
 *     <tr><th>항목 칸</th><th>카탈로그</th></tr>
 *     <tr><td>section</td><td>{@code storage.table}</td></tr>
 *     <tr><td>type</td><td>{@code value.type}. STRING·ENUM은 TEXT, ENUM_LIST는 CODES, MAP은 COUNTS</td></tr>
 *     <tr><td>step</td><td>절 {@code n/8}이면 n, 그 밖은 0</td></tr>
 *     <tr><td>skippable</td><td>{@code skip}이 NOT_ALLOWED일 때만 false. 2절처럼 없으면 true</td></tr>
 *     <tr><td>codes</td><td>ENUM·ENUM_LIST의 {@code value.options}. 없으면 빈 목록(검사하지 않음)</td></tr>
 *     <tr><td>hasAsOf</td><td>{@code as_of_date}</td></tr>
 * </table>
 */
public final class ColumnCatalogFileReader {

    /** classpath 안 BE 복사본 위치 */
    public static final String CATALOG_PATH = "catalog/column-catalog.json";

    private static final Pattern ONBOARDING_SECTION = Pattern.compile("([1-9])/" + ProfileCatalog.ONBOARDING_STEPS);

    /** 소문자·숫자·밑줄. 따옴표 없이 SQL에 넣어도 되는 이름 */
    private static final Pattern DB_IDENTIFIER = Pattern.compile("[a-z][a-z0-9_]*");

    private static final Map<String, ProfileValueType> TYPES = Map.of(
        "DATE", ProfileValueType.DATE,
        "BOOL", ProfileValueType.BOOLEAN,
        "LONG", ProfileValueType.LONG,
        "INT", ProfileValueType.INTEGER,
        "DECIMAL", ProfileValueType.DECIMAL,
        "STRING", ProfileValueType.TEXT,
        "ENUM", ProfileValueType.TEXT,
        "ENUM_LIST", ProfileValueType.CODES,
        "MAP", ProfileValueType.COUNTS);

    /** 선택지({@code value.options})를 허용 코드로 읽는 카탈로그 타입 */
    private static final Set<String> CODE_TYPES = Set.of("ENUM", "ENUM_LIST");

    private static final JsonMapper MAPPER = JsonMapper.builder()
        .propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
        // 명단에 쓰지 않는 칸(노출 조건·질문 문구 등)은 읽지 않는다
        .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
        .build();

    private ColumnCatalogFileReader() {
    }

    /** classpath의 BE 복사본으로 만든다 */
    public static ProfileCatalog readProfileCatalog() {
        return readProfileCatalog(new ClassPathResource(CATALOG_PATH));
    }

    static ProfileCatalog readProfileCatalog(Resource resource) {
        CatalogFile file = readFile(resource);
        List<ProfileField> fields = new ArrayList<>();
        Map<String, String> countColumns = new LinkedHashMap<>();
        for (CatalogColumn column : file.columns()) {
            Storage storage = column.storage();
            Optional<ProfileSection> section = storage == null ? Optional.empty() : findSection(storage);
            if (storage == null || section.isEmpty()) {
                // 저장하지 않거나 자녀·세대원·공고 전용 표에 저장하는 칼럼
                continue;
            }
            // ProfileRepository와 ProfileRowMapper가 key와 인원 칼럼을 SQL 칼럼 이름으로 그대로 쓴다
            requireDbIdentifier(column.key(), column.key());
            ProfileField field = toField(column, section.get());
            if (field.type() == ProfileValueType.COUNTS) {
                if (!countColumns.isEmpty()) {
                    throw invalid(column.key(), "인원 MAP 칼럼은 하나만 둘 수 있다");
                }
                countColumns.putAll(requireMapColumns(column.key(), storage));
            } else if (!column.key().equals(storage.column())) {
                throw invalid(column.key(), "저장 칼럼 이름이 key와 다르다");
            }
            fields.add(field);
        }
        try {
            return new ProfileCatalog(fields, countColumns);
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("컬럼 카탈로그 파일이 명단 규칙에 맞지 않습니다: " + exception.getMessage(), exception);
        }
    }

    private static CatalogFile readFile(Resource resource) {
        try (InputStream input = resource.getInputStream()) {
            return MAPPER.readValue(input, CatalogFile.class);
        } catch (IOException exception) {
            throw new UncheckedIOException("컬럼 카탈로그 파일을 읽지 못했습니다: " + resource, exception);
        } catch (JacksonException exception) {
            throw new IllegalStateException("컬럼 카탈로그 파일의 JSON 모양이 맞지 않습니다: " + resource, exception);
        }
    }

    private static Optional<ProfileSection> findSection(Storage storage) {
        for (ProfileSection section : ProfileSection.values()) {
            if (section.getTableName().equals(storage.table())) {
                return Optional.of(section);
            }
        }
        return Optional.empty();
    }

    private static ProfileField toField(CatalogColumn column, ProfileSection section) {
        String key = column.key();
        ValueSpec value = column.value();
        if (value == null) {
            throw invalid(key, "저장하는 칼럼인데 값 형식이 없다");
        }
        ProfileValueType type = TYPES.get(value.type());
        if (type == null) {
            throw invalid(key, "모르는 타입 " + value.type());
        }
        // 코드 하나(ENUM)는 TEXT로 저장하지만 허용 코드는 같이 읽는다(-447). 자유 글자(STRING)는 선택지가 없다
        List<String> codes = CODE_TYPES.contains(value.type()) && value.options() != null
            ? List.copyOf(value.options())
            : List.of();
        return new ProfileField(
            key,
            section,
            type,
            toStep(column.section()),
            !"NOT_ALLOWED".equals(column.skip()),
            codes,
            Boolean.TRUE.equals(column.asOfDate()));
    }

    private static int toStep(String section) {
        Matcher matcher = ONBOARDING_SECTION.matcher(section);
        return matcher.matches() ? Integer.parseInt(matcher.group(1)) : 0;
    }

    private static Map<String, String> requireMapColumns(String key, Storage storage) {
        Map<String, String> mapColumns = storage.mapColumns();
        if (mapColumns == null || mapColumns.isEmpty()) {
            throw invalid(key, "인원 MAP 칼럼에 map_columns가 없다");
        }
        mapColumns.values().forEach(column -> requireDbIdentifier(key, column));
        return mapColumns;
    }

    private static void requireDbIdentifier(String key, String column) {
        if (!DB_IDENTIFIER.matcher(column).matches()) {
            throw invalid(key, "DB 칼럼 이름으로 쓸 수 없는 이름 " + column);
        }
    }

    private static IllegalStateException invalid(String key, String problem) {
        return new IllegalStateException("컬럼 카탈로그 파일이 명단 규칙에 맞지 않습니다: " + key + ": " + problem);
    }

    /** 파일 전체. 명단에 쓰는 칸만 둔다 */
    record CatalogFile(List<CatalogColumn> columns) {
    }

    /**
     * 칼럼 하나.
     *
     * @param section 절. 온보딩은 {@code 3/8}, 그 밖은 {@code 2-1}·{@code 5-1} 등
     * @param skip 「잘 모르겠어요, 넘어갈게요」 링크(ALLOWED·NOT_ALLOWED·PER_FIELD). 온보딩 밖은 없다
     * @param value 값 형식. 계산·절차 칼럼처럼 묻지 않으면 없다
     * @param storage 저장 위치. 저장하지 않으면 없다
     * @param asOfDate 금액 입력일 칼럼이 있는지. 없으면 false
     */
    record CatalogColumn(
        String key,
        String section,
        @Nullable String skip,
        @Nullable ValueSpec value,
        @Nullable Storage storage,
        @Nullable Boolean asOfDate) {
    }

    /**
     * @param options ENUM·ENUM_LIST 코드. 선택지를 아직 정하지 못했으면 없다. 화면 문구({@code option_labels})는 읽지 않는다
     */
    record ValueSpec(String type, @Nullable List<String> options) {
    }

    /**
     * @param column 본인 표 칼럼. 인원 MAP 칼럼은 없고 {@code mapColumns}를 쓴다
     * @param mapColumns 인원 MAP의 관계 코드 → 정수 칼럼
     */
    record Storage(String table, @Nullable String column, @Nullable Map<String, String> mapColumns) {
    }
}
