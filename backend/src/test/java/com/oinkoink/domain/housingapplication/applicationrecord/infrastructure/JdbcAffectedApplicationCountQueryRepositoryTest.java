package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.profile.application.AffectedApplicationCountQueryRepository;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 저장 전 확인(CHG -244)의 영향 공고 수. 진행 중 LINKED 신청 기록이 있는 서로 다른 공고만 센다. 픽스처(-252)의 990001은
 * 진행 중 LINKED 3건(공고 900001·900002·900003)·같은 공고의 종료 LINKED 1건·진행 중 MANUAL 1건·종료 MANUAL 1건을 둔다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class JdbcAffectedApplicationCountQueryRepositoryTest {

    @Autowired
    private AffectedApplicationCountQueryRepository query;

    @Test
    @DisplayName("진행 중 LINKED 공고를 중복 없이 세고 MANUAL·종료 기록은 세지 않는다")
    void countsDistinctActiveLinkedNoticesExcludingManualAndCompleted() {
        // 990101·990102·990103(진행 중 LINKED, 공고 3개) → 3. 종료 LINKED 990105(같은 900001)·MANUAL 990104·990106 제외
        assertThat(query.countActiveLinkedNotices(990001)).isEqualTo(3);
        // 990201 진행 중 LINKED 1건만
        assertThat(query.countActiveLinkedNotices(990002)).isEqualTo(1);
    }

    @Test
    @DisplayName("신청 기록이 없는 회원은 0")
    void zeroWhenNoRecords() {
        assertThat(query.countActiveLinkedNotices(999999)).isZero();
    }
}
