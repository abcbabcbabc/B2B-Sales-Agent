"""线索评分引擎。纯确定性实现，禁止调用任何 LLM，相同输入必得相同输出。

评分维度与权重（满分 100 分）：
- 预算 budget              最高 30 分
- 时间线 timeline          最高 30 分
- 互动度 engagement_count  最高 20 分
- 行业匹配 industry_match  最高 10 分
- 决策级别 decision_level  最高 10 分
"""

from src.models import Lead

# 时间线 -> 得分映射；未匹配（未知/其他取值）得 0 分
_TIMELINE_SCORES: dict[str, int] = {
    "Immediate": 30,
    "1 month": 30,
    "3 months": 20,
    "6 months+": 10,
}

# 决策级别 -> 得分映射；未匹配（其他取值）得 0 分
_DECISION_SCORES: dict[str, int] = {
    "C-level": 10,
    "VP": 10,
    "Manager": 5,
}


def _score_budget(budget: float) -> int:
    """预算维度（最高 30 分）：>=50k 得 30；20k-50k 得 20；<20k 得 10；未知(<=0) 得 0。"""
    if budget >= 50_000:
        return 30
    if budget >= 20_000:
        return 20
    if budget > 0:
        return 10
    return 0  # 未知/无效预算


def _score_timeline(timeline: str) -> int:
    """时间线维度（最高 30 分）：按映射取分，未知取值得 0。"""
    return _TIMELINE_SCORES.get(timeline, 0)


def _score_engagement(engagement_count: int) -> int:
    """互动度维度（最高 20 分）：>3 次得 20；1-3 次得 10；0 次得 0。"""
    if engagement_count > 3:
        return 20
    if engagement_count >= 1:
        return 10
    return 0


def _score_industry(industry_match: bool) -> int:
    """行业匹配维度（最高 10 分）：True 得 10，False 得 0。"""
    return 10 if industry_match else 0


def _score_decision(decision_level: str) -> int:
    """决策级别维度（最高 10 分）：C-level / VP 得 10；Manager 得 5；其他得 0。"""
    return _DECISION_SCORES.get(decision_level, 0)


def score_lead(lead: Lead) -> tuple[int, str]:
    """按 5 个维度加权评分并分级，返回 (总分, 等级)。"""
    score: int = (
        _score_budget(lead.budget)  # 预算：最高 30 分
        + _score_timeline(lead.timeline)  # 时间线：最高 30 分
        + _score_engagement(lead.engagement_count)  # 互动度：最高 20 分
        + _score_industry(lead.industry_match)  # 行业匹配：最高 10 分
        + _score_decision(lead.decision_level)  # 决策级别：最高 10 分
    )

    # 分级标准：>=80 hot；40-79 warm；<40 cold
    tier: str
    if score >= 80:
        tier = "hot"
    elif score >= 40:
        tier = "warm"
    else:
        tier = "cold"

    return score, tier
