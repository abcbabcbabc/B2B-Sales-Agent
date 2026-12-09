"""validate_citations 的引用校验测试（不调用 LLM，纯本地校验）。"""

import pytest

from src.email_gen import CitationError, validate_citations
from src.models import EmailDraft, Lead


def _make_lead() -> Lead:
    return Lead(
        company="示例科技有限公司",
        contact="张三",
        budget=60000.0,
        timeline="Immediate",
        engagement_count=5,
        industry_match=True,
        decision_level="C-level",
    )


def test_valid_citations_pass() -> None:
    draft = EmailDraft(
        email_body="您好",
        citations=["budget: 60000", "industry_match: true", "timeline: immediate"],
    )
    validate_citations(draft, _make_lead())  # 不抛异常即通过


def test_empty_citations_raise() -> None:
    with pytest.raises(CitationError, match="没有引用依据"):
        validate_citations(EmailDraft(email_body="您好", citations=[]), _make_lead())


def test_unknown_field_raises() -> None:
    draft = EmailDraft(email_body="您好", citations=["company_size: 500"])
    with pytest.raises(CitationError, match="不存在的字段"):
        validate_citations(draft, _make_lead())


def test_mismatched_value_raises() -> None:
    draft = EmailDraft(email_body="您好", citations=["budget: 600000"])
    with pytest.raises(CitationError, match="不一致"):
        validate_citations(draft, _make_lead())


def test_malformed_citation_raises() -> None:
    draft = EmailDraft(email_body="您好", citations=["budget 60000"])
    with pytest.raises(CitationError, match="格式无效"):
        validate_citations(draft, _make_lead())
