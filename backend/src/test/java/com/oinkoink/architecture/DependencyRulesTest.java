package com.oinkoink.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.library.freeze.FreezingArchRule;

/**
 * 모듈·계층 의존 규칙. 규칙의 원본은 backend/AGENTS.md "의존과 계약"이다.
 * 모듈 순서는 backend/docs/애그리거트구조.mmd의 참조 방향을 따른다.
 *
 * <p>제품 코드만 검사한다. 여기에 없는 참조는 허용한다.
 */
@AnalyzeClasses(packages = "com.oinkoink", importOptions = ImportOption.DoNotIncludeTests.class)
class DependencyRulesTest {

    private static final String BUSINESS_MODULES = "com.oinkoink.domain";

    /** 모듈은 자기보다 앞줄의 모듈만 참조한다. 같은 줄의 모듈끼리는 참조하지 않는다. */
    private static final List<List<String>> MODULE_ORDER = List.of(
        List.of("member", "notice"),
        List.of("judgment"),
        List.of("housingapplication"),
        List.of("preparation"));

    /**
     * 순서를 어기는 기존 참조를 동결한 모듈. 동결 목록은 config/archunit에 있고 저절로 바뀌지 않는다.
     * notice의 위반은 S15P31A303-443에서 없앤다. 다 없애면 이 목록과 동결 파일을 지운다.
     */
    private static final Set<String> MODULES_WITH_FROZEN_VIOLATIONS = Set.of("notice");

    @ArchTest
    static final ArchRule DOMAIN_LAYER_DOES_NOT_DEPEND_ON_OTHER_LAYERS = noClasses()
        .that().resideInAPackage(BUSINESS_MODULES + ".*.domain..")
        .should().dependOnClassesThat().resideInAnyPackage(
            BUSINESS_MODULES + ".*.presentation..",
            BUSINESS_MODULES + ".*.application..",
            BUSINESS_MODULES + ".*.infrastructure..");

    @ArchTest
    static final ArchRule GLOBAL_DOES_NOT_DEPEND_ON_BUSINESS_MODULES = noClasses()
        .that().resideInAPackage("com.oinkoink.global..")
        .should().dependOnClassesThat().resideInAPackage(BUSINESS_MODULES + "..");

    /** 순서에 없는 모듈은 아래 순서 규칙이 검사하지 못한다. 새 모듈은 MODULE_ORDER에 먼저 넣는다. */
    @ArchTest
    static final ArchRule EVERY_BUSINESS_CLASS_BELONGS_TO_AN_ORDERED_MODULE = classes()
        .that().resideInAPackage(BUSINESS_MODULES + "..")
        .should().resideInAnyPackage(modulePackages(orderedModules()));

    @ArchTest
    static void presentationIsUsedOnlyByItsOwnPresentation(JavaClasses classes) {
        for (String module : orderedModules()) {
            String presentation = BUSINESS_MODULES + "." + module + ".presentation..";
            noClasses()
                .that().resideOutsideOfPackage(presentation)
                .should().dependOnClassesThat().resideInAPackage(presentation)
                .check(classes);
        }
    }

    @ArchTest
    static void modulesDependOnlyOnEarlierModules(JavaClasses classes) {
        List<String> earlierModules = new ArrayList<>();
        for (List<String> sameOrderModules : MODULE_ORDER) {
            for (String module : sameOrderModules) {
                List<String> forbiddenModules = new ArrayList<>(orderedModules());
                forbiddenModules.removeAll(earlierModules);
                forbiddenModules.remove(module);
                if (forbiddenModules.isEmpty()) {
                    continue;
                }
                ArchRule rule = noClasses()
                    .that().resideInAPackage(modulePackage(module))
                    .should().dependOnClassesThat().resideInAnyPackage(modulePackages(forbiddenModules))
                    .as("module '" + module + "' depends only on modules that come earlier in MODULE_ORDER");
                if (MODULES_WITH_FROZEN_VIOLATIONS.contains(module)) {
                    rule = FreezingArchRule.freeze(rule);
                }
                rule.check(classes);
            }
            earlierModules.addAll(sameOrderModules);
        }
    }

    private static List<String> orderedModules() {
        return MODULE_ORDER.stream().flatMap(List::stream).toList();
    }

    private static String modulePackage(String module) {
        return BUSINESS_MODULES + "." + module + "..";
    }

    private static String[] modulePackages(List<String> modules) {
        return modules.stream().map(DependencyRulesTest::modulePackage).toArray(String[]::new);
    }
}
