package com.oinkoink.domain.notice.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.TransactionAwareDataSourceProxy;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.application.NoticeListResponse.Region;
import com.oinkoink.domain.notice.application.NoticeListService;
import com.oinkoink.domain.notice.application.NoticeSearchQuery;
import com.oinkoink.domain.notice.domain.RegionSelection;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class NoticeListReaderTest {

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private NoticeListReader reader;

    @Autowired
    private NoticeListService service;

    @Autowired
    private DataSource dataSource;

    @Test
    void officialDictionaryResolvesAddressesAndKeepsUnknownSeparate() {
        assertThat(reader.findRegions()).hasSize(284);
        assertThat(resolve("서울특별시 강남구 역삼동 1")).isEqualTo("11680");
        assertThat(resolve("경기 수원시 장안구 조원동 1")).isEqualTo("41111");
        assertThat(resolve("제주특별자치도 제주시 연동 1")).isEqualTo("50110");
        assertThat(resolve("강남구 역삼동 1")).isNull();
        assertThat(resolve("주소 미확인")).isNull();
    }

    @ParameterizedTest
    @CsvSource({
        "전남광주통합특별시 목포시 용당동 1, 12110",
        "전라남도 목포시 용당동 1, 12110",
        "전남 목포시 용당동 1, 12110",
        "전라남도 여수시 학동 1, 12130",
        "전남 여수시 학동 1, 12130",
        "전남광주통합특별시 동구 지산동 1, 12210",
        "광주광역시 동구 지산동 1, 12210",
        "광주 동구 지산동 1, 12210",
        "광주광역시 서구 치평동 1, 12240",
        "광주 서구 치평동 1, 12240",
        "광주광역시 남구 봉선동 1, 12270",
        "광주 남구 봉선동 1, 12270",
        "광주광역시 북구 용봉동 1, 12300",
        "광주 북구 용봉동 1, 12300",
        "광주광역시 광산구 월곡동 1, 12330",
        "광주 광산구 월곡동 1, 12330",
        "경기도 광주시 경안동 1, 41610",
        "경기 광주시 경안동 1, 41610"
    })
    void currentAndLegacyAddressesResolveToCurrentDistrict(String address, String expectedCode) {
        assertThat(resolve(address)).isEqualTo(expectedCode);
    }

    @Test
    void legacyProvinceNamesAloneDoNotExpandToEntireMergedProvince() {
        for (String name : List.of("전라남도", "전남", "광주광역시", "광주")) {
            assertThat(resolve(name)).as(name).isNull();
        }
        assertThat(resolve("전남광주통합특별시")).isEqualTo("12000");
    }

    @Test
    void legacyDistrictsLinkToCurrentCodesAndMatchMergedProvinceFilter() {
        long version = createNotice();
        addUnit(version, "mokpo", "{\"sido\":\"전남\",\"sigungu\":\"목포시\"}");
        addUnit(version, "dong", "{\"sido\":\"광주광역시\",\"sigungu\":\"동구\"}");
        link(version);
        activate(version);

        assertThat(reader.findNotices(NoticeSearchQuery.empty())).singleElement().satisfies(notice -> {
            List<String> regionCodes = notice.regionCoverage().regions().stream().map(Region::code).toList();
            assertThat(regionCodes).containsExactlyInAnyOrder("12110", "12210");
            assertThat(notice.regionCoverage().regions()).allSatisfy(region ->
                assertThat(region.province()).isEqualTo("전남광주통합특별시"));
            assertThat(RegionSelection.matchesAny(List.of("12000"), regionCodes,
                notice.regionCoverage().nationwide())).isTrue();
            assertThat(notice.regionCoverage().unknownRegion()).isFalse();
        });
        assertThat(service.findNoticeVersionIdsByRegions(List.of(new RegionSelection("12000", null))))
            .containsExactly("NV-list-1");
        assertThat(service.findNoticeVersionIdsByRegions(List.of(new RegionSelection("11000", null))))
            .isEmpty();
    }

    @Test
    void aggregateReadsOneCurrentCardWithManyRegionsSchedulesAndUnknownUnits() {
        long version = createNotice();
        addUnit(version, "A", "{\"sido\":\"서울\",\"sigungu\":\"강남구\"}");
        addUnit(version, "B", "{\"sido\":\"경기\",\"sigungu\":\"구리시\"}");
        addUnit(version, "C", "{}");
        link(version);
        jdbc.sql("""
                insert into housing.notice_schedule (notice_version_id,rule_revision,natural_key,event,
                    date_status,date_value,time_value,end_date_value,end_time_value,payload_json,
                    source_schedule_item_id)
                values (:id,0,'apply','APPLY','FIXED','2026-11-01','09:00','2026-11-10','18:00',
                    '{"source_label":"1순위 청약접수"}','S-list')
                """).param("id", version).update();
        activate(version);
        List<NoticeCandidate> result = reader.findNotices(NoticeSearchQuery.empty());
        assertThat(result).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().regions()).hasSize(2);
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
            assertThat(notice.regionCoverage().nationwide()).isFalse();
            assertThat(notice.recruitment().periods()).singleElement()
                .satisfies(period -> assertThat(period.label()).isEqualTo("1순위"));
        });
    }

    @Test
    void originalAndCorrectedTitlesFindSameCurrentCard() {
        long version = createNotice();
        jdbc.sql("""
                insert into housing.notice_version (notice_id,version_no,previous_version_id,source_notice_id,
                    notice_date_certainty,schema_version,source_notice_version_id,collect_status,post_status,
                    payload_json)
                select notice_id,2,notice_version_id,'source-list','CONFIRMED','1.5','NV-list-2','COMPLETE','ACTIVE',
                    '{"title":"[정정공고] 수정된 이름"}' from housing.notice_version where notice_version_id=:id
                """).param("id", version).update();
        jdbc.sql("""
                update housing.notice set current_notice_version_id=(select notice_version_id
                    from housing.notice_version where source_notice_version_id='NV-list-2')
                where service_notice_id='N-list'
                """).update();
        for (String keyword : List.of("원래 이름", "수정된 이름")) {
            assertThat(reader.findNotices(search(keyword))).singleElement().satisfies(notice -> {
                assertThat(notice.versionId()).isEqualTo("NV-list-2");
                assertThat(notice.publication().corrected()).isTrue();
            });
        }
    }

    @Test
    void regionalAndNationwideLinksAreIdempotentAndDoNotInventNationwide() {
        long version = createNotice();
        addUnit(version, "nation", "{\"sido\":\"전국\"}");
        addUnit(version, "unknown", "{}");
        link(version);
        link(version);
        activate(version);
        assertThat(jdbc.sql("select count(*) from housing.recruitment_unit_region").query(Long.class).single())
            .isEqualTo(2L);
        assertThat(reader.findNotices(NoticeSearchQuery.empty())).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().nationwide()).isTrue();
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
            assertThat(notice.regionCoverage().regions()).isEmpty();
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"%", "_", "' OR 1=1 --"})
    void sqlMetacharactersInKeywordAreTreatedAsLiteralInput(String keyword) {
        createNotice();
        assertThat(reader.findNotices(search(keyword))).isEmpty();
    }

    @Test
    void nationwideWithUnresolvedExclusionsIsNotUnrestrictedNationwide() {
        long version = createNotice();
        addUnit(version, "전국(서울 제외)", "{}");
        link(version);
        activate(version);
        assertThat(reader.findNotices(NoticeSearchQuery.empty())).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().nationwide()).isFalse();
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
        });
    }

    @Test
    void continuousRecruitmentInTitleIsPreservedWithoutInventingMissingDeadline() {
        long version = createNotice();
        jdbc.sql("update housing.notice_version set payload_json='{\"title\":\"청년 전세임대 수시모집\"}' "
            + "where notice_version_id=:id").param("id", version).update();
        jdbc.sql("""
                insert into housing.notice_schedule (notice_version_id,rule_revision,natural_key,event,
                    date_status,date_value,time_value,payload_json,source_schedule_item_id)
                values (:id,0,'apply','APPLY','FIXED','2026-02-24','10:00',
                    '{"source_label":"접수"}','S-continuous')
                """).param("id", version).update();
        activate(version);
        assertThat(reader.findNotices(NoticeSearchQuery.empty())).singleElement().satisfies(notice ->
            assertThat(notice.recruitment().periods()).singleElement().satisfies(period -> {
                assertThat(period.continuous()).isTrue();
                assertThat(period.endsAt()).isNull();
            }));
    }

    @Test
    void aggregateStatementCountDoesNotGrowFromOneToTwentyCards() {
        AtomicInteger count = new AtomicInteger();
        DataSource transactionalSource = new TransactionAwareDataSourceProxy(dataSource);
        DataSource countingSource = (DataSource)Proxy.newProxyInstance(DataSource.class.getClassLoader(),
            new Class<?>[] {DataSource.class}, (_, method, args) -> {
                Object value = method.invoke(transactionalSource, args);
                if (value instanceof Connection connection) {
                    return Proxy.newProxyInstance(Connection.class.getClassLoader(),
                        new Class<?>[] {Connection.class}, (_, connectionMethod, connectionArgs) -> {
                            if (connectionMethod.getName().equals("prepareStatement")) {
                                count.incrementAndGet();
                            }
                            return connectionMethod.invoke(connection, connectionArgs);
                        });
                }
                return value;
            });
        NoticeListReader countingReader = new NoticeListReader(JdbcClient.create(countingSource));
        createNotice();
        assertThat(countingReader.findNotices(NoticeSearchQuery.empty())).hasSize(1);
        assertThat(count.get()).isEqualTo(1);
        count.set(0);
        jdbc.sql("""
                insert into housing.notice(agency,original_source_notice_id,title,source_url,service_notice_id)
                select 'LH','count-'||i,'조회 수 검증','https://example.test/count','N-count-'||i
                from generate_series(1,19) i
                """).update();
        assertThat(countingReader.findNotices(NoticeSearchQuery.empty())).hasSize(20);
        assertThat(count.get()).isEqualTo(1);
    }

    private String resolve(String address) {
        return jdbc.sql("select housing.find_region_code(:address)").param("address", address)
            .query(String.class).optional().orElse(null);
    }

    private long createNotice() {
        jdbc.sql("""
                insert into housing.notice(agency,original_source_notice_id,title,source_url,service_notice_id)
                values ('LH','source-list','원래 이름','https://example.test/list','N-list')
                """).update();
        long version = jdbc.sql("""
                insert into housing.notice_version(notice_id,version_no,source_notice_id,notice_date,
                    notice_date_certainty,schema_version,source_notice_version_id,collect_status,post_status,
                    payload_json)
                select notice_id,1,'source-list','2026-10-01','CONFIRMED','1.5','NV-list-1','COMPLETE','ACTIVE',
                    '{"title":"원래 이름"}' from housing.notice where service_notice_id='N-list'
                returning notice_version_id
                """).query(Long.class).single();
        jdbc.sql("""
                insert into housing.notice_revision(notice_version_id,rule_revision,processing_status,extracted_at,
                    supporting_objects_json) values (:id,0,'COMPLETE',now(),'{}')
                """).param("id", version).update();
        jdbc.sql("update housing.notice set current_notice_version_id=:id where service_notice_id='N-list'")
            .param("id", version).update();
        return version;
    }

    private void addUnit(long version, String name, String payload) {
        jdbc.sql("""
                insert into housing.recruitment_unit(notice_version_id,rule_revision,natural_key,name,unit_kind,
                    criteria_group,payload_json,source_recruit_unit_id)
                values (:id,0,:name,:name,'COMPLEX','test',cast(:payload as jsonb),:name)
                """).param("id", version).param("name", name).param("payload", payload).update();
    }

    private void link(long version) {
        jdbc.sql("select housing.link_recruitment_unit_regions(:id,0)").param("id", version).query().singleRow();
    }

    private void activate(long version) {
        jdbc.sql("select housing.activate_notice_revision(:id,0)").param("id", version).query().singleRow();
    }

    private static NoticeSearchQuery search(String keyword) {
        return new NoticeSearchQuery(keyword, List.of(), List.of(), List.of(), List.of(), List.of(), List.of(),
            List.of(), false, 0);
    }
}
