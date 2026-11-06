package com.oinkoink.domain.preparation.infrastructure;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.preparation.application.dto.response.CustomTask;
import com.oinkoink.domain.preparation.domain.CustomTaskInput;

@Repository
public class CustomTaskRepository {
    private static final String OWNED = " where member_id=:member and item_kind='CUSTOM'";
    private final JdbcClient jdbc;

    public CustomTaskRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<CustomTask> findTasks(long member, @Nullable LocalDate from, @Nullable LocalDate to) {
        return jdbc.sql("select * from housing.preparation_item" + OWNED
            + " and (:fromDate is null or due_date>=:fromDate) and (:toDate is null or due_date<=:toDate)"
            + " order by preparation_item_id desc")
            .param("member", member).param("fromDate", from, java.sql.Types.DATE)
            .param("toDate", to, java.sql.Types.DATE).query(CustomTaskRepository::mapTask).list();
    }

    public Optional<CustomTask> findTask(long member, long id) {
        return jdbc.sql("select * from housing.preparation_item" + OWNED + " and preparation_item_id=:id")
            .param("member", member).param("id", id).query(CustomTaskRepository::mapTask).optional();
    }

    public long createTask(long member, CustomTaskInput input) {
        return bind(jdbc.sql("""
            insert into housing.preparation_item(member_id,item_kind,title,due_date,due_time,memo,
                housing_application_record_id) values(:member,'CUSTOM',:title,:date,:time,:memo,:application)
            returning preparation_item_id
            """), member, input).query(Long.class).single();
    }

    public int replaceTask(long member, long id, CustomTaskInput input) {
        return bind(jdbc.sql("""
            update housing.preparation_item set title=:title,due_date=:date,due_time=:time,memo=:memo,
                housing_application_record_id=:application
            """ + OWNED + " and preparation_item_id=:id"), member, input).param("id", id).update();
    }

    public int setCompleted(long member, long id, boolean completed) {
        return jdbc.sql("update housing.preparation_item set is_completed=:completed" + OWNED
            + " and preparation_item_id=:id").param("member", member).param("id", id)
            .param("completed", completed).update();
    }

    public int deleteTask(long member, long id) {
        return jdbc.sql("delete from housing.preparation_item" + OWNED + " and preparation_item_id=:id")
            .param("member", member).param("id", id).update();
    }

    private static JdbcClient.StatementSpec bind(JdbcClient.StatementSpec sql, long member, CustomTaskInput input) {
        return sql.param("member", member).param("title", input.title())
            .param("date", input.dueDate(), java.sql.Types.DATE).param("time", input.dueTime(), java.sql.Types.TIME)
            .param("memo", input.memo(), java.sql.Types.VARCHAR)
            .param("application", input.applicationId(), java.sql.Types.BIGINT);
    }

    private static CustomTask mapTask(java.sql.ResultSet row, int index) throws java.sql.SQLException {
        Long application = row.getObject("housing_application_record_id", Long.class);
        return new CustomTask(Long.toString(row.getLong("preparation_item_id")), "CUSTOM", row.getString("title"),
            row.getObject("due_date", LocalDate.class), row.getObject("due_time", LocalTime.class),
            row.getString("memo"), application == null ? null : application.toString(), row.getBoolean("is_completed"));
    }
}
