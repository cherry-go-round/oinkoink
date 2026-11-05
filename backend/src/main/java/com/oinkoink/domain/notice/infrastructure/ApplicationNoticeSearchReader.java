package com.oinkoink.domain.notice.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notice.application.NoticeListResponse.Region;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * 신청 기록용 공고 검색(B8 -406). A11과 달리 마감·취소 공고도 기간 제한 없이 읽는다. 원본은 읽기만 한다.
 *
 * <p>검색 대상은 모든 공고 버전 제목, 공급기관 코드·정식 이름, 현재 버전 모집단위의 지역명·별칭이다.
 * 제목·공고일·취소·지역은 A11({@link NoticeListReader})과 같은 식으로 현재 버전에서 읽는다.
 */
@Repository
public class ApplicationNoticeSearchReader {

    private static final String FROM_WHERE = """
        from housing.notice n
        left join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
        left join lateral (
            select string_agg(coalesce(nv.payload_json->>'title', ''), ' ') titles
            from housing.notice_version nv where nv.notice_id = n.notice_id
        ) history on true
        left join lateral (
            select jsonb_agg(distinct jsonb_build_object('code', r.region_code,
                       'province', r.province_name, 'district', r.district_name))
                       filter (where r.region_code is not null) regions,
                   bool_or(l.region_scope = 'NATIONWIDE') nationwide,
                   string_agg(distinct array_to_string(r.aliases, ' '), ' ') region_names
            from housing.recruitment_unit u
            left join housing.recruitment_unit_region l on l.recruit_unit_id = u.recruit_unit_id
            left join housing.region r on r.region_code = l.region_code
            where u.notice_version_id = v.notice_version_id and u.rule_revision = v.rule_revision
        ) loc on true
        where n.title ilike :keyword or history.titles ilike :keyword or n.agency ilike :keyword
            or case n.agency when 'LH' then '한국토지주택공사' when 'SH' then '서울주택도시공사'
                when 'GH' then '경기주택도시공사' end ilike :keyword
            or loc.region_names ilike :keyword
        """;

    private final JdbcClient jdbc;
    private final JsonMapper mapper = JsonMapper.builder().build();

    public ApplicationNoticeSearchReader(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * 공고일 최신순(모르면 맨 뒤, 같으면 공고 내부 id 역순)으로 한 페이지를 읽는다.
     *
     * @param keyword 앞뒤 공백을 지운 검색어. {@code %}·{@code _}·{@code \}는 글자로 찾는다
     */
    public SearchResult findNotices(String keyword, int page, int size) {
        String pattern = "%" + keyword.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        long totalCount = jdbc.sql("select count(*) " + FROM_WHERE)
            .param("keyword", pattern)
            .query(Long.class)
            .single();
        List<Row> rows = jdbc.sql("""
                select n.notice_id, n.service_notice_id, coalesce(v.payload_json->>'title', n.title) title,
                       n.agency, v.notice_date, coalesce(v.post_status = 'CANCELLED', false) canceled,
                       coalesce(loc.regions, '[]') regions, coalesce(loc.nationwide, false) nationwide
                """ + FROM_WHERE + """
                order by v.notice_date desc nulls last, n.notice_id desc
                limit :size offset :offset
                """)
            .param("keyword", pattern)
            .param("size", size)
            .param("offset", (long) page * size)
            .query(this::toRow)
            .list();
        return new SearchResult(rows, totalCount);
    }

    private Row toRow(ResultSet rs, int rowNum) throws SQLException {
        List<Region> regions = mapper.readValue(rs.getString("regions"), new TypeReference<>() {
        });
        return new Row(
            rs.getLong("notice_id"),
            rs.getString("service_notice_id"),
            rs.getString("title"),
            rs.getString("agency"),
            rs.getObject("notice_date", LocalDate.class),
            rs.getBoolean("canceled"),
            regions,
            rs.getBoolean("nationwide"));
    }

    /**
     * @param totalCount 페이지와 무관한 전체 일치 공고 수
     */
    public record SearchResult(List<Row> rows, long totalCount) {
    }

    /**
     * 검색된 공고 한 건. 현재 버전이 없으면 제목은 공고 제목이고 날짜·취소·지역은 비어 있다.
     *
     * @param noticeId 공고 내부 id. 신청 기록 수를 셀 때 쓴다
     * @param serviceNoticeId 추출 계약의 공고 id(응답 noticeId)
     * @param title 현재 버전 제목. 「[정정공고]」 접두어는 아직 떼지 않았다
     * @param noticeDate 현재 버전의 공고일. 원문에서 못 찾았으면 null
     * @param canceled 현재 버전의 게시 상태가 취소이면 true
     * @param regions 현재 버전 모집단위의 지역. 모르면 빈 목록
     * @param nationwide 모집단위 중 하나라도 전국이면 true
     */
    public record Row(
        long noticeId,
        String serviceNoticeId,
        String title,
        String agency,
        @Nullable LocalDate noticeDate,
        boolean canceled,
        List<Region> regions,
        boolean nationwide) {
    }
}
