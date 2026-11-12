package com.oinkoink.domain.notice.detail.application;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.TreeMap;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentCondition;
import com.oinkoink.domain.notice.detail.application.dto.response.DepositConversionResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.DepositConversionResponse.Direction;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.detail.application.exception.RentConditionNotFoundException;
import com.oinkoink.domain.notice.detail.domain.ConversionDirection;
import com.oinkoink.domain.notice.detail.domain.DepositConversionCalculator;
import com.oinkoink.domain.notice.detail.domain.DepositConversionCalculator.Base;
import com.oinkoink.domain.notice.detail.domain.DepositConversionCalculator.Step;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.LimitKind;

/** 최신 공고의 임대조건과 대상별 규칙을 조합한다. 개인 판정과 저장은 하지 않는다. */
@Service
public class DepositConversionService {

    private final NoticeQueryRepository noticeQueryRepository;

    public DepositConversionService(NoticeQueryRepository noticeQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
    }

    public DepositConversionResponse getConversion(String noticeId, String rentConditionId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        Integer revision = version.ruleRevision();
        if (revision == null) {
            throw new RentConditionNotFoundException(rentConditionId);
        }
        RentCondition row = getRentCondition(version.noticeVersionId(), revision, rentConditionId);
        Base base = findBaseAmount(row);
        if (base == null) {
            return response(version, row, "NO_BASE_AMOUNT", null, List.of(), List.of());
        }
        List<DepositConversionRule> rules = noticeQueryRepository
            .findConversionRules(version.noticeVersionId(), revision).stream()
            .filter(rule -> matchesTarget(rule, version, row)).toList();
        if (rules.isEmpty()) {
            return response(version, row, "NO_RULE", base, List.of(), List.of());
        }
        return calculateConversion(version, row, base, rules);
    }

    private RentCondition getRentCondition(long versionId, int revision, String rentConditionId) {
        return noticeQueryRepository.findRentConditions(versionId, revision).stream()
            .filter(rent -> rent.rentConditionId().equals(rentConditionId)).findFirst()
            .orElseThrow(() -> new RentConditionNotFoundException(rentConditionId));
    }

    private static @Nullable Base findBaseAmount(RentCondition row) {
        Long deposit = row.amounts().deposit();
        Long monthlyRent = row.amounts().monthlyRent();
        if (!"PRESENT".equals(row.amounts().valueStatus()) || deposit == null || monthlyRent == null) {
            return null;
        }
        return new Base(deposit, monthlyRent);
    }

    /** 한 방향이라도 미확정이면 부분 결과 없이 RULE_INCOMPLETE로 반환한다. */
    private static DepositConversionResponse calculateConversion(NoticeVersion version, RentCondition row,
        Base base, List<DepositConversionRule> rules) {
        List<Direction> directions = new ArrayList<>();
        TreeMap<Long, Step> steps = new TreeMap<>();
        steps.put(base.deposit(), new Step(base.deposit(), base.monthlyRent()));
        try {
            for (DepositConversionRule rule : selectDirectionRules(row, rules)) {
                List<Step> calculated = DepositConversionCalculator.calculateSteps(base, rule,
                    row.amounts().maxConversionDeposit());
                calculated.forEach(step -> steps.put(step.deposit(), step));
                directions.add(toDirection(row, rule));
            }
        } catch (IllegalArgumentException exception) {
            return response(version, row, "RULE_INCOMPLETE", base, List.of(), List.of());
        }
        return response(version, row, "AVAILABLE", base, directions, List.copyOf(steps.values()));
    }

    private static List<DepositConversionRule> selectDirectionRules(RentCondition row,
        List<DepositConversionRule> rules) {
        return rules.stream().map(DepositConversionRule::direction).distinct()
            .sorted(Comparator.comparing(ConversionDirection::name))
            .map(direction -> selectRule(row, rules, direction)).toList();
    }

    /** 방향이 존재하는데 대상 조건에 맞는 단일 후보가 없으면 불완전한 규칙이다. */
    private static DepositConversionRule selectRule(RentCondition row, List<DepositConversionRule> rules,
        ConversionDirection direction) {
        List<DepositConversionRule> candidates = rules.stream()
            .filter(rule -> direction == rule.direction())
            .filter(rule -> "ALL".equals(rule.appliesIfKey()) || row.appliesIfKey().equals(rule.appliesIfKey()))
            .sorted(Comparator.comparingInt((DepositConversionRule rule) -> priority(rule, row)).reversed())
            .toList();
        if (candidates.isEmpty() || candidates.size() > 1
            && priority(candidates.get(0), row) == priority(candidates.get(1), row)) {
            throw new IllegalArgumentException("대상 규칙을 하나로 확정할 수 없음");
        }
        return candidates.getFirst();
    }

    /** 계산기가 필수값과 절사 기준을 검증한 뒤 응답을 조립한다. */
    private static Direction toDirection(RentCondition row, DepositConversionRule rule) {
        DepositConversionRule.Limit limit = Objects.requireNonNull(rule.limit());
        Long endpoint = row.amounts().maxConversionDeposit();
        Number limitValue = limit.kind() == LimitKind.TABLE ? limit.tableEndpoint(endpoint) : limit.numericValue();
        return new Direction(rule.conversionRuleId(), rule.direction().name(),
            Objects.requireNonNull(rule.annualRate()),
            Objects.requireNonNull(rule.stepAmount()),
            new DepositConversionResponse.Limit(limit.kind().name(), limitValue),
            rule.rentFloor(), rule.restricted(), rule.formulaText(), rule.rounding().source(),
            (int)rule.evidenceClauseIds().stream().distinct().count());
    }

    private static boolean matchesTarget(DepositConversionRule rule, NoticeVersion version, RentCondition row) {
        return switch (rule.target().kind()) {
            case NOTICE -> rule.target().ref().equals(version.sourceNoticeVersionId());
            case RECRUIT_UNIT -> rule.target().ref().equals(row.attachment().recruitUnitId());
            case HOUSE_TYPE -> rule.target().ref().equals(row.attachment().houseType());
            default -> false;
        };
    }

    /** 행의 대상 조건 일치를 먼저, 이어 주택형·모집단위·공고 순으로 선택한다. 동순위는 계산하지 않는다. */
    private static int priority(DepositConversionRule rule, RentCondition row) {
        int condition = !"ALL".equals(rule.appliesIfKey()) && row.appliesIfKey().equals(rule.appliesIfKey()) ? 10 : 0;
        return condition + switch (rule.target().kind()) {
            case HOUSE_TYPE -> 3;
            case RECRUIT_UNIT -> 2;
            default -> 1;
        };
    }

    private static DepositConversionResponse response(NoticeVersion version, RentCondition row, String state,
        @Nullable Base base, List<Direction> directions, List<Step> steps) {
        return new DepositConversionResponse(row.rentConditionId(), row.attachment().houseType(),
            version.noticeDate(), state, base, directions, steps);
    }
}
