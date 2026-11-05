package com.oinkoink.domain.preparation;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.preparation.application.CustomTaskService;
import com.oinkoink.domain.preparation.application.PreparationScheduleService;
import com.oinkoink.domain.preparation.domain.CustomTaskInput;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class PreparationScheduleIntegrationTest {
    @Autowired
    private PreparationScheduleService schedules;

    @Autowired
    private CustomTaskService tasks;

    @Autowired
    private MockMvc mvc;

    @Test
    void unauthenticatedCalendarIsRejected() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
            .get("/api/me/preparation/schedules").param("month", "2026-11"))
            .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isUnauthorized());
    }

    @Test
    void minsuChecksDocumentDeadlineAndCurrentRevisionWithoutChangingCustomTask() {
        LocalDate deadline = LocalDate.of(2026, 10, 28);
        var task = tasks.createTask(990001, new CustomTaskInput("민수 서류 확인", deadline, null, null, null));
        var events = schedules.findSchedules(990001, deadline, deadline).events();
        assertThat(events).anySatisfy(e -> {
            assertThat(e.source()).isEqualTo("NOTICE");
            assertThat(e.noticeId()).isEqualTo("N-M08");
            assertThat(e.point()).isEqualTo("END");
            assertThat(e.time()).isEqualTo(LocalTime.of(16, 0));
        });
        assertThat(schedules.findSchedules(990002, deadline, deadline).events())
            .noneSatisfy(e -> assertThat(e.taskId()).isEqualTo(task.taskId()));
        assertThat(schedules.findSchedules(990001, LocalDate.of(2026, 9, 28), LocalDate.of(2026, 9, 30)).events())
            .noneSatisfy(e -> assertThat(e.noticeId()).isEqualTo("N-SH428"));
        assertThat(schedules.findSchedules(990001, LocalDate.of(2027, 2, 3), LocalDate.of(2027, 2, 3)).events())
            .anySatisfy(e -> assertThat(e.noticeId()).isEqualTo("N-SH428"));
        assertThat(tasks.getTask(990001, Long.parseLong(task.taskId()))).isEqualTo(task);
    }
}
