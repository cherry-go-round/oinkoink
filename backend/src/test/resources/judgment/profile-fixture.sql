-- 판정 테스트의 회원 프로필(B1, -402) 픽스처. assessment-fixture.sql·record-fixture.sql 뒤에 넣는다.
-- 민수(kakao_subject 'minsu')는 온보딩을 마쳤다. 'nobody'는 온보딩을 마치지 않아 판정 전(NOT_EVALUATED)이다.
-- 칼럼 이름 = 카탈로그 키다. 거주지는 5자리 코드로 저장한다(온보딩 -331과 같음, 판정 요청에서는 이름으로 바뀐다).
-- 혼인 「아니요」라 혼인신고일은 해당 없음, 복지 자격은 「해당 없음」(빈 목록), 청약 납입 횟수는 넘어감(모름)이다.
-- 추가 정보·체크리스트 표는 행이 없어 모두 미입력이고, 자녀·세대원 행도 없다.

update housing.member
set profile_completed_at = timestamptz '2026-10-20 09:10:00+09'
where kakao_subject = 'minsu';

insert into housing.member_profile_basic (
    member_id,
    birth_date, birth_date_state,
    residence_sido, residence_sido_state,
    residence_sigungu, residence_sigungu_state,
    is_married_or_engaged, is_married_or_engaged_state,
    marriage_date_state,
    applicant_monthly_income, applicant_monthly_income_state, applicant_monthly_income_as_of,
    welfare_qualifications, welfare_qualifications_state,
    subscription_payment_count_state)
select member_id,
       date '1999-05-14', 'ANSWERED',
       '11000', 'ANSWERED',
       '11680', 'ANSWERED',
       false, 'ANSWERED',
       'NOT_APPLICABLE',
       2800000, 'ANSWERED', date '2026-10-20',
       '{}', 'NOT_APPLICABLE',
       'UNKNOWN'
from housing.member
where kakao_subject = 'minsu';
