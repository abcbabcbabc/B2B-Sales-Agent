"""骨架函数的基础测试。"""

from src.models import Lead
from src.scoring import score_lead


def _make_lead() -> Lead:
    return Lead(
        company="示例科技有限公司",
        contact="张三",
        budget=120000.0,
        timeline="2026 Q1",
        engagement_count=5,
        industry_match=True,
        decision_level="director",
    )


def test_score_lead_returns_fixed_tier() -> None:
    score, tier = score_lead(_make_lead())
    assert isinstance(score, int)
    assert tier in {"hot", "warm", "cold"}
