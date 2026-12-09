"""评分引擎 score_lead 的测试用例。

覆盖：满分、最低分、分级边界、单维度得分。

注意：各维度得分均为 5 的倍数（预算 {0,10,20,30}、时间线 {0,10,20,30}、
互动度 {0,10,20}、行业 {0,10}、决策 {0,5,10}），因此总分必然是 5 的倍数，
不可能恰好为 39。cold 档（<40）可达的最高分为 35，故用 35 分验证 cold 边界。
"""

from src.models import Lead
from src.scoring import score_lead


def _make_lead(
    budget: float = 0,
    timeline: str = "",
    engagement_count: int = 0,
    industry_match: bool = False,
    decision_level: str = "",
) -> Lead:
    """构造测试线索，默认取值均为最低分（全未知/不匹配）。"""
    return Lead(
        company="测试公司",
        contact="李四",
        budget=budget,
        timeline=timeline,
        engagement_count=engagement_count,
        industry_match=industry_match,
        decision_level=decision_level,
    )


def test_score_full_marks_returns_hot() -> None:
    """满分线索：预算高 + 时间紧 + 互动多 + 行业匹配 + 级别高 → 100 / hot。"""
    lead = _make_lead(
        budget=50_000,  # 预算 30 分
        timeline="Immediate",  # 时间线 30 分
        engagement_count=4,  # 互动度 20 分
        industry_match=True,  # 行业匹配 10 分
        decision_level="C-level",  # 决策级别 10 分
    )
    score, tier = score_lead(lead)
    assert score == 100
    assert tier == "hot"


def test_score_minimum_returns_cold() -> None:
    """最低分线索：全部未知或不匹配 → 0 / cold。"""
    lead = _make_lead()
    score, tier = score_lead(lead)
    assert score == 0
    assert tier == "cold"


def test_score_boundary_80_returns_hot() -> None:
    """总分恰好 80 分（hot 下边界）→ hot。"""
    lead = _make_lead(
        budget=50_000,  # 30
        timeline="Immediate",  # 30
        engagement_count=4,  # 20
        industry_match=False,  # 0
        decision_level="other",  # 0
    )
    score, tier = score_lead(lead)
    assert score == 80
    assert tier == "hot"


def test_score_below_40_returns_cold() -> None:
    """cold 档上边界（<40）→ cold。

    各维度得分均为 5 的倍数，总分不可能恰好为 39，
    故用 cold 档可达的最高分 35 分验证该边界。
    """
    lead = _make_lead(
        budget=10_000,  # 10
        timeline="6 months+",  # 10
        engagement_count=2,  # 10
        industry_match=False,  # 0
        decision_level="Manager",  # 5
    )
    score, tier = score_lead(lead)
    assert score == 35
    assert tier == "cold"


def test_score_budget_only_returns_30() -> None:
    """单维度：仅预算 50k，其余全空 → 得分 30（cold）。"""
    lead = _make_lead(budget=50_000)
    score, tier = score_lead(lead)
    assert score == 30
    assert tier == "cold"
