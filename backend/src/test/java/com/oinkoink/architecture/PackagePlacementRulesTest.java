package com.oinkoink.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import java.util.List;

import org.springframework.web.bind.annotation.ResponseStatus;

import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;

/**
 * 계층 안의 하위 패키지와 타입 이름 규칙. 규칙의 원본은 backend/AGENTS.md "패키지 배치"다.
 *
 * <p>제품 코드만 검사한다. 타입 이름의 접미사로 대상을 고르므로 접미사가 없는 타입은 검사하지 못한다.
 * 기존 위반은 동결하지 않고 코드를 옮겨서 없앤다.
 */
@AnalyzeClasses(packages = "com.oinkoink", importOptions = ImportOption.DoNotIncludeTests.class)
class PackagePlacementRulesTest {

    private static final String BUSINESS_MODULES = "com.oinkoink.domain";
    private static final String OPEN_API_ANNOTATIONS = "io.swagger..";
    private static final String QUERY_CONTRACT_SUFFIX = "QueryRepository";

    /**
     * 하위 패키지 규칙을 적용한 모듈. S15P31A303-436의 MR마다 옮긴 모듈을 추가한다.
     * 다섯 모듈이 모두 들어오면 이 목록을 없애고 전체 모듈을 검사한다.
     */
    private static final List<String> APPLIED_MODULES =
        List.of("preparation", "notice", "member", "housingapplication");

    /** 응답 필드의 문서 애너테이션도 여기에 걸린다. 응답 타입은 application에 있기 때문이다. */
    @ArchTest
    static final ArchRule OPEN_API_ANNOTATIONS_ARE_USED_ONLY_IN_PRESENTATION = noClasses()
        .that().resideInAPackage(BUSINESS_MODULES + "..")
        .and().resideOutsideOfPackage(BUSINESS_MODULES + ".*.presentation..")
        .should().dependOnClassesThat().resideInAPackage(OPEN_API_ANNOTATIONS);

    /** 응답 본문은 서비스가 돌려준 application의 결과 DTO다. presentation에 응답 타입을 따로 두지 않는다. */
    @ArchTest
    static final ArchRule PRESENTATION_HAS_NO_RESPONSE_TYPES = noClasses()
        .that().resideInAPackage(BUSINESS_MODULES + ".*.presentation..")
        .should().haveSimpleNameEndingWith("Response");

    @ArchTest
    static void applicationResponsesResideInDtoResponse(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            classes()
                .that().resideInAPackage(application(module) + "..")
                .and().haveSimpleNameEndingWith("Response")
                .should().resideInAPackage(application(module) + ".dto.response")
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    @ArchTest
    static void applicationExceptionsResideInException(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            classes()
                .that().resideInAPackage(application(module) + "..")
                .and().haveSimpleNameEndingWith("Exception")
                .should().resideInAPackage(application(module) + ".exception")
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    /** HTTP 요청 DTO와 이름으로 구분하도록 서비스 입력은 모두 ServiceRequest로 끝난다. */
    @ArchTest
    static void applicationRequestsAreServiceRequestsInDtoRequest(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            classes()
                .that().resideInAPackage(application(module) + "..")
                .and().haveSimpleNameEndingWith("Request")
                .should().haveSimpleNameEndingWith("ServiceRequest")
                .andShould().resideInAPackage(application(module) + ".dto.request")
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    @ArchTest
    static void queryContractsResideInApplicationRoot(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            classes()
                .that().resideInAPackage(module(module) + "..")
                .and().areInterfaces()
                .and().haveSimpleNameEndingWith(QUERY_CONTRACT_SUFFIX)
                .should().resideInAPackage(application(module))
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    @ArchTest
    static void queryRepositoriesImplementAQueryContractInInfrastructure(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            classes()
                .that().resideInAPackage(module(module) + "..")
                .and().areNotInterfaces()
                .and().haveSimpleNameEndingWith(QUERY_CONTRACT_SUFFIX)
                .should().resideInAPackage(module(module) + ".infrastructure..")
                .andShould(implementAQueryContract())
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    /** Controller 안에 선언한 요청 record도 presentation 루트에 속하므로 여기에 걸린다. */
    @ArchTest
    static void presentationRequestsResideInDto(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            classes()
                .that().resideInAPackage(presentation(module) + "..")
                .and().haveSimpleNameEndingWith("Request")
                .should().resideInAPackage(presentation(module) + ".dto")
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    @ArchTest
    static void httpContractsAndExamplesResideInApi(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            classes()
                .that().resideInAPackage(presentation(module) + "..")
                .and().haveNameMatching(".*(Api|Examples)")
                .should().resideInAPackage(presentation(module) + ".api")
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    /** Controller와 예외 핸들러에는 문서 애너테이션을 달지 않는다. 문서는 presentation.api의 계약에 둔다. */
    @ArchTest
    static void presentationRootDoesNotUseOpenApiAnnotations(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            noClasses()
                .that().resideInAPackage(presentation(module))
                .should().dependOnClassesThat().resideInAPackage(OPEN_API_ANNOTATIONS)
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    /** 클래스와 메서드 어디에 붙여도 걸린다. 200이 아닌 응답은 ResponseEntity로 지정한다. */
    @ArchTest
    static void responseStatusAnnotationIsNotUsed(JavaClasses classes) {
        for (String module : APPLIED_MODULES) {
            noClasses()
                .that().resideInAPackage(module(module) + "..")
                .should().dependOnClassesThat().belongToAnyOf(ResponseStatus.class)
                .allowEmptyShould(true)
                .check(classes);
        }
    }

    /** 구현하는 조회 계약은 다른 모듈의 것이어도 된다. 앞 순서 모듈이 정의한 계약을 뒤 모듈이 구현할 수 있다. */
    private static ArchCondition<JavaClass> implementAQueryContract() {
        return new ArchCondition<>("implement a *" + QUERY_CONTRACT_SUFFIX + " interface of an application package") {
            @Override
            public void check(JavaClass repository, ConditionEvents events) {
                boolean implementsContract = repository.getAllRawInterfaces().stream()
                    .anyMatch(PackagePlacementRulesTest::isQueryContract);
                if (!implementsContract) {
                    events.add(SimpleConditionEvent.violated(repository,
                        repository.getName() + " does not implement a *" + QUERY_CONTRACT_SUFFIX
                            + " interface of an application package"));
                }
            }
        };
    }

    private static boolean isQueryContract(JavaClass type) {
        return type.getSimpleName().endsWith(QUERY_CONTRACT_SUFFIX)
            && type.getPackageName().startsWith(BUSINESS_MODULES + ".")
            && type.getPackageName().endsWith(".application");
    }

    private static String module(String module) {
        return BUSINESS_MODULES + "." + module;
    }

    private static String application(String module) {
        return module(module) + ".application";
    }

    private static String presentation(String module) {
        return module(module) + ".presentation";
    }
}
