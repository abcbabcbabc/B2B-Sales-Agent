"""审核门禁 approve_draft 的测试。"""

import pytest

from src.email_gen import CitationError
from src.models import EmailDraft, Lead
from src.review_gate import approve_draft
from src.state_machine import InvalidTransitionError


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


def _make_draft(body: str = "原始邮件正文") -> EmailDraft:
    return EmailDraft(email_body=body, citations=["budget: 60000"])


def test_approve_draft_transitions_and_logs() -> None:
    lead = _make_lead()
    draft = _make_draft()

    log = approve_draft(lead, draft, "qualified", "李四")

    assert lead.status == "qualified"
    assert log["reviewer"] == "李四"
    assert log["lead_id"] == lead.lead_id
    assert log["original_draft"] == "原始邮件正文"
    assert log["final_draft"] == "原始邮件正文"
    assert log["previous_status"] == "new"
    assert log["new_status"] == "qualified"
    assert log["citation_check_result"] == "valid"
    assert isinstance(log["timestamp"], str) and log["timestamp"]


def test_approve_draft_uses_modified_body() -> None:
    lead = _make_lead()
    log = approve_draft(lead, _make_draft(), "qualified", "李四", modified_body="修改后正文")

    assert log["original_draft"] == "原始邮件正文"
    assert log["final_draft"] == "修改后正文"


def test_approve_draft_rejects_empty_citations() -> None:
    lead = _make_lead()
    draft = EmailDraft(email_body="正文", citations=[])

    with pytest.raises(CitationError):
        approve_draft(lead, draft, "qualified", "李四")
    assert lead.status == "new"  # 校验失败不得迁移


def test_approve_draft_rejects_invalid_transition() -> None:
    lead = _make_lead()
    with pytest.raises(InvalidTransitionError):
        approve_draft(lead, _make_draft(), "won", "李四")
    assert lead.status == "new"
