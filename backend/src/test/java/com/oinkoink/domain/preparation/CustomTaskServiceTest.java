package com.oinkoink.domain.preparation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.time.LocalTime;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.preparation.application.CustomTaskService;
import com.oinkoink.domain.preparation.application.exception.CustomTaskNotFoundException;
import com.oinkoink.domain.preparation.domain.CustomTaskInput;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class CustomTaskServiceTest {
    @Autowired
    private CustomTaskService service;

    @Autowired
    private JdbcClient jdbc;

    @Test
    void unlinkedCrudAndCompletionDoNotOverwriteEachOther() {
        var task = service.createTask(990001, input(null));
        long id = Long.parseLong(task.taskId());
        assertThat(task.source()).isEqualTo("CUSTOM");
        assertThat(task.applicationId()).isNull();
        assertThat(task.dueDate()).isNull();
        assertThat(task.completed()).isFalse();
        service.setCompleted(990001, id, true);
        service.setCompleted(990001, id, true);
        var replaced = service.replaceTask(990001, id, new CustomTaskInput("new", LocalDate.of(2026, 11, 5),
            null, "memo", 990106L));
        assertThat(replaced.completed()).isTrue();
        assertThat(replaced.dueTime()).isNull();
        assertThat(service.findTasks(990001, LocalDate.of(2026, 11, 5), LocalDate.of(2026, 11, 5)))
            .extracting(t -> t.taskId()).contains(task.taskId());
        service.setCompleted(990001, id, false);
        assertThat(service.getTask(990001, id).title()).isEqualTo("new");
        service.replaceTask(990001, id, input(null));
        assertThat(service.getTask(990001, id).applicationId()).isNull();
        service.deleteTask(990001, id);
        assertThatThrownBy(() -> service.getTask(990001, id)).isInstanceOf(CustomTaskNotFoundException.class);
    }

    @Test
    void otherMembersCannotReadOrChangeTasksOrConnectTheirApplications() {
        long id = Long.parseLong(service.createTask(990001, input(null)).taskId());
        assertThat(service.findTasks(990002, null, null)).isEmpty();
        assertThatThrownBy(() -> service.getTask(990002, id)).isInstanceOf(CustomTaskNotFoundException.class);
        assertThatThrownBy(() -> service.replaceTask(990002, id, input(null)))
            .isInstanceOf(CustomTaskNotFoundException.class);
        assertThatThrownBy(() -> service.setCompleted(990002, id, true))
            .isInstanceOf(CustomTaskNotFoundException.class);
        assertThatThrownBy(() -> service.deleteTask(990002, id)).isInstanceOf(CustomTaskNotFoundException.class);
        assertThatThrownBy(() -> service.createTask(990002, input(990101L)))
            .isInstanceOf(ApplicationNotFoundException.class);
    }

    @Test
    void linkedDeletionCascadesButUnlinkedTaskSurvives() {
        var linked = service.createTask(990001, input(990104L));
        var unlinked = service.createTask(990001, input(null));
        jdbc.sql("delete from housing.housing_application_record where housing_application_record_id=990104")
            .update();
        assertThatThrownBy(() -> service.getTask(990001, Long.parseLong(linked.taskId())))
            .isInstanceOf(CustomTaskNotFoundException.class);
        assertThat(service.getTask(990001, Long.parseLong(unlinked.taskId()))).isEqualTo(unlinked);
    }

    @Test
    void databaseRejectsCrossMemberLinkWithoutApplicationService() {
        assertThatThrownBy(() -> jdbc.sql("""
            insert into housing.preparation_item(member_id,item_kind,title,housing_application_record_id)
            values(990002,'CUSTOM','foreign',990101)
            """).update()).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    void invalidTitleAndTimeWithoutDateAreRejected() {
        assertThatThrownBy(() -> new CustomTaskInput(" ", null, null, null, null))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new CustomTaskInput("a", null, LocalTime.NOON, null, null))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new CustomTaskInput("a".repeat(201), null, null, null, null))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void correctionRevisionDoesNotChangeCustomValues() {
        var task = service.createTask(990001, new CustomTaskInput("mine", LocalDate.of(2026, 11, 10),
            LocalTime.NOON, "keep", 990101L));
        long id = Long.parseLong(task.taskId());
        service.setCompleted(990001, id, true);
        var before = service.getTask(990001, id);
        jdbc.sql("""
            insert into housing.notice_revision overriding system value
            select (jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
                || '{"notice_revision_id": 991001, "rule_revision": 1, "published_at": null}'::jsonb)).*
            from housing.notice_revision r where notice_version_id=900001 and rule_revision=0
            """).update();
        jdbc.sql("select housing.activate_notice_revision(900001,1)").query((row, index) -> true).single();
        assertThat(service.getTask(990001, id)).isEqualTo(before);
    }

    @Test
    void memberDeletionAlsoDeletesUnlinkedTasks() {
        var task = service.createTask(990002, input(null));
        jdbc.sql("delete from housing.member where member_id=990002").update();
        assertThat(service.findTasks(990002, null, null)).isEmpty();
    }

    @Test
    void databaseKeepsDocumentAndProcedureConnectionMandatory() {
        assertThatThrownBy(() -> jdbc.sql("""
            insert into housing.preparation_item(item_kind,title) values('PROCEDURE','invalid')
            """).update()).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    private static CustomTaskInput input(Long application) {
        return new CustomTaskInput("task", null, null, null, application);
    }
}
