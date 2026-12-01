"""묶음 분류(P3 ①②)와 추출 단위 묶기(P4). 파이프라인 ver1.3.

입력은 225가 만든 조항(공고문 + 같은 공고 버전의 Q&A·별표 문서)이고, LLM을 부르지 않는다.
- 단위: 기호 2단계(SH ○, LH ■)까지를 경계로 한 제목 아래 글. 5쪽을 넘으면 쪼개고, 300자 미만
  조각은 바로 뒤 형제 묶음에 합친다.
- 분류: 제목 경로 낱말(P3 ①). 안내로 나뉜 묶음에 금지 문형이 있으면 조건으로 올린다(P3 ②).
  저가 모델 걸러 올리기는 아직 하지 않는다. 서식·항목 설명·조회 안내·산정방법 제목은 조건
  낱말이 있어도 안내이고, 금지 문형으로 올린 묶음은 걸린 문장과 앞뒤만 넣는다(512).
- 참조(조건 묶음만): 공통 기준 절, 용어 정의, 같은 쪽 각주, 명시 참조(별표·붙임·Q&A·○쪽·
  "공고문(절 이름) 참고"). 데이터·안내 묶음에는 명시 참조만 붙인다. 못 찾은 명시 참조는
  `unresolved_refs`로 남기고, 그 말이 나온 조항을 근거로 쓴 규칙이 REF_UNRESOLVED가 된다.
- 공통 기준 절은 따로 추출하지 않고 다른 조건 묶음의 참조로만 넣는다(154).
- 서류 목록 절은 `DOC-{묶음}`, 전환 기준·중복 제한·공고 행동 조항은 공고당 1개씩 `CONVERSION`·
  `DUPLICATE`·`ACTIONS` 묶음으로 따로 뽑는다(286).
- 제목 낱말로 조건이 된 일정 표("■ 순위별 신청일정")는 `SCH-{묶음}`으로 데이터도 뽑는다(286).
"""

import logging
import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field, replace

from oinkoink_ai.parse.clause_kind import classify_clause_kind
from oinkoink_ai.parse.document import ClauseExtra
from oinkoink_ai.parse.sections import BOUNDARY_LEVEL, find_title_level
from oinkoink_ai.schema.codes import ClauseKind, DocumentKind, LocatorKind, SupplyFrame
from oinkoink_ai.schema.models import Clause

logger = logging.getLogger(__name__)

MAX_PAGES = 5
MIN_CHARS = 300  # 이보다 짧은 묶음은 바로 뒤 형제 묶음에 합친다
# 공급구분·계층 아래 항목 제목(①·가.·n-n·(n))은 짧아도 다음 항목 형제에 합치지 않는다(510 793
# "우선공급 > ③ 고령자"가 "④ 일반"에 붙었다). 유의사항 장의 "가. 청력을 잃은 사람"은 그대로 합친다
_ITEM_TITLE = re.compile(r"^\s*(?:[①-⑳]|[가-하]\s*\.|\d+\s*-\s*\d+|\(\s*\d+\s*\))")
_TRACK_PARENT = re.compile(r"우선\s*공급|일반\s*공급|주거\s*약자|계층")
_FOOTNOTE_TOP = 0.8  # 쪽 아래 이 높이 밑에서 시작하는 *·※ 블록을 그 쪽의 각주로 본다

# 안내 묶음을 조건으로 올리는 금지 문형(P3 ②). 신청·자격에 걸리는 문형만 본다(229).
# "불가"·"제외"·"중복" 낱말 하나만으로 올리면 서류 접수 방법("접수 불가")·산정 예외("가액에서
# 제외함")·동의서("중복입주 확인")까지 올라왔다(226 제주: 대상 12묶음 중 6개)
_PROHIBITION = re.compile(
    r"신청(?:이|은|을|이\s*모두)?\s*(?:할\s*수\s*없|불가(?!능))"
    r"|중복\s*신청|당첨\s*(?:취소|무효)|부적격|무효\s*처리"
    r"|(?:대상|범위|자격)에서\s*제외"
)
# 데이터 절에 든 순위 정의 줄(656 GH 국민임대 「2 공급일정」의 「※ 일반공급 순위 기준」
# 표: 「(1순위) 공고일 현재 안성시 거주자」·「(2순위) 주택청약종합저축에 가입하여 6회 이상
# 납입한 사람」). 괄호 순위 뒤에 자격 낱말이 오는 줄이 둘 이상이면 조건 묶음으로 올린다.
# 일정 칸「[1순위] '26.11.24.」은 대괄호라 걸리지 않는다
_RANK_DEFINITION = re.compile(
    r"[(（]\s*[1-9]\s*순\s*위\s*[)）][^\n|()（）]{0,40}?(?:거주|납입|가입|해당)"
)
_RANK_DEFINITION_MIN = 2
# 본문이 이미지 자리표시뿐인 조항(656: GH 신청 방법 화면 7개가 규칙이 됐다). 묶음 글·근거에 넣지
# 않는다. 묶음 나누기·짧은 단위 합치기는 그대로 둔다(뺀 채로 나누면 짧아진 일정 절이 뒤 절에
# 붙어 제목·일정 묶음을 잃었다, 개발셋 LH 행복 020916)
_IMAGE_ONLY = re.compile(r"^(?:\s*!\[[^\]\n]*\]\([^)\n]*\))+\s*$")
# 동의서·서식 절은 금지 문형이 있어도 올리지 않는다(동의 거부 시 불이익 안내는 판정 규칙이 아니다).
# 제목 낱말("자산")로 조건이 된 서식("[별지5] 기타 자산·부채 보유사실 확인서")도 안내로 돌린다(512).
# 띄어 쓴 서식 제목("확 약 서", "위 임 장")은 빈칸을 지우고 본다. "확인서류"는 서류 목록이다
_FORM_TITLE = re.compile(
    r"개인정보|민감정보|제3자제공|동의서|동의여부|서식|각서|별지|확인서(?!류)|위임장|확약서|서약서"
)
# 조건 낱말이 있어도 안내로 돌리는 제목(512). 항목 설명·자료 출처·조회 안내는 경로 어디에 있어도,
# 산정방법은 마지막 제목만 본다("자산보유기준 및 산정방법 > ■ 자산보유기준"은 기준표다).
# 499 개발셋 조건 입력의 약 30%였고, 기존 기록 29묶음에서 규칙 5개가 나왔는데 모두 합쳐 들어온
# 절(962 자동차가액 기준)이거나 되풀이였다. "무주택기간 산정 기준일"(무주택 예외)은 잡지 않는다
_GUIDE_TITLE = re.compile(r"항목\s*설명|자료\s*출처|조회\s*(?:안내|방법|절차)")
# 규칙이 나오지 않는 안내 장(864). 금지 문형이 있어도 조건 묶음으로 올리지 않는다. 행복주택
# 「10. 편의시설 설치 안내」의 「장애인 편의증진시설 중복 신청 필요 없음」이 「중복 신청」에 걸려
# 주거약자용 편의시설이 자격 규칙이 됐다(21098·21099). 「문의처」 장은 넣지 않는다. 그 아래로
# 「분양권등의 경우」 같은 부록 절(주택 소유 판정)이 이어지는 공고가 있다(개발셋 LH 20922 등)
_NO_RULE_CHAPTER = re.compile(r"편의(?:증진)?시설|시행자|시공(?:업체|사)")
# 분양전환 기준 장(869). 분양전환형 든든전세주택 「6 분양전환 시 기준 등」의 소득·자산 기준은
# 분양전환 대상자 검증용이고 입주자격과 무관하다(공고문 1쪽). 「분양전환형 든든전세(150호)」·
# 「(비분양전환)」처럼 장 제목에 든 공고 제목은 걸리지 않게 「시·기준·조건·자격·요건」이 바로
# 뒤에 올 때만 본다
_SALE_CONVERSION_CHAPTER = re.compile(r"(?<![비非])분양전환(?:시|기준|조건|자격|요건)")
_CALC_TITLE = re.compile(
    r"^[^가-힣]*(?:(?:소득|자산|재산|자동차\s*가액)[^>]{0,16})?산정\s*(?:방법|방식)\s*$"
)
_BLANK = re.compile(r"\s+")
# 금지 문형이 있어도 서류 제출·통보·동의 절차를 말하는 문장이면 판정 규칙이 아니다
# (서류요건·안내, 230). 229 제주 실측: "부적격자로 통보받은 날부터…"(주택 범위), "동의서를
# 제출하지 않으면 신청이 불가"(자산 산정 상세) 두 문장 때문에 규칙 0개 묶음 2개가 올라와
# 공고 크레딧의 35%를 썼다
# 「부적격 사유에 대한 소명의무는 신청자에게」도 절차다(512: 안내로 돌린 산정방법 묶음이 이 문장
# 하나로 다시 올라왔다)
_PROCEDURAL = re.compile(r"제출|통보|서류|동의|첨부|발급|소명")
# 서식(신청서·현황표)의 작성요령·서명 줄은 금지 문형이 있어도 조건이 아니다(524 전북: 「주택 및 자산
# 현황」 작성요령의 「입주자격에서 탈락될 수 있습니다」가 안내 절을 조건 묶음으로 올렸다)
_FORM_LINE = re.compile(r"작성\s*요령|기재\s*요령|작성\s*방법|\(\s*서\s*명|\(\s*인\s*\)")
# 문장 경계: "~다.", 글머리표, 조항 경계([C-… 줄).
# 조항 안의 줄바꿈은 문장 중간일 수 있어 끊지 않는다
_SENTENCE_END = re.compile(r"(?<=다\.)\s*|•|\n(?=\[C-)")
# 금지 문형으로 올린 묶음은 걸린 문장과 앞뒤 한 문장만 넣는다(512: 255묶음 102만 → 14만 자).
# 조항 id 줄은 남겨 근거를 그대로 쓴다. 글머리표는 문장 머리로 남긴다
_EXCERPT_SPLIT = re.compile(r"(?<=다\.)\s+|\s+(?=[•※])|\n")
_EXCERPT_CONTEXT = 1
_LINE_HEAD = re.compile(r"^(\s*\[[^\]]+\]\s?)(.*)$", re.DOTALL)
# 공통 기준 절: (묶음 글에 이 말이 나오면, 제목이 이 꼴인 절을 붙인다). 제목은 기호를 지우고 본다
_CRITERIA_LINKS = [
    (re.compile(r"월평균\s*소득|소득\s*기준"), re.compile(r"소득(?:자산|보유)?기준")),
    (re.compile(r"총\s*자산|자산\s*가액|자동차\s*가액|자산\s*기준"), re.compile(r"자산기준")),
    (re.compile(r"배점|가점"), re.compile(r"배점")),
]
# 기준 절 제목이 없을 때 붙이는 소득·자산 기준표(643): 머리 낱말, 가구원수 칸, 뺄 임대조건 표
_CRITERIA_TABLE_HEAD = re.compile(r"소득\s*기준|월평균\s*소득")
_HOUSEHOLD_SIZE_CELL = re.compile(r"\d\s*인\s*가구")
_RENT_TABLE = re.compile(r"보증금|임대료")
_CRITERIA_TABLE_MAX_CHARS = 3000
# 머리 칸이 이보다 길면 기준표가 아니다(GH 배점표는 첫 줄이 「⑨사회취약 계층 … 월평균소득 70%…」)
_CRITERIA_HEAD_CELL_MAX = 40
# 기준 절 자신(「소득 및 자산보유 기준」·「배점기준표」)에는 다른 절 기준표를 붙이지 않는다
_CRITERIA_OWN_TITLE = re.compile(r"(?:소득|자산|배점|가점).*기준|기준표")
_TABLE_RULE = re.compile(r"\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*")
_CRITERIA_TABLE_MAX = 3
# 서식을 가리키는 붙임 참조(643): 붙임 앞 이 글자 안에 서식 낱말이 있으면 서식 붙임이다
_FORM_REF_WORDS = re.compile(r"신청서|서명|동의서|작성|서식|확인서")
_FORM_REF_WINDOW = 20
# 공통 기준 절에서 뺄 제목: 갱신 할증 장의 "소득기준 초과"·"자산기준 초과"(510 793·992)
_NOT_CRITERIA_TITLE = re.compile(r"초과|갱신|할증")
# 용어는 짧게 잡는다. 길게 잡으면 "주택이란"의 용어가 "주택이"가 된다(510: 72개 공고 194묶음)
_DEFINITION = re.compile(r"[‘'\"“]?([가-힣A-Za-z]{2,12}?)[’'\"”]?\s*(?:이)?란\s")
# 정의 문장이 이보다 긴 조항에 있으면 붙이지 않는다(510). 재산 항목 표 전체(9천 자)·서식 동의서(3천
# 자)를 막는다. ※ 주석 여러 줄 조항(SH428 「'해당 세대'란」 약 1천 자)은 붙인다. 표는 더 짧게 자른다
_DEFINITION_MAX_CHARS = 3000
_DEFINITION_TABLE_MAX_CHARS = 800
_DEFINITION_IS = re.compile(
    r"[*＊※·\s]*([가-힣]{2,8}(?:\s?수)?)는\s.{0,40}?"
    r"(?:포함하여\s*산정|말합니다|을\s*말한다|[을를]\s*의미(?:하며|합니다|한다))"
)
_ROMAN = "ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ"
_APPENDIX = re.compile(r"별표\s*(\d+)")
# 별표·붙임 번호. "붙임1~4"처럼 범위면 번호마다 참조로 본다(512)
_APPENDIX_REF = re.compile(r"(별표|붙임)\s*(\d+)(?:\s*[~∼～]\s*(\d+))?")
_MAX_APPENDIX_RANGE = 15
_REF_PATTERNS = [
    # 번호 없는 "첨부된 Q&A를 참고"는 찾아 붙일 곳이 없어 참조로 보지 않는다(512 LH 7행)
    (re.compile(rf"(?:Q\s*&\s*A|질의\s*응답)\s*([{_ROMAN}]+\s*-\s*\d+)"), "Q&A"),
    # "20~25쪽"은 범위 전체를 찾는다(512). 끝 쪽만 잡으면 앞쪽 내용이 빠졌다
    (re.compile(r"(?:(\d{1,3})\s*[~∼～]\s*)?(\d{1,3})\s*쪽"), "쪽"),
    (re.compile(r"공고문\s*\(([^)]{2,40})\)\s*(?:을|를)?\s*참고"), "절 이름"),
]
_MAX_PAGE_RANGE = 3  # 넘으면 끝 쪽만 붙인다(512: 6쪽이면 308340 한 공고에 12만 자가 붙었다)
# 공고문 안에서 찾을 수 없는 별표(341): 「공공주택 특별법 시행규칙」 별표3처럼 법령을 가리키는 말.
# 반각 "｣"·"규칙"·"지침"·"제1조의2," 뒤 별표도 법령이다(512 LH 916·917·958·1017 26행)
# "제23조 및 별표6의4"처럼 조문과 「및·와·과」로 이은 별표도 법령이다(712 LH 인제서화 1032·1033)
_LAW_BEFORE_APPENDIX = re.compile(
    r"(?:[」｣]|시행령|시행\s*규칙|규칙|특별법|법률|지침|제\s*\d+\s*조(?:의\s*\d+)?\s*(?:,|및|와|과))"
    r"\s*[\[(]?\s*$"
)
# 법령 별표 바로 뒤에 이어 적은 별표("별표5의2, 별표6의4", 512 LH 993)
_APPENDIX_CHAIN = re.compile(r"^(?:의\s*\d+)?\s*(?:,|및|와|과)\s*$")
# 법령 별표 인용 중 기준이 공고에 적혀 있고 별표는 출처 표기뿐인 꼴(412). 이런 인용만 있는 조항은
# 법령 의존으로 표시하지 않는다(341 결정: 법령 내용이 있어야 계산될 때만 외부 의존).
# 별표 번호 뒤 「의 n」·「]」·「제n호」·「가목」까지를 인용으로 본다.
_LAW_CITE_TAIL = r"^(?:\s*의\s*\d+)?\s*[\]］]?\s*(?:제\s*\d+\s*호)?\s*(?:[가-힣]\s*목)?"
# ① 괄호 안 출처: "부양자(공공주택 특별법 시행규칙 별표3 사목)", "기준(… [별표3] ) - 월평균 소득 …"
_LAW_OPEN_PAREN = re.compile(r"[(（][^()（）\n]{0,40}$")
_LAW_CLOSE_PAREN = re.compile(_LAW_CITE_TAIL + r"\s*[)）]")
# ② 목마다 이름을 괄호로 붙임: "별표3 제1호 가목(생계․의료수급자), 다목(위안부피해자)"
_LAW_NAMED_ITEM = re.compile(
    r"^(?:\s*의\s*\d+)?\s*[\]］]?\s*(?:제\s*\d+\s*호)?\s*[가-힣]\s*목\s*[(（][^)）\n]{2,}[)）]"
)
# ③ 같은 조항 각주가 목을 풀어 씀: "…카목에 해당하는 자※ : 3점 ※ 가. 생계·의료급여 수급자"
_LAW_ITEM_FOOTNOTE = re.compile(r"※\s*가\s*[.)]")
# ④ 같은 문장이 공고문 안 절을 가리킴: "[별표 5의2]에 따른 … ( 「 6. 입주자격 … 」 참고)"
_LAW_SECTION_POINTER = re.compile(r"「\s*\d+\s*\.[^」\n]{1,40}」\s*(?:을|를)?\s*참[고조]")
# ⑤ 같은 문장이 공고 안의 값을 가리킴: "[별표4] 제3호 사목에 따라 … 기준비율에 다음의 값을 가산한
# 비율을 기준으로 판단합니다"(656 GH 국민임대, 값은 바로 다음 표). 「다음」·「아래」 뒤에
# 값·표·기준이 온다
_LAW_NOTICE_POINTER = re.compile(
    r"(?:다음|아래)\s*(?:의|과|와|에)?\s*(?:값|표|기준|비율|금액|구분|조건)"
)
# ⑥ 제목 줄에 근거만 붙임: "■ 공급 신청자격 * 공공주택특별법시행규칙 제23조 및 별표6의4 제1호"
# (712). 기호 제목 + 짧은 이름 + 「*」·「※」 뒤 법령 인용이 줄 끝까지 가고, 기준은 그 아래에 있다
_LAW_HEADING_NOTE_BEFORE = re.compile(r"^\s*[■□▪▫◆◇○●]\s*[^\n*※]{1,30}[*※]\s*[^\n*※]{0,60}$")
_LAW_HEADING_NOTE_AFTER = re.compile(_LAW_CITE_TAIL + r"\s*(?:\n|$)")
# ⑦ 인용 뒤 목마다 괄호 이름을 세워 풀어 씀: "…가목부터 마목, …카목에 해당하는 자 (가목) 「국민기초
# 생활보장법」 … (나목) 국가유공자 …"(800 GH 다산메트로3 배점). ③의 「※ 가.」와 같은 꼴이다
_LAW_ITEM_PAREN = re.compile(r"[(（]\s*가\s*목\s*[)）]")
# ⑧ 소득·자산 기준을 법령 별표로 밝혔지만 같은 묶음에 그 금액표가 있음(800). 두 꼴만 본다.
# 재계약·할증 안내(「별표 4호에 따른 본래 입주자격 요건으로 재계약 판단」)는 법령 내용이
# 필요해 남긴다
# - 제목 줄: 「■ 소득 및 자산 보유기준 * …별표3 제1호 나목, 차목에 해당하는 자」(LH 인제서화).
#   제목에 소득·자산이 있고 목 목록 뒤 「에 해당하는 자」로 줄이 끝나며, 금액표가 있어야 한다
# - 출생자녀 가산: 「[별표4]제3호사목에 따라 … 출생한 자녀가 있는 경우 … 소득기준 … 가산 비율을
#   적용」(GH 다산). 표에 가산 칸(「+10%」)이 있어야 한다
_LAW_INCOME_WORD = re.compile(r"소득|자산")
_LAW_ITEM_LIST_TAIL = re.compile(
    r"^(?:\s*의\s*\d+)?\s*[\]］]?\s*(?:제\s*\d+\s*호)?\s*[가-힣]\s*목(?:\s*[,·및]\s*[가-힣]\s*목)*"
    r"\s*에\s*해당하는\s*(?:자|사람)\s*(?:\n|$)"
)
_LAW_BONUS_WORDS = (re.compile(r"가산"), re.compile(r"출생|자녀"), re.compile(r"소득"))
_AMOUNT_TABLE_SIZE = re.compile(r"(\d)\s*인(?!\s*이상)")
_AMOUNT_TABLE_WON = re.compile(r"\d{1,3}(?:,\d{3}){2,}")
_AMOUNT_TABLE_BONUS = re.compile(r"\+\s*\d+\s*%")
_SENTENCE_END = re.compile(r"다\s*\.")
# 조항이 별표·붙임 자신의 제목으로 시작할 때 그 앞에 오는 글자(341): "[붙임1] 주택 소유여부…".
# 같은 줄 앞부분만 본다. 목차 줄과 표 칸("| [ 붙임 4] …")도 자기 제목이다(512 40행)
_APPENDIX_MARK_BEFORE = re.compile(r"^[\s|\[(<〈【]*$")
# 별표·붙임 표시가 제목으로 안 잡혔을 때 찾는 표시 블록(512 SH 303557 「별표1」은 표 뒤에 읽힘)
_APPENDIX_START = re.compile(r"^[\s|\[(<〈【]*(?:별표|붙임)\s*\d")
_TOC_LINE = re.compile(r"[.·…]{3,}\s*\d+\s*$")
# 붙임은 빈 서식이라(최대 6천 자) 찾으면 해소한 것으로만 두고 붙이지 않는다(512)
_NOT_ATTACHED = "찾았으나 서식 붙임이라 붙이지 않음"
# 절 이름 참조가 장 전체를 가리키면 붙이지 않고 참조 주제로 찾는다(550 SH 2차 행복
# 「4.신청자격및입주자선정방법」: 장 O4가 3만 자). 지금 공고들의 절 이름 참조는 5천 자 이하다
_SECTION_REF_MAX_CHARS = 8000
# 위 꼴이라도 뒤에 이 말이 오면 다른 별표·붙임을 가리키는 문장이다: "별표 3의 기준을 따릅니다"
_APPENDIX_REF_AFTER = re.compile(r"^[\s\])>〉】]*(?:의|에|을|를|와|과|및|참고|참조)")
# 데이터 묶음 중 뽑는 절(230): 일정·임대조건·공급. 서류 절은 S15P31A303-286이 뽑는다.
# 「모집개요」는 SH 수요자맞춤형이 일정·공급호수·임대가격을 모아 쓰는 장이다(596).
# 빈칸을 지운 제목으로 본다(613: 「1 공 급 개 요」·「1 . 모 집 개 요」)
_DATA_TARGET_TITLE = re.compile(
    r"일정|임대조건|임대료|보증금|임대대상|공급(?:개요|현황|대상|호수)|모집지역|지원한도|모집개요"
)
_DOC_TITLE = re.compile(r"서류|별표")
# 서류 목록 절(286). `_DOC_TITLE`은 별표·서류제출대상자 선정 절까지 잡아 건너뜀 표시에만 쓴다
_DOC_LIST_TITLE = re.compile(r"(?:제출|구비|첨부|입증|접수|기본|신청|심사)\s*서류")
# 안내로 분류된 서류 표(전북 "본인 확인서류", 김제 "계약체결 시 구비(제출)서류", SH "공통 제출").
# 안내 절은 "서류제출 방법"처럼 제목이 비슷한 것이 많아 서류 이름이 여럿 나올 때만 본다
_DOC_GUIDE_TITLE = re.compile(
    r"구비|제출\s*서류|확인\s*서류|공통\s*제출|방문"
    r"|(?:기본|추가|공통|보완|입증|준비|증빙)\s*서류"  # GH 780 「■ 기본서류」 표 26행(512)
)
_DOC_NAME = re.compile(r"신분증|인감|위임장|등본|증명서|확인서")
_MIN_DOC_NAMES = 3
# 계약 안내 절의 지참 서류 표(652 LH 020932 「ㅇ 현장 계약 (별도안내)」: 제목에 서류가 없다).
# 마지막 제목만 본다. 「계약주택」은 현장계약 확인서 양식 칸이다(GH 788 「2. 계약주택」)
_CONTRACT_TITLE = re.compile(r"계약(?!주택)")
# 서류 목록 절 아래 조건 묶음 「■ 신청자격 증명서」(652 영구임대: 순위별 증명서 표가 조건으로 갔다)
_DOC_PROOF_TITLE = re.compile(r"증명서|확인서|입증|증빙")
# 다른 묶음 안의 서류 목록 머리 줄(652 LH 61188 「예비입주자 제출서류」, 61206 「■ 일반공급 당첨자
# (예비입주자) 제출서류」, SH 311962 「■ 제출서류」). 제목으로 읽히지 않고 본문 줄이 됐다
_DOC_HEAD_MAX_CHARS = 80
_DOC_HEAD_AT = 30  # 빈칸 지운 머리 줄에서 서류 목록 제목이 시작하는 자리 상한
_DOC_HEAD_TABLE_WITHIN = 3  # 머리 줄 뒤 이 조항 수 안에 표가 있어야 한다
# 본문 문단 머리 줄은 뒤 목록 항목을 세지 않는다(806 LH 61190 「예비입주자 제출서류」
# 뒤 「- …」 안내 8줄 다음에 표). 제목 머리 줄은 세는다(제주 청년매입
# 「4 서류제출 대상자 접수서류 안내」 뒤 MyMy 그림 표)
_DOC_HEAD_SKIP_AFTER = "paragraph"
_DOC_HEAD_SKIPPED = "list"
_DOC_HEAD_SUFFIX = "-H"
# 머리 줄이 아닌 것: 주석 줄(「* 세대구성원의 범위를 확인하신 후 제출 서류 시 …」 LH 931), 서식 제목
# (「심사서류제출 신청서」 SH 299476), 제출 방법·작성 안내(「■ 심사서류 제출방법」 SH 310650)
_DOC_HEAD_NOTE = re.compile(r"^[※*]")
_DOC_HEAD_NOT_LIST = re.compile(r"^(?:제출)?(?:방법|기간|장소|주소|시|작성|확인|신청서|중)")
DOC_BUNDLE_PREFIX = "DOC-"
# 서류 절의 상위 제목 아래 공통 안내. "공고일 이후 발급한 서류만 인정"이 표 밖에 있다(제주 -0048)
_DOC_COMMON = re.compile(r"발급|미제출")
_DOC_COMMON_MAX_CHARS = 300  # 긴 안내(MyMy 소개 표)는 넣지 않는다
# 전환 기준 묶음(공고당 1개, 286): 공고문과 첨부에서 전환 문형이 있는 조항만 모은다. 제주는 한도가
# Q&A에만 있다. 없으면 부르지 않는다(규정이 없는 공고는 만들지 않는다)
CONVERSION_BUNDLE_ID = "CONVERSION"
CONVERSION_MAX_CHARS = 12000
_CONVERSION = re.compile(
    r"전환\s*(?:보증금|이율|이자율|한도)|보증금\s*전환|상호\s*전환"
    r"|보증금.{0,10}월\s*임대료.{0,12}전환|전환가능"
)
# 금액 기준 묶음(물색형 공고당 1개, 395): 지원한도·본인부담·금리·산정 예시 조항만 모은다
JEONSE_BUNDLE_ID = "JEONSE"
JEONSE_MAX_CHARS = 8000
_JEONSE = re.compile(
    r"지원\s*한도|지원\s*보증금|본인\s*부담|입주자\s*부담|금리|임대\s*조건\s*산정"
    r"|월\s*임\s*대\s*료.{0,40}(?:이자|×)"
)
# 임대기간 묶음(공고당 1개, 497): 최대 거주기간·계약기간·갱신 조항을 모은다. SH 행복은 임대조건
# 표가 아니라 「5-3 신청 시 유의사항 > O8 최대 거주기간 및 갱신계약」에 있어 lease_term이 비었다
LEASE_BUNDLE_ID = "LEASE"
LEASE_MAX_CHARS = 6000
_LEASE = re.compile(
    r"최대\s*거주\s*기간|(?:임대차|임대|계약)\s*기간[은는이]?\s*\d+\s*년"
    r"|\d+\s*년\s*단위로?\s*(?:계약을\s*)?(?:갱신|재계약)"
)
# 조건 묶음 안의 일정 표(286). 전북 "■ 순위별 신청일정"은 "순위" 때문에 조건 묶음이 되어 일정을 못
# 뽑았다. 분류를 바꾸면 규칙 묶음이 달라져 재생이 깨지므로 데이터 묶음을 하나 더 만든다
SCHEDULE_BUNDLE_PREFIX = "SCH-"
# SH "소득·자산 심사업무 처리 절차도"에만 "최종 당첨자 발표: 1. 29. 16시 이후"가 있다(411)
_SCHEDULE_TITLE = re.compile(r"일정|절차")
_DATE = re.compile(r"\d{1,2}\s*[.월]\s*\d{1,2}")
_RANK_TITLE = re.compile(r"\d\s*순위")
_MIN_SCHEDULE_DATES = 2
# 접수기간 절 제목(631). 표로만 적힌 접수기간은 「신청기간 :」 줄이 없어 안내 묶음(거창 933
# 「■ 접수기간 및 신청장소」)이 되거나, 짧아서 뒤 「■ 신청서류」 절과 합쳐져 서류 묶음
# (창원 944 B09)이 되어 건너뛰었다
_RECEIPT_TITLE = re.compile(r"(?:접수|신청)(?:기간|일정)")
# 중복 제한·공고 행동 묶음(공고당 1개씩, 286). 동의서("중복입주 확인")와 서류 목록 절은 보지 않는다
DUPLICATE_BUNDLE_ID = "DUPLICATE"
ACTIONS_BUNDLE_ID = "ACTIONS"
COLLECT_MAX_CHARS = 12000
_DUPLICATE = re.compile(
    r"중복\s*(?:신청|당첨|선정|계약)|(?:서류\s*제출|예비).{0,40}(?:타|다른).{0,20}(?:공고|주택).{0,20}"
    r"(?:신청|불가)|대기자\s*명부|동일\s*(?:유형|공고일).{0,30}(?:신청|불가|제한)"
    r"|모집공고일이\s*(?:같|동일)"
    # 860: 「1세대 2인 이상 청약 시 중복청약으로 부적격」, 「증평군 내 모집공고 2건 중 1건에
    # 한해 신청」. 「주택소유여부, 중복청약 등의 검증대상」처럼 낱말을 늘어놓은 정의 문장은 넣지
    # 않는다(상한에 닿아 진짜 중복 조항을 밀어냄, 개발셋 LH 10년 61188)
    r"|중복\s*청약(?!\s*(?:[,·]|등))|공고\s*\d+\s*건\s*중\s*\d+\s*건"
)
_ACTION = re.compile(
    r"서류\s*(?:제출|접수)\s*(?:기간|기한|일정|방법)|(?:동|호)\s*(?:지정|선택)"
    r"|계약\s*(?:기간|일정|체결(?!\s*일)|안내)|권리\s*분석|주택\s*물색"
    r"|입주\s*(?:지정|대기|안내|예정(?!일))"
)
# 안내 절 안의 일정 줄: "■ 신청기간 : …", "○ 서류심사대상자 발표 : …", "입주대상자 선정안내 : …"
# "- 발표일 : 2027. 1. 29.", "◦ 온라인(전자)계약 기간 : 2027. 2. 10. …"(487 SH 2차 행복 「◯ 당첨자
# 발표」). 「계약기간 : 2년」 같은 임대 조건은 날짜가 바로 뒤에 와야 올린다. 절차 안내 절의
# 「• 일정 : ‘26.10.19.(월) ~ 11.12.(목)」(812 익산)도 날짜가 바로 뒤에 와야 올린다
_SCHEDULE_LINE = re.compile(
    r"^[\s■□○◯▶▷•\-]*(?:신청|접수|청약|모집)\s*(?:기간|일정|일시)\s*[:：]"
    r"|(?:발표|선정\s*안내)\s*[:：]"
    r"|^[\s■□○◯▶▷•\-※]*일\s*정\s*[:：]\s*['‘’]?\d{2,4}\s*\.\s*\d{1,2}\s*\."
    r"|(?:발표\s*일|계약\s*(?:체결\s*)?(?:기간|일정|일시))\s*[:：]\s*['‘’]?\d{2,4}\s*\.\s*\d{1,2}\s*\.",
    re.MULTILINE,
)
# 데이터 묶음은 행마다 객체가 나와 출력이 길다(SH 임대 대상 표 5쪽·2만 자). 이보다 길면 조항
# 경계에서 나눈다. 조항 1개가 이보다 길면 그대로 둔다
DATA_MAX_CHARS = 8000
# 선정방식 묶음(공고당 1개, 230): 조건 묶음에서 선정 문형이 있는 본문 조항만 모은다. 조건·데이터
# 출력 형식이 GMS grammar 크기 제한에 닿아 선정방식을 따로 부른다(llm_models.LLMSelectionMethod)
SELECTION_BUNDLE_ID = "SELECTION"
# SH 행복주택(계층 5개)은 선정 조항이 약 2만 자다. 1.2만 자로 두면 뒤 계층(고령자·주거급여)이 잘렸다
SELECTION_MAX_CHARS = 30000
_SELECTION = re.compile(
    r"추첨|경합|다득점|동일\s*순위|입주자\s*선정|선정\s*(?:방법|순서|기준|방식)|순위\s*(?:변경|선택)"
    r"|예비\s*입주자.{0,30}(?:순번|자격|유지|소멸)|우선\s*공급.{0,20}\d+\s*%|미달.{0,10}(?:전환|공급)"
)
# 경로 전환 문형. 유의사항(안내 묶음)에만 나오는 공고가 있어(SH) 안내 묶음도 이 문형으로 본다(304)
_TRANSFER = re.compile(r"(?:탈락|낙첨|미달).{0,40}(?:일반\s*공급|전환)")
# 일반공급 안의 우선배정. 공급 개요 아래 안내 묶음에 있어 안내 묶음도 본다(860 LH 국민임대
# 「2세미만의 자녀 … 모집호수(공급형별)의 30퍼센트 범위 내 우선배정」)
_PRIORITY_SHARE = re.compile(
    r"우선\s*배정.{0,20}\d+\s*(?:%|퍼센트)|\d+\s*(?:%|퍼센트).{0,20}우선\s*배정"
)
# 절 제목(마지막 단계)이 이 꼴이면 그 절 조항을 모두 넣는다
# (순위표 행은 "1순위"뿐이라 문형으로 못 찾는다)
_SELECTION_TITLE = re.compile(r"순위|선정\s*(?:기준|방법|방식)|입주자\s*선정|경합|추첨")
# 안내 묶음이어도 이 제목 절은 선정방식에 넣는다. 「◯ 예비입주자」의 순번 유효기간
# (550 SH 2차 행복 C-0399)
_WAITLIST_TITLE = re.compile(r"^\W*예비\s*입주자\s*$")
_COLLECTED_BASES = (
    SELECTION_BUNDLE_ID,
    SCHEDULE_BUNDLE_PREFIX,
    DOC_BUNDLE_PREFIX,
    CONVERSION_BUNDLE_ID,
    JEONSE_BUNDLE_ID,
    LEASE_BUNDLE_ID,
    DUPLICATE_BUNDLE_ID,
    ACTIONS_BUNDLE_ID,
)
_QNA_QUESTION = re.compile(r"^\s*(\d{1,2})\s+\S")  # Q&A 질문 머리 "1 청년 매입임대주택 …"
_NOTE_MARK = re.compile(r"^\s*[*＊※]")
_TITLE_NOISE = re.compile(r"^[\s○◯■□▷▶•ㆍ·\-\d.)]+|[\s·ㆍ:]")
# 「X은 공고문(절 이름)을 참고」의 X(-401). 줄 머리 표시(※·*·•·◦) 뒤에서 시작한다
_REF_SUBJECT = re.compile(r"(?:^|[※*＊•◦]\s*)([^※*＊•◦.\n]{4,40}?)\s*(?:은|는)\s*공고문\s*\(")
_SUBJECT_TITLE_MAX = 40
# 주제 줄 아래에서 붙일 블록 수 상한. 넘으면 그 앞까지만 붙인다
_SUBJECT_MAX_BLOCKS = 8


@dataclass(frozen=True)
class SourceDocument:
    """파싱된 문서 1개(225 `ParseResult`의 조항과 처리용 칸)."""

    document_kind: DocumentKind
    clauses: list[Clause]
    extras: dict[str, ClauseExtra]


@dataclass(frozen=True)
class Attachment:
    clause_id: str
    reason: str


@dataclass(frozen=True)
class UnresolvedRef:
    kind: str  # 별표·붙임·Q&A·쪽·절 이름
    target: str
    reason: str
    from_clause_id: str  # 그 말이 나온 조항. 이 조항을 근거로 쓴 규칙이 REF_UNRESOLVED가 된다


@dataclass
class Bundle:
    """LLM에 넣는 추출 단위 1개."""

    bundle_id: str
    clause_kind: ClauseKind
    kind_basis: (
        str  # TITLE_WORDS(제목 낱말) · PROHIBITION(금지 문형으로 올림) · RANK(순위 정의, 656)
    )
    section_path: list[str]
    page_indexes: list[int]
    clause_ids: list[str]  # 본문 블록(하위 항목·표 행은 evidence_ids에)
    attachments: list[Attachment] = field(default_factory=list)
    unresolved_refs: list[UnresolvedRef] = field(default_factory=list)
    law_ref_clause_ids: frozenset[str] = frozenset()  # 법령 별표를 직접 인용한 조항·표 행(341)
    text: str = ""  # LLM에 넣는 렌더링 본문
    evidence_ids: frozenset[str] = frozenset()  # 근거로 쓸 수 있는 조항 id
    skip_reason: str | None = None  # 226이 조건 추출을 하지 않는 이유. None이면 추출 대상

    @property
    def is_extract_target(self) -> bool:
        return self.skip_reason is None

    @property
    def chars(self) -> int:
        return len(self.text)


class _Index:
    """여러 문서의 조항을 id·부모·제목으로 찾는다."""

    def __init__(self, documents: Sequence[SourceDocument]):
        self.clauses: dict[str, Clause] = {}
        self.extras: dict[str, ClauseExtra] = {}
        self.children: dict[str, list[str]] = {}
        self.blocks: dict[DocumentKind, list[list[Clause]]] = {}
        for document in documents:
            top: list[Clause] = []
            for clause in document.clauses:
                self.clauses[clause.clause_id] = clause
                self.extras[clause.clause_id] = document.extras.get(clause.clause_id, ClauseExtra())
                if clause.parent_clause_id:
                    self.children.setdefault(clause.parent_clause_id, []).append(clause.clause_id)
                elif not self.extras[clause.clause_id].is_page_furniture:
                    top.append(clause)
            self.blocks.setdefault(document.document_kind, []).append(top)

    def list_blocks(self, kind: DocumentKind) -> list[Clause]:
        return [c for blocks in self.blocks.get(kind, []) for c in blocks]

    def list_descendant_ids(self, clause_id: str) -> list[str]:
        return [clause_id, *self.children.get(clause_id, [])]


@dataclass
class _Unit:
    key: tuple[str, ...]
    clauses: list[Clause]

    @property
    def chars(self) -> int:
        return sum(len(c.text) for c in self.clauses)


def build_bundles(
    notice: SourceDocument,
    related: Sequence[SourceDocument] = (),
    *,
    supply_frame: SupplyFrame | None = None,
) -> list[Bundle]:
    """공고문을 묶음으로 나누고 참조를 붙인다. related는 같은 공고 버전의 Q&A·별표 문서다.

    물색형(`supply_frame`)만 금액 기준 묶음을 더한다(395). 다른 공고는 호출이 늘지 않는다.
    주택목록은 보지 않는다. 주택은 코드로 읽고(`extract.houses`), 모으기 묶음에 들어가면 행마다 같은
    문형(「전세형상호전환상한선」)이 걸려 공고문 조항을 상한에서 밀어낸다(514 SH 299476).
    """
    related = [s for s in related if s.document_kind != DocumentKind.HOUSE_LIST]
    index = _Index([notice, *related])
    units = _merge_short_units(_list_units(index.list_blocks(notice.document_kind)))
    titles = _index_titles(index, notice.document_kind)
    title_runs = _index_title_runs(index, notice.document_kind)
    definitions = _list_definitions(index, notice.document_kind)
    bundles = []
    image_only: list[Bundle] = []
    for n, unit in enumerate(units, 1):
        own_text = "\n".join(c.text for c in unit.clauses)
        kind, basis = _classify(list(unit.key), own_text)
        clauses = [c for c in unit.clauses if not _IMAGE_ONLY.match(c.text)]
        bundle = Bundle(
            bundle_id=f"B{n:02d}",
            clause_kind=kind,
            kind_basis=basis,
            section_path=list(unit.key),
            page_indexes=sorted({c.page_index for c in unit.clauses if c.page_index is not None}),
            clause_ids=[c.clause_id for c in clauses or unit.clauses],
        )
        if not clauses:
            image_only.append(bundle)
        _attach_references(
            bundle, index, titles, title_runs, definitions, own_text, notice.document_kind
        )
        bundles.append(bundle)
    _mark_skips(bundles)
    for bundle in image_only:
        bundle.skip_reason = "이미지뿐인 묶음(S15P31A303-656)"
    _promote_schedule_guides(bundles, index)
    bundles = _split_long_data(bundles, index)
    selection = _build_selection_bundle(bundles, index)
    documents = [
        *_build_schedule_bundles(bundles, index),
        *_build_doc_bundles(bundles, index, notice.document_kind),
    ]
    collected = [
        _build_collected_bundle(index, bundle_id, title, pattern, max_chars, skip)
        for bundle_id, title, pattern, max_chars, skip in (
            (CONVERSION_BUNDLE_ID, "전환 기준", _CONVERSION, CONVERSION_MAX_CHARS, False),
            (LEASE_BUNDLE_ID, "임대기간", _LEASE, LEASE_MAX_CHARS, True),
            (DUPLICATE_BUNDLE_ID, "중복 제한", _DUPLICATE, COLLECT_MAX_CHARS, True),
            (ACTIONS_BUNDLE_ID, "공고 행동", _ACTION, COLLECT_MAX_CHARS, True),
            *(
                [(JEONSE_BUNDLE_ID, "금액 기준", _JEONSE, JEONSE_MAX_CHARS, True)]
                if supply_frame == SupplyFrame.SEARCH
                else []
            ),
        )
    ]
    for bundle in [*bundles, *documents]:
        bundle.text = _render_bundle(bundle, index)
        bundle.evidence_ids = frozenset(
            cid
            for top in [*bundle.clause_ids, *(a.clause_id for a in bundle.attachments)]
            for cid in index.list_descendant_ids(top)
        )
    bundles += documents
    for bundle in collected:
        if bundle is not None:
            bundle.text = _render_collected(bundle, f"{bundle.section_path[0]}에 관한 조항", index)
            bundles.append(bundle)
    if selection is not None:
        selection.text = _render_collected(selection, "선정에 관한 조항", index)
        bundles.append(selection)
    return bundles


def _build_selection_bundle(bundles: list[Bundle], index: _Index) -> Bundle | None:
    """조건 묶음의 선정 문형·제목 조항과 안내 묶음의 전환·우선배정 문형, 예비입주자 절 조항을 모은
    선정방식 묶음(230, 304, 550, 860).

    없으면 None. 상한에 닿아도 안내 조항이 선정 조항을 밀어내지 않게 조건 묶음을 먼저 본다.
    """
    picked: list[str] = []
    total = 0
    for kind in (ClauseKind.CONDITION, ClauseKind.GUIDE):
        for bundle in bundles:
            if bundle.clause_kind != kind:
                continue
            for clause_id in bundle.clause_ids:
                ids = index.list_descendant_ids(clause_id)
                text = "\n".join(index.clauses[i].text for i in ids)
                path = index.clauses[clause_id].section_path
                wanted = bool(_TRANSFER.search(text) or _PRIORITY_SHARE.search(text))
                if kind == ClauseKind.CONDITION:
                    titled = bool(path) and bool(_SELECTION_TITLE.search(path[-1]))
                    wanted = wanted or titled or bool(_SELECTION.search(text))
                elif path and _WAITLIST_TITLE.match(path[-1]):
                    wanted = True
                if clause_id in picked or not wanted:
                    continue
                if total + len(text) > SELECTION_MAX_CHARS:
                    logger.warning("선정방식 묶음이 상한을 넘어 %s를 넣지 않음", clause_id)
                    continue
                picked.append(clause_id)
                total += len(text)
    if not picked:
        return None
    pages = {index.clauses[i].page_index for i in picked}
    return Bundle(
        bundle_id=SELECTION_BUNDLE_ID,
        clause_kind=ClauseKind.CONDITION,
        kind_basis=SELECTION_BUNDLE_ID,
        section_path=["선정방식"],
        page_indexes=sorted(p for p in pages if p is not None),
        clause_ids=picked,
        evidence_ids=frozenset(i for cid in picked for i in index.list_descendant_ids(cid)),
    )


def _build_schedule_bundles(bundles: list[Bundle], index: _Index) -> list[Bundle]:
    """제목이 일정이고 날짜가 있는 조건 묶음을 데이터 묶음으로도 만든다.

    일정 장 아래 순위별 묶음("01 | 공급 일정 > □ 일반공급 2순위")은 이어진 것끼리 하나로 모은다
    (512 SH 303557·309467). 쪽 배치 탓에 날짜가 순위 묶음과 어긋나(3순위 묶음엔 날짜가 없다)
    날짜는 모은 글로 센다.
    """
    groups: list[list[Bundle]] = []
    receipts = [r for r in (_build_receipt_bundle(b, index) for b in bundles) if r is not None]
    lines: list[Bundle] = []
    # 이미 데이터 추출 대상인 조항(일정 표 묶음 등)은 일정 줄 묶음에 다시 넣지 않는다
    covered = {
        i
        for b in bundles
        if b.clause_kind == ClauseKind.DATA and b.is_extract_target
        for cid in b.clause_ids
        for i in index.list_descendant_ids(cid)
    }
    for bundle in bundles:
        if bundle.clause_kind != ClauseKind.CONDITION or not bundle.section_path:
            continue
        if _SCHEDULE_TITLE.search(bundle.section_path[-1]):
            groups.append([bundle])
        elif _is_rank_schedule(bundle):
            previous = groups[-1] if groups else None
            if (
                previous
                and _is_rank_schedule(previous[-1])
                and previous[-1].section_path[:-1] == bundle.section_path[:-1]
                and bundles.index(previous[-1]) + 1 == bundles.index(bundle)
            ):
                previous.append(bundle)
            else:
                groups.append([bundle])
        elif (picked := _build_schedule_line_bundle(bundle, index, covered)) is not None:
            lines.append(picked)
    result = []
    for group in groups:
        first = group[0]
        clause_ids = [cid for bundle in group for cid in bundle.clause_ids]
        text = "\n".join(
            index.clauses[i].text for cid in clause_ids for i in index.list_descendant_ids(cid)
        )
        if len(_DATE.findall(text)) < _MIN_SCHEDULE_DATES:
            continue
        result.append(
            replace(
                first,
                bundle_id=f"{SCHEDULE_BUNDLE_PREFIX}{first.bundle_id}",
                clause_kind=ClauseKind.DATA,
                kind_basis=SCHEDULE_BUNDLE_PREFIX,
                section_path=first.section_path if len(group) == 1 else first.section_path[:-1],
                page_indexes=sorted({p for bundle in group for p in bundle.page_indexes}),
                clause_ids=clause_ids,
                attachments=[],
                unresolved_refs=[],
            )
        )
    return [*result, *receipts, *lines]


def _build_schedule_line_bundle(bundle: Bundle, index: _Index, covered: set[str]) -> Bundle | None:
    """조건 묶음 안의 일정 줄 조항만 일정 묶음으로 만든다(487 든든 B07).

    「6. 선정기준 > ■ 서류제출대상자 선정방법」 같은 선정 절이 「■ 서류제출대상자 선정 결과 : …
    (5.13 17:00 이후)」·「■ 입주대상자 선정안내 : 2026.7.7.(화) 이후」를 함께 적는다. 제목이 일정이
    아니어서 일정 묶음이 없었다. 일정 줄(`_SCHEDULE_LINE`)인 조항만 골라 날짜가 있으면 만든다.
    「이름 : 날짜」 줄이라 날짜 하나로 충분하다(제목으로 찾는 일정 묶음은 2개 이상).
    """
    picked = [
        cid
        for cid in bundle.clause_ids
        if cid not in covered
        and _SCHEDULE_LINE.search(
            "\n".join(index.clauses[i].text for i in index.list_descendant_ids(cid))
        )
    ]
    if not picked:
        return None
    text = "\n".join(
        index.clauses[i].text for cid in picked for i in index.list_descendant_ids(cid)
    )
    if not _DATE.search(text):
        return None
    pages = {index.clauses[cid].page_index for cid in picked}
    return replace(
        bundle,
        bundle_id=f"{SCHEDULE_BUNDLE_PREFIX}{bundle.bundle_id}",
        clause_kind=ClauseKind.DATA,
        kind_basis=SCHEDULE_BUNDLE_PREFIX,
        page_indexes=sorted(p for p in pages if p is not None),
        clause_ids=picked,
        attachments=[],
        unresolved_refs=[],
    )


def _build_receipt_bundle(bundle: Bundle, index: _Index) -> Bundle | None:
    """건너뛰는 데이터 묶음(서류 묶음 등) 안의 접수기간 절만 일정 묶음으로 만든다(631 944 B09)."""
    if bundle.clause_kind != ClauseKind.DATA or bundle.skip_reason is None:
        return None
    picked = [
        cid
        for cid in bundle.clause_ids
        if index.clauses[cid].section_path
        and _RECEIPT_TITLE.search(_BLANK.sub("", index.clauses[cid].section_path[-1]))
    ]
    if not picked:
        return None
    text = "\n".join(
        index.clauses[i].text for cid in picked for i in index.list_descendant_ids(cid)
    )
    if len(_DATE.findall(text)) < _MIN_SCHEDULE_DATES:
        return None
    pages = {index.clauses[cid].page_index for cid in picked}
    return replace(
        bundle,
        bundle_id=f"{SCHEDULE_BUNDLE_PREFIX}{bundle.bundle_id}",
        kind_basis=SCHEDULE_BUNDLE_PREFIX,
        section_path=list(index.clauses[picked[0]].section_path),
        page_indexes=sorted(p for p in pages if p is not None),
        clause_ids=picked,
        attachments=[],
        unresolved_refs=[],
        skip_reason=None,
    )


def _is_rank_schedule(bundle: Bundle) -> bool:
    """일정 장 아래 "N순위" 절. 제목 낱말 "순위" 때문에 조건 묶음이 됐다."""
    return bool(
        _RANK_TITLE.search(bundle.section_path[-1])
        and any(_SCHEDULE_TITLE.search(title) for title in bundle.section_path[:-1])
    )


def _build_doc_bundles(
    bundles: list[Bundle], index: _Index, notice_kind: DocumentKind
) -> list[Bundle]:
    """서류 목록 절마다 서류 추출 묶음을 만든다.

    참조는 상위 제목의 공통 안내만 붙인다(명시 참조인 별표 1은 4만 자가 넘는다).
    서류 목록이 아닌 묶음 안에 서류 목록 머리 줄이 있으면 그 줄부터 묶음 끝까지를 서류 묶음으로
    하나 더 만든다(652). 원래 묶음은 그대로 둔다.
    """
    result = []
    for bundle in bundles:
        if _is_doc_list(bundle, index):
            picked = bundle
            bundle_id = f"{DOC_BUNDLE_PREFIX}{bundle.bundle_id}"
        elif (tail := _list_doc_head_tail(bundle, index)) is not None:
            picked = replace(bundle, clause_ids=tail)
            bundle_id = f"{DOC_BUNDLE_PREFIX}{bundle.bundle_id}{_DOC_HEAD_SUFFIX}"
        else:
            continue
        result.append(
            replace(
                picked,
                bundle_id=bundle_id,
                kind_basis=DOC_BUNDLE_PREFIX,
                attachments=_list_doc_common(bundle, index, notice_kind),
                unresolved_refs=[],
                skip_reason=None,
            )
        )
    return result


def _list_doc_head_tail(bundle: Bundle, index: _Index) -> list[str] | None:
    """서류 목록 머리 줄부터 묶음 끝까지의 조항. 없으면 None.

    머리 줄은 짧고 앞부분에 서류 목록 제목이 있으며, 바로 뒤 몇 조항 안에 표가 있다. 머리 줄이
    본문 문단이면 그 사이의 목록 항목은 세지 않는다(806). 뒤 조항에 서류 이름이 여럿 나올 때만
    본다. 서식 절은 보지 않는다. 유의사항 문장(「제출서류 미비 시 …」)이 머리 줄로 잡히지 않게
    한다.
    """
    if not bundle.section_path or _is_form_title(bundle.section_path[-1]):
        return None
    for n, clause_id in enumerate(bundle.clause_ids):
        text = index.clauses[clause_id].text.strip()
        compact = _BLANK.sub("", text)
        found = _DOC_LIST_TITLE.search(compact)
        if len(text) > _DOC_HEAD_MAX_CHARS or found is None or found.start() > _DOC_HEAD_AT:
            continue
        rest = compact[found.end() :]
        if _DOC_HEAD_NOTE.match(compact) or _DOC_HEAD_NOT_LIST.match(rest):
            continue
        tail = bundle.clause_ids[n:]
        after = tail[1:]
        if index.extras[clause_id].category == _DOC_HEAD_SKIP_AFTER:
            after = [cid for cid in after if index.extras[cid].category != _DOC_HEAD_SKIPPED]
        near = after[:_DOC_HEAD_TABLE_WITHIN]
        if not any(index.extras[cid].category == "table" for cid in near):
            continue
        names = "\n".join(
            index.clauses[i].text for cid in tail for i in index.list_descendant_ids(cid)
        )
        if len(_DOC_NAME.findall(names)) >= _MIN_DOC_NAMES:
            return tail
    return None


def _list_doc_common(bundle: Bundle, index: _Index, notice_kind: DocumentKind) -> list[Attachment]:
    """제목 경로가 이 묶음 경로의 앞부분인 조항 중 발급·미제출을 말하는 짧은 안내."""
    path = bundle.section_path
    return [
        Attachment(clause.clause_id, "서류 절 공통 안내")
        for clause in index.list_blocks(notice_kind)
        if clause.section_path
        and len(clause.section_path) < len(path)
        and path[: len(clause.section_path)] == clause.section_path
        and len(clause.text) <= _DOC_COMMON_MAX_CHARS
        and _DOC_COMMON.search(clause.text)
    ]


def _is_doc_list(bundle: Bundle, index: _Index) -> bool:
    """건너뛴 서류 묶음은 제목 경로로, 조건 묶음은 마지막 제목으로 본다(전북 "추가 입증서류").

    제목은 빈칸을 지우고 본다(652 SH 311965 「접 수서 류 안 내」). 조건 묶음은 서류 목록 절 아래
    증명서 절도 서류다(652 영구임대 「6. 신청서류 > ■ 신청자격 증명서」). 안내 묶음은 계약 절도
    서류 이름이 여럿이면 서류다(652 LH 020932 「현장 계약」).
    """
    path = [_BLANK.sub("", title) for title in bundle.section_path]
    if bundle.clause_kind == ClauseKind.DATA and (bundle.skip_reason or "").startswith("서류"):
        return bool(_DOC_LIST_TITLE.search(" ".join(path)))
    if bundle.clause_kind == ClauseKind.CONDITION and path:
        if _DOC_LIST_TITLE.search(path[-1]):
            return True
        return bool(_DOC_PROOF_TITLE.search(path[-1])) and any(
            _DOC_LIST_TITLE.search(title) for title in path[:-1]
        )
    if bundle.clause_kind == ClauseKind.GUIDE and path:
        last = path[-1]
        if _is_form_title(last):
            return False
        if not _DOC_GUIDE_TITLE.search(last) and not _CONTRACT_TITLE.search(last):
            return False
        text = "\n".join(index.clauses[i].text for i in _list_own_ids(bundle, index))
        return len(_DOC_NAME.findall(text)) >= _MIN_DOC_NAMES
    return False


def _list_own_ids(bundle: Bundle, index: _Index) -> list[str]:
    return [i for cid in bundle.clause_ids for i in index.list_descendant_ids(cid)]


def _build_collected_bundle(
    index: _Index,
    bundle_id: str,
    title: str,
    pattern: re.Pattern[str],
    max_chars: int,
    skip_forms: bool,
) -> Bundle | None:
    """문형이 있는 조항을 공고문·첨부에서 모은다. 공고문을 먼저 봐 상한에 밀리지 않는다.

    `skip_forms`면 동의서·서식 절과 서류 목록 절은 보지 않는다. 없으면 None(부르지 않는다).
    상한은 글 조항으로 먼저 채우고 표는 남은 만큼만 넣는다. 큰 표가 규칙 문장을 밀어내지 않게
    한다(514 LH 963: 임대 표가 들어오며 전환 이율 조항이 빠졌다). 넣은 조항은 문서 순서로 둔다.
    """
    found: list[tuple[bool, int, str, int]] = []  # (표인지, 순서, 조항 id, 글자 수)
    for groups in index.blocks.values():
        for group in groups:
            for clause in group:
                path = " ".join(clause.section_path)
                if skip_forms and (
                    _is_form_path(clause.section_path) or _DOC_LIST_TITLE.search(path)
                ):
                    continue
                ids = index.list_descendant_ids(clause.clause_id)
                text = "\n".join(index.clauses[i].text for i in ids)
                if pattern.search(text):
                    is_table = index.extras[clause.clause_id].category == "table"
                    found.append((is_table, len(found), clause.clause_id, len(text)))
    picked: list[tuple[int, str]] = []
    total = 0
    for _, order, clause_id, size in sorted(found):
        if total + size > max_chars:
            logger.warning("%s 묶음이 상한을 넘어 %s를 넣지 않음", title, clause_id)
            continue
        picked.append((order, clause_id))
        total += size
    clause_ids = [clause_id for _, clause_id in sorted(picked)]
    if not clause_ids:
        return None
    pages = {index.clauses[i].page_index for i in clause_ids}
    return Bundle(
        bundle_id=bundle_id,
        clause_kind=ClauseKind.DATA,
        kind_basis=bundle_id,
        section_path=[title],
        page_indexes=sorted(p for p in pages if p is not None),
        clause_ids=clause_ids,
        evidence_ids=frozenset(i for cid in clause_ids for i in index.list_descendant_ids(cid)),
    )


def _render_collected(bundle: Bundle, title: str, index: _Index) -> str:
    """조항마다 원래 절 제목을 붙인다(계층·공급구분을 알아야 경로를 고른다)."""
    lines = [f"## {bundle.bundle_id} {title}"]
    section: list[str] | None = None
    for clause_id in bundle.clause_ids:
        path = index.clauses[clause_id].section_path
        if path != section:
            lines.append(f"### {' > '.join(path) or '(제목 없음)'}")
            section = path
        lines += _render_clause(clause_id, index, indent="")
    return "\n".join(lines)


def relabel_clause_kinds(clauses: Iterable[Clause], bundles: Sequence[Bundle]) -> list[Clause]:
    """묶음 분류로 본문 조항(하위 항목·표 행 포함)의 clause_kind를 덮어쓴다(P3).

    선정방식·서류·전환 기준 묶음은 다른 묶음의 조항을 쓰므로 보지 않는다(안내 조항이 조건으로
    덮인다).
    """
    kind_of: dict[str, ClauseKind] = {}
    for bundle in bundles:
        if bundle.kind_basis in _COLLECTED_BASES:
            continue
        for cid in bundle.clause_ids:
            kind_of[cid] = bundle.clause_kind
    result = []
    for clause in clauses:
        kind = kind_of.get(clause.parent_clause_id or clause.clause_id)
        result.append(clause.model_copy(update={"clause_kind": kind}) if kind else clause)
    return result


# 묶음 단위


def _boundary_key(section_path: list[str]) -> tuple[str, ...]:
    """○·■ 단계까지를 묶음 경계로 쓴다."""
    for i, title in enumerate(section_path):
        if find_title_level(title) == BOUNDARY_LEVEL:
            return tuple(section_path[: i + 1])
    return tuple(section_path)


def _list_units(blocks: list[Clause]) -> list[_Unit]:
    units: list[_Unit] = []
    for clause in blocks:
        key = _boundary_key(clause.section_path)
        current = units[-1] if units else None
        first_page = current.clauses[0].page_index if current else None
        too_long = (
            first_page is not None
            and clause.page_index is not None
            and clause.page_index - first_page + 1 > MAX_PAGES
        )
        if current is None or current.key != key or too_long:
            units.append(_Unit(key=key, clauses=[]))
        units[-1].clauses.append(clause)
    return units


def _merge_short_units(units: list[_Unit]) -> list[_Unit]:
    """300자 미만 조각을 바로 뒤 형제(같은 상위 제목 아래) 묶음 앞에 붙인다."""
    merged: list[_Unit] = []
    pending: list[Clause] = []
    for i, unit in enumerate(units):
        unit.clauses = pending + unit.clauses
        pending = []
        following = units[i + 1] if i + 1 < len(units) else None
        parent = unit.key[:-1]
        if (
            unit.chars < MIN_CHARS
            and following
            and following.key[: len(parent)] == parent
            and not _is_sibling_item(unit, following)
            and not (_is_guide_path(following.key) and not _is_guide_path(unit.key))
        ):
            pending = unit.clauses
            continue
        merged.append(unit)
    return merged


def _is_sibling_item(unit: _Unit, following: _Unit) -> bool:
    """공급구분·계층 아래 같은 단계의 항목(①·가.·n-n·(n))이다. 경로가 달라 합치면 안 된다."""
    return (
        bool(unit.key and following.key)
        and len(unit.key) == len(following.key)
        and any(_TRACK_PARENT.search(title) for title in unit.key[:-1])
        and bool(_ITEM_TITLE.match(unit.key[-1]))
        and bool(_ITEM_TITLE.match(following.key[-1]))
    )


def _classify(section_path: list[str], own_text: str) -> tuple[ClauseKind, str]:
    kind = classify_clause_kind(section_path)
    is_form = _is_form_path(section_path)
    if kind == ClauseKind.CONDITION and _is_guide_path(section_path):
        kind = ClauseKind.GUIDE
    chapter = _BLANK.sub("", section_path[0]) if section_path else ""
    if _SALE_CONVERSION_CHAPTER.search(chapter):
        return ClauseKind.GUIDE, "SALE_CONVERSION"
    no_rule = bool(_NO_RULE_CHAPTER.search(chapter))
    if kind == ClauseKind.GUIDE and not is_form and not no_rule and _has_prohibition(own_text):
        return ClauseKind.CONDITION, "PROHIBITION"
    if kind == ClauseKind.DATA and len(_RANK_DEFINITION.findall(own_text)) >= _RANK_DEFINITION_MIN:
        return ClauseKind.CONDITION, "RANK"  # 656: 일정 장 안의 순위 기준 표
    return kind, "TITLE_WORDS"


def _is_form_title(title: str) -> bool:
    return bool(_FORM_TITLE.search(_BLANK.sub("", title)))


def _is_form_path(section_path: Sequence[str]) -> bool:
    return any(_is_form_title(title) for title in section_path)


def _is_guide_path(section_path: Sequence[str]) -> bool:
    """규칙이 거의 없는 안내 제목(서식·항목 설명·조회 안내·산정방법) 아래 절인지(512)."""
    return (
        _is_form_path(section_path)
        or any(_GUIDE_TITLE.search(title) for title in section_path)
        or bool(section_path and _CALC_TITLE.search(_normalize_title(section_path[-1])))
    )


def _has_prohibition(text: str) -> bool:
    """신청·자격을 막는 문장이 하나라도 있는지. 절차(제출·통보·동의) 문장·서식 줄은 세지 않는다."""
    text = "\n".join(line for line in text.split("\n") if not _FORM_LINE.search(line))
    return any(_is_prohibition(sentence) for sentence in _SENTENCE_END.split(text))


# 참조


def _normalize_title(title: str) -> str:
    return _TITLE_NOISE.sub("", title)


def _index_titles(index: _Index, notice_kind: DocumentKind) -> dict[str, list[str]]:
    """제목 글 → 그 제목 아래 공고문 블록 id(읽기 순서)."""
    titles: dict[str, list[str]] = {}
    for clause in index.list_blocks(notice_kind):
        for title in clause.section_path:
            titles.setdefault(title, []).append(clause.clause_id)
    return titles


@dataclass(frozen=True)
class _TitleRun:
    """같은 제목 아래 연속한 공고문 블록. 같은 제목이 다시 나오면 다른 구간이다."""

    parent: tuple[str, ...]  # 그 제목 위 경로
    start: int  # 읽기 순서 위치
    end: int
    clause_ids: tuple[str, ...]


def _index_title_runs(index: _Index, notice_kind: DocumentKind) -> dict[str, list[_TitleRun]]:
    """제목 글 → 그 제목 아래 연속 구간들(510). 992는 우선·일반에 같은 「신청가능 소득ㆍ자산기준」이
    있고, 960·298109는 계층마다 「배점」이 있다. 제목 글로만 묶으면 모두 한 기준이 된다."""
    open_runs: dict[str, list[str]] = {}
    started: dict[str, tuple[tuple[str, ...], int]] = {}
    runs: dict[str, list[_TitleRun]] = {}

    def close(title: str, end: int) -> None:
        parent, start = started.pop(title)
        runs.setdefault(title, []).append(
            _TitleRun(parent, start, end, tuple(open_runs.pop(title)))
        )

    blocks = index.list_blocks(notice_kind)
    for position, clause in enumerate(blocks):
        path = clause.section_path
        for title in [t for t in open_runs if t not in path]:
            close(title, position - 1)
        for depth, title in enumerate(path):
            if title not in open_runs:
                open_runs[title] = []
                started[title] = (tuple(path[:depth]), position)
            open_runs[title].append(clause.clause_id)
    for title in list(open_runs):
        close(title, len(blocks) - 1)
    return runs


def _find_nearest_run(runs: list[_TitleRun], path: list[str], position: int) -> _TitleRun:
    """묶음과 위 경로가 가장 많이 겹치는 구간, 같으면 읽기 순서로 가장 가까운 구간."""

    def shared(run: _TitleRun) -> int:
        return next(
            (i for i, (a, b) in enumerate(zip(run.parent, path, strict=False)) if a != b),
            min(len(run.parent), len(path)),
        )

    def distance(run: _TitleRun) -> int:
        return max(run.start - position, position - run.end, 0)

    return min(runs, key=lambda r: (-shared(r), distance(r)))


def _list_definitions(index: _Index, notice_kind: DocumentKind) -> list[tuple[str, str]]:
    """정의 문장: (용어, 출처 조항 id). 재분할 항목에 있으면 항목 id."""
    sources = []
    for clause in index.list_blocks(notice_kind):
        children = index.children.get(clause.clause_id, [])
        items = [i for i in children if "-i" in i]
        both = (_DEFINITION, _DEFINITION_IS)
        if not items and not _is_short_definition_source(clause.text):
            # 긴 표는 행마다 「…는 …를 의미하며」 꼴만 본다(622: 영구임대 소득 행 출생자녀, 559자).
            # 「…란」 꼴은 보지 않는다. 재산 항목 표 행의 「주택이란」이 모든 묶음에 붙는다(510)
            rows = [i for i in children if "-r" in i]
            sources += [(i, index.clauses[i].text, (_DEFINITION_IS,)) for i in rows]
            if rows:
                continue
        sources += [(i, index.clauses[i].text, both) for i in items] or [
            (clause.clause_id, clause.text, both)
        ]
    definitions = []
    for source_id, text, patterns in sources:
        for line in re.split(r"\n|(?=※)|(?=＊)", text):
            for pattern in patterns:
                match = pattern.search(line)
                if match and _is_short_definition_source(text):
                    definitions.append((match.group(1).replace(" ", ""), source_id))
    return definitions


def _is_short_definition_source(text: str) -> bool:
    limit = _DEFINITION_TABLE_MAX_CHARS if "|" in text else _DEFINITION_MAX_CHARS
    return len(text) <= limit


def _attach_references(
    bundle: Bundle,
    index: _Index,
    titles: dict[str, list[str]],
    title_runs: dict[str, list[_TitleRun]],
    definitions: list[tuple[str, str]],
    own_text: str,
    notice_kind: DocumentKind,
) -> None:
    own = set(bundle.clause_ids)
    positions = {c.clause_id: i for i, c in enumerate(index.list_blocks(notice_kind))}

    def add(clause_id: str, reason: str) -> None:
        top = index.clauses[clause_id].parent_clause_id or clause_id
        if top in own or any(a.clause_id == clause_id for a in bundle.attachments):
            return
        bundle.attachments.append(Attachment(clause_id, reason))

    if bundle.clause_kind == ClauseKind.CONDITION:
        # 금지 문형으로 올린 안내 절에는 기준 절을 붙이지 않는다(510). 같은 제목이 여러 번 나오면
        # 경로가 가장 많이 겹치고 가까운 구간 하나만 붙인다(992 우선·일반 기준, 960 계층별 배점)
        position = positions.get(bundle.clause_ids[0], 0)
        for trigger, heading in _CRITERIA_LINKS:
            if bundle.kind_basis == "PROHIBITION" or not trigger.search(own_text):
                continue
            for title, runs in title_runs.items():
                name = _normalize_title(title)
                if not heading.search(name) or _NOT_CRITERIA_TITLE.search(name):
                    continue
                run = _find_nearest_run(runs, bundle.section_path, position)
                if own & set(run.clause_ids):
                    continue
                for cid in run.clause_ids:
                    add(cid, f"공통 기준 절「{title}」")
        # 기준 절 제목이 없으면 다른 절의 소득·자산 기준표만 붙인다(643: SH 도전숙은 기준표가
        # 신청자격 절 안에 있어, 선정기준 묶음이 「기준표 없음」으로 순위에서 소득을 뺐다)
        if (
            bundle.kind_basis != "PROHIBITION"
            and _CRITERIA_LINKS[0][0].search(own_text)
            and not any(a.reason.startswith("공통 기준 절") for a in bundle.attachments)
            and not any(
                _CRITERIA_OWN_TITLE.search(_normalize_title(t)) for t in bundle.section_path
            )
        ):
            for cid in _find_criteria_tables(index, notice_kind, own):
                add(cid, "다른 절의 소득·자산 기준표")
        # 붙인 공통 기준 절의 용어도 본다(622: 영구임대 B12는 붙인 기준표에만 「출생자녀수」가 있다)
        criteria = [index.clauses[a.clause_id].text for a in bundle.attachments]
        flat = re.sub(r"\s+", "", "\n".join([own_text, *criteria]))
        for term, source_id in definitions:
            if term in flat:
                add(source_id, f"정의「{term}」")
        pages = set(bundle.page_indexes)
        for clause in index.list_blocks(notice_kind):
            bbox = clause.bbox
            if (
                clause.page_index in pages
                and _NOTE_MARK.match(clause.text)
                and bbox is not None
                and bbox[1] >= _FOOTNOTE_TOP
            ):
                add(clause.clause_id, "같은 쪽 각주")
    # 명시 참조는 본문과, 위에서 붙인 조항(한 단계)에서 찾는다
    for source_id in [*bundle.clause_ids, *(a.clause_id for a in bundle.attachments)]:
        for kind, target in _find_explicit_refs(index.clauses[source_id].text):
            found, why = _resolve_ref(kind, target, index, titles, notice_kind)
            reason = f"명시 참조 {kind} {target}"
            subject = _find_ref_subject(index.clauses[source_id].text) if kind == "절 이름" else ""
            if not found and subject:
                found = _resolve_ref_subject(subject, index, notice_kind)
                reason = f"명시 참조 {kind} {target}의 주제「{subject}」"
            if why != _NOT_ATTACHED:
                for cid in found:
                    add(cid, reason)
            if (
                not found
                and kind == "붙임"
                and _is_form_appendix_ref(index.clauses[source_id].text, target)
            ):
                continue  # 서식 붙임은 찾아도 붙이지 않는다(512). 못 찾아도 규칙에 영향 없음(643)
            if not found:
                bundle.unresolved_refs.append(UnresolvedRef(kind, target, why, source_id))
    sources = {*bundle.clause_ids, *(a.clause_id for a in bundle.attachments)}
    texts = {
        clause_id: clause.text
        for clause_id, clause in index.clauses.items()
        if clause_id in sources or clause.parent_clause_id in sources
    }
    tables = _find_amount_tables(texts.values())
    bundle.law_ref_clause_ids = frozenset(
        clause_id for clause_id, text in texts.items() if _cites_law_appendix(text, tables)
    )


def _find_criteria_tables(index: _Index, notice_kind: DocumentKind, own: set[str]) -> list[str]:
    """공고문의 소득·자산 기준표 조항(643).

    표 머리에 「소득 기준」·「월평균소득」이 있고 「n인 가구」 칸이 있는 표만 본다.
    임대보증금·임대료 표는 머리에 소득 구간이 있어도 기준표가 아니다.
    """
    found: list[str] = []
    for clause in index.list_blocks(notice_kind):
        top = clause.parent_clause_id or clause.clause_id
        text = clause.text
        if top in own or not text.lstrip().startswith("|") or len(text) > _CRITERIA_TABLE_MAX_CHARS:
            continue
        # 머리 줄(첫 줄과 구분선 뒤 첫 줄)만 본다. 순위·서류 표는 본문 칸에 「월평균소득」이 있다
        rows = [line for line in text.strip().splitlines() if not _TABLE_RULE.fullmatch(line)]
        head = "\n".join(rows[:2])
        cells = [cell.strip() for cell in rows[0].strip().strip("|").split("|")]
        if (
            not _CRITERIA_TABLE_HEAD.search(rows[0])
            or any(len(cell) > _CRITERIA_HEAD_CELL_MAX for cell in cells)
            or not _HOUSEHOLD_SIZE_CELL.search(head)
            or _RENT_TABLE.search(head)
        ):
            continue
        found.append(clause.clause_id)
    return found[:_CRITERIA_TABLE_MAX]


def _is_form_appendix_ref(text: str, target: str) -> bool:
    """「(신청서 서명, 붙임1 참조)」처럼 서식을 가리키는 붙임 참조(643).

    붙임 앞 같은 괄호·문장 안에서 서식 낱말을 찾는다.
    """
    for match in re.finditer(rf"붙임\s*{re.escape(target)}(?!\d)", text):
        before = text[max(0, match.start() - _FORM_REF_WINDOW) : match.start()]
        before = re.split(r"[)）\n]|다\s*\.", before)[-1]
        if _FORM_REF_WORDS.search(before):
            return True
    return False


def _find_ref_subject(text: str) -> str:
    """「X은 공고문(절 이름)을 참고」의 X. 절 이름으로 못 찾을 때 X로 조항을 찾는다(-401)."""
    for line in text.splitlines():
        match = _REF_SUBJECT.search(line)
        if match:
            return match.group(1).strip()
    return ""


def _resolve_ref_subject(subject: str, index: _Index, notice_kind: DocumentKind) -> list[str]:
    """주제 문구와 같은 짧은 줄과, 같은 절에서 그 뒤 다음 제목 줄 전까지의 블록(-401).

    SH 행복주택은 계층마다 "출생자녀 소득 및 자산 요건 가산 적용은 공고문(4.신청자격 …)을
    참고"라고만 적고, 가산 표는 앞쪽 「출생자녀 소득 및 자산 요건 가산 적용」 줄 아래에 있다.
    절 전체를 붙이지 않아 묶음 입력이 크게 늘지 않는다.
    """
    name = _normalize_title(subject)
    blocks = index.list_blocks(notice_kind)
    for i, clause in enumerate(blocks):
        if len(clause.text) > _SUBJECT_TITLE_MAX or _normalize_title(clause.text) != name:
            continue
        found = [clause.clause_id]
        for following in blocks[i + 1 :]:
            if (
                following.section_path != clause.section_path
                or len(found) >= _SUBJECT_MAX_BLOCKS
                or _looks_like_title_line(following.text)
            ):
                break
            found.append(following.clause_id)
        return found
    return []


def _looks_like_title_line(text: str) -> bool:
    """짧은 한 줄이고 문장으로 끝나지 않으며 표가 아니면 제목 줄로 본다."""
    stripped = text.strip()
    return (
        len(stripped) <= _SUBJECT_TITLE_MAX
        and "\n" not in stripped
        and "|" not in stripped
        and not _NOTE_MARK.match(stripped)
        and not stripped.endswith(("다.", "다", "."))
    )


def _cites_law_appendix(text: str, tables: Sequence[str] = ()) -> bool:
    """법령 내용을 위임한 별표 인용이 하나라도 있으면 참(341). 출처 표기만 있으면 거짓(412).

    `tables`는 같은 묶음의 금액표 글이다(800 ⑧).
    """
    return any(
        _LAW_BEFORE_APPENDIX.search(text[: m.start()]) and not _is_law_source_note(text, m, tables)
        for m in _APPENDIX.finditer(text)
    )


def _is_law_source_note(text: str, match: re.Match[str], tables: Sequence[str] = ()) -> bool:
    """기준이 공고에 적혀 있고 별표는 출처로만 적었는지(412 ①~④, 656 ⑤, 712 ⑥, 800 ⑦·⑧)."""
    before, after = text[: match.start()], text[match.end() :]
    if _LAW_OPEN_PAREN.search(before) and _LAW_CLOSE_PAREN.match(after):
        return True
    if (
        _LAW_NAMED_ITEM.match(after)
        or _LAW_ITEM_FOOTNOTE.search(after)
        or _LAW_ITEM_PAREN.search(after)
    ):
        return True
    line = before[before.rfind("\n") + 1 :]
    if _LAW_HEADING_NOTE_BEFORE.match(line) and _LAW_HEADING_NOTE_AFTER.match(after):
        return True
    end = _SENTENCE_END.search(after)
    sentence = after[: end.start()] if end else after
    if _LAW_SECTION_POINTER.search(sentence) or _LAW_NOTICE_POINTER.search(sentence):
        return True
    return _is_income_note_with_table(line, after, sentence, tables)


def _is_income_note_with_table(line: str, after: str, sentence: str, tables: Sequence[str]) -> bool:
    """⑧: 소득·자산 제목 줄의 목 목록이나 출생자녀 가산 문장이고, 묶음에 맞는 금액표가 있는지."""
    if not tables:
        return False
    if (
        _LAW_HEADING_NOTE_BEFORE.match(line)
        and _LAW_INCOME_WORD.search(line)
        and _LAW_ITEM_LIST_TAIL.match(after)
    ):
        return True
    context = line + sentence
    return all(word.search(context) for word in _LAW_BONUS_WORDS) and any(
        _AMOUNT_TABLE_BONUS.search(table) for table in tables
    )


def _find_amount_tables(texts: Iterable[str]) -> list[str]:
    """가구원 수가 둘 이상이고 원 단위 금액이 둘 이상 적힌 조항(800 ⑧의 금액표)."""
    return [
        text
        for text in texts
        if len(set(_AMOUNT_TABLE_SIZE.findall(text))) >= 2
        and len(_AMOUNT_TABLE_WON.findall(text)) >= 2
    ]


def _find_explicit_refs(text: str) -> list[tuple[str, str]]:
    refs: list[tuple[str, str]] = []

    def push(kind: str, target: str) -> None:
        if (kind, target) not in refs:
            refs.append((kind, target))

    law_end: int | None = None  # 바로 앞 법령 별표가 끝난 곳
    for match in _APPENDIX_REF.finditer(text):
        kind, before, after = match.group(1), text[: match.start()], text[match.end() :]
        chained = (
            kind == "별표"
            and law_end is not None
            and bool(_APPENDIX_CHAIN.match(text[law_end : match.start()]))
        )
        if _LAW_BEFORE_APPENDIX.search(before) or chained:
            law_end = match.end()
            continue
        if _is_own_appendix_title(before, after):
            continue
        low = int(match.group(2))
        high = int(match.group(3) or low)
        for n in range(low, high + 1) if 0 <= high - low < _MAX_APPENDIX_RANGE else [low]:
            push(kind, str(n))
    for pattern, kind in _REF_PATTERNS:
        for match in pattern.finditer(text):
            if kind == "쪽":
                low, high = match.group(1), match.group(2)
                push(kind, f"{low}~{high}" if low else high)
            else:
                push(kind, re.sub(r"\s+", "", match.group(1)))
    return refs


def _is_own_appendix_title(before: str, after: str) -> bool:
    """줄 머리의 별표·붙임 표시(조항 자신·목차·표 칸의 제목)면 공고문 안에서 찾을 참조가 아니다."""
    line = before[before.rfind("\n") + 1 :]
    return bool(_APPENDIX_MARK_BEFORE.match(line) and not _APPENDIX_REF_AFTER.match(after))


def _resolve_ref(
    kind: str, target: str, index: _Index, titles: dict[str, list[str]], notice_kind: DocumentKind
) -> tuple[list[str], str]:
    """참조 → 붙일 조항 id. 못 찾으면 ([], 이유)."""
    if kind in ("별표", "붙임"):
        return _resolve_appendix(kind, target, index, titles, notice_kind)
    if kind == "Q&A":
        qna = index.list_blocks(DocumentKind.QNA)
        if not qna:
            return [], "Q&A 문서 없음"
        if not target:
            return [], "Q&A 번호가 없음"
        found = _resolve_qna(qna, target)
        return found, "" if found else "Q&A에서 그 번호를 못 찾음"
    if kind == "쪽":
        low, _, high = target.rpartition("~")
        pages = {high}
        if low and 0 <= int(high) - int(low) < _MAX_PAGE_RANGE:
            pages = {str(p) for p in range(int(low), int(high) + 1)}
        found = [
            c.clause_id
            for c in index.list_blocks(notice_kind)
            if c.printed_page in pages and not index.extras[c.clause_id].is_heading
        ]
        return found, "" if found else "그 쪽 번호를 못 찾음"
    name = _normalize_title(target)[:6]
    for title, ids in titles.items():
        if name and name in _normalize_title(title):
            if sum(len(index.clauses[i].text) for i in ids) > _SECTION_REF_MAX_CHARS:
                return [], "찾은 절이 커서 붙이지 않음"
            return ids, ""
    return [], "같은 이름의 제목을 못 찾음"


def _resolve_appendix(
    kind: str,
    target: str,
    index: _Index,
    titles: dict[str, list[str]],
    notice_kind: DocumentKind,
) -> tuple[list[str], str]:
    """별표 n·붙임 n: 같은 문서의 "별표 n" 제목 → 첨부 APPENDIX 문서 → 표시 블록 순서로 찾는다."""
    mark = re.compile(rf"{kind}\s*{target}(?!\d)")
    for title, ids in titles.items():
        if mark.search(title):
            return ids, ""
    for blocks in index.blocks.get(DocumentKind.APPENDIX, []):
        if any(mark.search(c.text) for c in blocks[:3]):
            return [c.clause_id for c in blocks], ""
    found = _find_appendix_page(kind, target, index, notice_kind)
    if found:
        return found, _NOT_ATTACHED if kind == "붙임" else ""
    return [], f"{kind} {target}을(를) 공고문 제목·첨부 문서에서 못 찾음"


def _find_appendix_page(
    kind: str, target: str, index: _Index, notice_kind: DocumentKind
) -> list[str]:
    """첫 줄이 "[별표 n]"인 본문·쪽 머리 블록이 있는 쪽의 블록(512).

    SH 303557은 「별표1」 표시 블록이 표보다 뒤에 읽혀 제목으로 안 잡혔다. 표시 다음부터 붙이면
    3글자만 붙어, 같은 쪽 블록을 붙인다. 같은 쪽에 다른 별표·붙임 표시가 있으면 그 앞뒤에서 자른다.
    """
    mark = re.compile(rf"^[\s|\[(<〈【]*{kind}\s*{target}(?!\d)")
    blocks = [b for b in index.list_blocks(notice_kind) if b.text.strip()]
    if not blocks:
        return []
    document_id = blocks[0].document_id
    candidates = [
        *blocks,
        *(
            c
            for cid, c in index.clauses.items()
            if index.extras[cid].is_page_furniture and c.document_id == document_id
        ),
    ]
    for clause in candidates:
        first = clause.text.strip().split("\n", 1)[0]
        match = mark.match(first)
        if not match or _TOC_LINE.search(first) or _APPENDIX_REF_AFTER.match(first[match.end() :]):
            continue
        same = [b for b in blocks if b.page_index == clause.page_index]
        if clause in same:
            k = same.index(clause)
            starts = [j for j, b in enumerate(same) if _APPENDIX_START.match(b.text.strip())]
            low = max([j for j in starts if j < k], default=-1) + 1
            high = min([j for j in starts if j > k], default=len(same))
            same = same[low:high]
        return [b.clause_id for b in same]
    return []


def _resolve_qna(qna: list[Clause], target: str) -> list[str]:
    """ "Ⅰ-1" → Q&A의 Ⅰ장 1번 질문부터 다음 질문(또는 다음 장) 앞까지의 조항 id."""
    match = re.match(rf"([{_ROMAN}]+)-(\d+)", target)
    if not match:
        return []
    chapter, number = match.groups()
    start = next((i for i, c in enumerate(qna) if c.text.strip().startswith(chapter)), None)
    if start is None:
        return []
    found: list[str] = []
    inside = False
    for clause in qna[start + 1 :]:
        text = clause.text.strip()
        if text[:1] in _ROMAN:
            break  # 다음 장
        question = _QNA_QUESTION.match(text)
        if question:
            if inside:
                break  # 다음 질문
            inside = question.group(1) == number
        if inside:
            found.append(clause.clause_id)
    return found


def _promote_schedule_guides(bundles: list[Bundle], index: _Index) -> None:
    """일정 줄("■ 신청기간 : 2026. 02. 24. …")이 있는 안내 묶음을 데이터 추출 대상으로 올린다.

    일정표 절이 없는 공고도 일정을 뽑는다(230 청년 전세임대: 신청기간이 "신청절차" 안내 절에 있음).
    제목이 접수기간인 안내 절도 날짜가 2개 이상이면 올린다(631 거창 933: 접수기간이 표로만 있음).
    """
    for bundle in bundles:
        if bundle.clause_kind != ClauseKind.GUIDE:
            continue
        texts = [
            index.clauses[i].text for c in bundle.clause_ids for i in index.list_descendant_ids(c)
        ]
        receipt = bool(bundle.section_path) and bool(
            _RECEIPT_TITLE.search(_BLANK.sub("", bundle.section_path[-1]))
        )
        if any(_SCHEDULE_LINE.search(text) for text in texts) or (
            receipt and len(_DATE.findall("\n".join(texts))) >= _MIN_SCHEDULE_DATES
        ):
            bundle.clause_kind = ClauseKind.DATA
            bundle.kind_basis = "SCHEDULE_LINE"
            bundle.skip_reason = None


def _split_long_data(bundles: list[Bundle], index: _Index) -> list[Bundle]:
    """추출할 데이터 묶음이 DATA_MAX_CHARS를 넘으면 조항 경계에서 나눈다(B12 → B12-1, B12-2)."""
    result: list[Bundle] = []
    for bundle in bundles:
        if bundle.clause_kind != ClauseKind.DATA or not bundle.is_extract_target:
            result.append(bundle)
            continue
        sizes = [
            sum(len(index.clauses[i].text) for i in index.list_descendant_ids(cid))
            for cid in bundle.clause_ids
        ]
        chunks: list[list[str]] = [[]]
        total = 0
        for clause_id, size in zip(bundle.clause_ids, sizes, strict=True):
            if chunks[-1] and total + size > DATA_MAX_CHARS:
                chunks.append([])
                total = 0
            chunks[-1].append(clause_id)
            total += size
        if len(chunks) == 1:
            result.append(bundle)
            continue
        for n, chunk in enumerate(chunks, 1):
            pages = {index.clauses[i].page_index for i in chunk}
            result.append(
                replace(
                    bundle,
                    bundle_id=f"{bundle.bundle_id}-{n}",
                    clause_ids=chunk,
                    page_indexes=sorted(p for p in pages if p is not None),
                )
            )
    return result


def _mark_skips(bundles: list[Bundle]) -> None:
    """추출하지 않는 묶음에 이유를 단다. 데이터 묶음은 일정·임대조건·공급 절만 뽑는다(230)."""
    for bundle in bundles:
        if bundle.clause_kind == ClauseKind.DATA:
            compact = "|".join(_BLANK.sub("", t) for t in bundle.section_path)
            if _DOC_TITLE.search(compact):  # 652 SH 311965 「접 수서 류 안 내」
                bundle.skip_reason = "서류 묶음(S15P31A303-286)"
            elif not _DATA_TARGET_TITLE.search(compact):
                bundle.skip_reason = "데이터 묶음(일정·임대조건·공급 절이 아님)"
        elif bundle.clause_kind == ClauseKind.GUIDE:
            bundle.skip_reason = "안내 묶음"
    for bundle in bundles:
        title = _normalize_title(bundle.section_path[-1]) if bundle.section_path else ""
        if bundle.skip_reason or not any(h.search(title) for _, h in _CRITERIA_LINKS):
            continue
        own = set(bundle.clause_ids)
        users = [
            other.bundle_id
            for other in bundles
            if other is not bundle
            and other.clause_kind == ClauseKind.CONDITION
            and own & {a.clause_id for a in other.attachments}
        ]
        if users:
            bundle.skip_reason = f"공통 기준 절: {', '.join(users)}의 참조로만 넣음"


# 렌더링


def _render_bundle(bundle: Bundle, index: _Index) -> str:
    pages = ", ".join(str(p + 1) for p in bundle.page_indexes)
    lines = [f"## {bundle.bundle_id} {' > '.join(bundle.section_path)} (쪽 {pages})"]
    body = [line for cid in bundle.clause_ids for line in _render_clause(cid, index, indent="")]
    # 제목 없는 공고 머리는 공고 요약이라 요건이 있다(512 김제: "60세 이상 신청 가능"이 여기에만
    # 있어 발췌하자 연령 규칙이 빠졌다). 그대로 넣는다
    if bundle.kind_basis == "PROHIBITION" and bundle.section_path:
        excerpt = _excerpt_prohibitions(body)
        if excerpt:
            lines.append("(신청을 막는 문장과 그 앞뒤 문장만 옮김)")
            body = excerpt
    lines += body
    if bundle.attachments:
        lines.append("### 같이 넣는 참조")
        for attachment in bundle.attachments:
            lines.append(f"- ({attachment.reason})")
            lines += _render_clause(attachment.clause_id, index, indent="  ")
    for ref in bundle.unresolved_refs:
        lines.append(
            f"- 참조 미해결: {ref.kind} {ref.target} ({ref.reason}) — {ref.from_clause_id}"
        )
    return "\n".join(lines)


def _excerpt_prohibitions(lines: list[str]) -> list[str]:
    """줄마다 금지 문장과 앞뒤 한 문장만 남긴다. 걸린 행이 없는 표 머리 줄은 뺀다."""
    kept: list[str] = []
    table_head: str | None = None
    for line in lines:
        match = _LINE_HEAD.match(line)
        head, text = (match.group(1), match.group(2)) if match else ("", line)
        if line.endswith("· 표]"):
            table_head = line
            continue
        if _FORM_LINE.search(text):
            continue
        sentences = [s for s in _EXCERPT_SPLIT.split(text) if s.strip()]
        hits = [i for i, s in enumerate(sentences) if _is_prohibition(s)]
        picked = sorted(
            {j for i in hits for j in range(i - _EXCERPT_CONTEXT, i + _EXCERPT_CONTEXT + 1)}
            & set(range(len(sentences)))
        )
        if not picked:
            continue
        if table_head is not None and line.startswith(" "):
            kept.append(table_head)
            table_head = None
        elif not line.startswith(" "):
            table_head = None
        kept.append(head + " ".join(sentences[j].strip() for j in picked))
    return kept


def _is_prohibition(sentence: str) -> bool:
    return bool(_PROHIBITION.search(sentence)) and not _PROCEDURAL.search(sentence)


def _render_clause(clause_id: str, index: _Index, *, indent: str) -> list[str]:
    """조항 1개. 표는 행마다, 재분할 항목은 블록 아래에 항목 id를 붙여 적는다."""
    clause = index.clauses[clause_id]
    page = f"{clause.page_index + 1}쪽" if clause.page_index is not None else "쪽 없음"
    children = index.children.get(clause_id, [])
    rows = [i for i in children if index.clauses[i].locator_kind == LocatorKind.PDF_TABLE_ROW]
    if rows:
        # 같은 쪽 표의 바로 위 행이 함께 나오므로, 위 행과 같은 긴 칸은 줄인 글로 쓴다(514)
        lines = [f"{indent}[{clause_id} · {page} · 표]"]
        lines += [
            f"{indent}  [{r}] {(n and index.extras[r].short_text) or index.clauses[r].text}"
            for n, r in enumerate(rows)
        ]
        return lines
    lines = [f"{indent}[{clause_id} · {page}] {clause.text.strip()}"]
    lines += [f"{indent}  [{i}] {index.clauses[i].text}" for i in children]
    return lines
