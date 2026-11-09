package com.oinkoink.domain.preparation.application;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.preparation.application.dto.response.CustomTask;
import com.oinkoink.domain.preparation.application.exception.CustomTaskNotFoundException;
import com.oinkoink.domain.preparation.domain.CustomTaskInput;
import com.oinkoink.domain.preparation.infrastructure.CustomTaskRepository;

/** 인증 회원의 CUSTOM 사용 사례와 다른 모듈이 사용하는 공개 조회 계약. */
@Service
@Transactional
public class CustomTaskService {
    private final CustomTaskRepository tasks;
    private final ApplicationRecordQueryRepository applications;

    public CustomTaskService(CustomTaskRepository tasks, ApplicationRecordQueryRepository applications) {
        this.tasks = tasks;
        this.applications = applications;
    }

    @Transactional(readOnly = true)
    public List<CustomTask> findTasks(long member, @Nullable LocalDate from, @Nullable LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new IllegalArgumentException("조회 시작일이 종료일보다 늦습니다.");
        }
        return tasks.findTasks(member, from, to);
    }

    @Transactional(readOnly = true)
    public CustomTask getTask(long member, long id) {
        return tasks.findTask(member, id).orElseThrow(CustomTaskNotFoundException::new);
    }

    public CustomTask createTask(long member, CustomTaskInput input) {
        verifyApplication(member, input.applicationId());
        return getTask(member, tasks.createTask(member, input));
    }

    public CustomTask replaceTask(long member, long id, CustomTaskInput input) {
        getTask(member, id);
        verifyApplication(member, input.applicationId());
        requireChanged(tasks.replaceTask(member, id, input));
        return getTask(member, id);
    }

    public CustomTask setCompleted(long member, long id, boolean completed) {
        requireChanged(tasks.setCompleted(member, id, completed));
        return getTask(member, id);
    }

    public void deleteTask(long member, long id) {
        requireChanged(tasks.deleteTask(member, id));
    }

    private void verifyApplication(long member, @Nullable Long application) {
        if (application != null && applications.findRecord(member, application).isEmpty()) {
            throw new ApplicationNotFoundException(application.toString());
        }
    }

    private static void requireChanged(int count) {
        if (count == 0) {
            throw new CustomTaskNotFoundException();
        }
    }
}
