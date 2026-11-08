"""PDF 가로 괘선 읽기(269).

테스트 안에서 선을 그린 작은 PDF를 만든다(공고 PDF는 저장소에 넣지 않는다).
"""

import pytest

from oinkoink_ai.parse.coords import PdfRulings

_WIDTH, _HEIGHT = 600, 800


def _pdf_with_lines(lines: list[tuple[float, float, float]], *, rotate: int = 0) -> bytes:
    """(x0, x1, y 위 기준 pt) 가로선을 그린 1쪽 PDF."""
    ops = ["1 w"]
    for x0, x1, top in lines:
        y = _HEIGHT - top  # PDF 좌표는 아래가 원점이다
        ops.append(f"{x0} {y} m {x1} {y} l S")
    stream = "\n".join(ops).encode()
    rotate_entry = f" /Rotate {rotate}" if rotate else ""
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {_WIDTH} {_HEIGHT}]"
            f" /Contents 4 0 R{rotate_entry} >>"
        ).encode(),
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for n, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % n + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (
        len(objects) + 1,
        xref,
    )
    return bytes(out)


def test_reads_horizontal_rulings_inside_table() -> None:
    pdf = _pdf_with_lines(
        [
            (60, 540, 160),  # 표 위 테두리
            (60, 540, 240),
            (60, 540, 241),  # 겹줄은 하나로
            (60, 540, 320),  # 표 아래 테두리
            (100, 110, 280),  # 글자 밑줄 같은 짧은 선은 뺀다
            (60, 540, 600),  # 표 밖(아래) 선
        ]
    )
    rulings = PdfRulings(pdf)
    try:
        got = rulings.for_table(0, [0.1, 0.2, 0.9, 0.4])
    finally:
        rulings.close()
    assert got == pytest.approx([0.2, 0.3, 0.4], abs=0.001)


def test_unreadable_pdf_and_missing_page_give_none() -> None:
    broken = PdfRulings(b"not a pdf")
    assert broken.for_table(0, [0, 0, 1, 1]) is None
    broken.close()

    one_page = PdfRulings(_pdf_with_lines([(60, 540, 160)]))
    assert one_page.for_table(5, [0, 0, 1, 1]) is None
    one_page.close()

    assert PdfRulings(None).for_table(0, [0, 0, 1, 1]) is None


def test_rotated_page_is_skipped() -> None:
    rulings = PdfRulings(_pdf_with_lines([(60, 540, 160)], rotate=90))
    assert rulings.for_table(0, [0, 0, 1, 1]) is None
    rulings.close()
