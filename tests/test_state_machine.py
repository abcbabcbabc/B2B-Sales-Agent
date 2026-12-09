"""状态机 transition 的测试。"""

import pytest

from src.models import Lead
from src.state_machine import InvalidTransitionError, transition


def _make_lead(status: str = "new") -> Lead:
    return Lead(
        company="示例科技有限公司",
        contact="张三",
        budget=60000.0,
        timeline="Immediate",
        engagement_count=5,
        industry_match=True,
        decision_level="C-level",
        status=status,
    )


def test_transition_follows_valid_path() -> None:
    lead = _make_lead()
    transition(lead, "qualified")
    assert lead.status == "qualified"


def test_negotiation_can_go_won_or_lost() -> None:
    won_lead = _make_lead(status="negotiation")
    transition(won_lead, "won")
    assert won_lead.status == "won"

    lost_lead = _make_lead(status="negotiation")
    transition(lost_lead, "lost")
    assert lost_lead.status == "lost"


def test_skip_transition_raises_and_keeps_status() -> None:
    lead = _make_lead()
    with pytest.raises(InvalidTransitionError):
        transition(lead, "negotiation")
    assert lead.status == "new"


def test_terminal_state_cannot_transition() -> None:
    lead = _make_lead(status="won")
    with pytest.raises(InvalidTransitionError):
        transition(lead, "lost")


def test_unknown_state_raises() -> None:
    lead = _make_lead(status="new")
    with pytest.raises(InvalidTransitionError):
        transition(lead, "archived")
