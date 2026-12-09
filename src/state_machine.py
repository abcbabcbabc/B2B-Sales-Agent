"""线索状态机。所有状态迁移必须经过此模块校验，非法迁移一律抛错。

合法流转：new -> qualified -> proposal -> negotiation -> won / lost
"""

from src.models import Lead

# 合法状态流转表；won / lost 为终态，无后续状态
VALID_TRANSITIONS: dict[str, tuple[str, ...]] = {
    "new": ("qualified",),
    "qualified": ("proposal",),
    "proposal": ("negotiation",),
    "negotiation": ("won", "lost"),
    "won": (),
    "lost": (),
}


class InvalidTransitionError(Exception):
    """非法状态迁移。"""


def transition(lead: Lead, new_state: str) -> None:
    """校验并执行状态迁移；非法迁移抛出 InvalidTransitionError。"""
    current: str = lead.status
    allowed: tuple[str, ...] = VALID_TRANSITIONS.get(current, ())

    if new_state not in allowed:
        raise InvalidTransitionError(f"非法状态迁移：{current} -> {new_state}")

    lead.status = new_state
