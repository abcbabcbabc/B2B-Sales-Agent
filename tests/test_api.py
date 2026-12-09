"""FastAPI 接口层测试（不调用真实 LLM，草稿生成用猴子补丁替代）。"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

import src.api as api
from src.models import EmailDraft, Lead


@pytest.fixture()
def store(monkeypatch: pytest.MonkeyPatch) -> dict[str, Lead]:
    """用独立内存库隔离每个用例。"""
    isolated: dict[str, Lead] = {}
    monkeypatch.setattr(api, "_LEADS", isolated)
    return isolated


@pytest.fixture()
def client(store: dict[str, Lead]) -> Iterator[TestClient]:
    yield TestClient(api.app)


def _lead_fields(**overrides: object) -> dict[str, object]:
    fields: dict[str, object] = {
        "company": "示例科技有限公司",
        "contact": "张三",
        "budget": 60000.0,
        "timeline": "Immediate",
        "engagement_count": 5,
        "industry_match": True,
        "decision_level": "C-level",
    }
    fields.update(overrides)
    return fields


def _seed_lead(store: dict[str, Lead], lead_id: str = "lead-1") -> Lead:
    lead = Lead(lead_id=lead_id, **_lead_fields())
    store[lead_id] = lead
    return lead


def test_score_returns_hot(client: TestClient) -> None:
    resp = client.post("/leads/score", json=_lead_fields())
    assert resp.status_code == 200
    assert resp.json() == {"score": 100, "tier": "hot"}


def test_draft_success(
    client: TestClient, store: dict[str, Lead], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(
        api,
        "generate_email",
        lambda lead, tier: EmailDraft(email_body="正文", citations=["budget: 60000"]),
    )

    resp = client.post("/leads/draft", json=_lead_fields())

    assert resp.status_code == 200
    body = resp.json()
    assert body["email_body"] == "正文"
    assert body["citations"] == ["budget: 60000"]
    assert body["lead_id"] in store


def test_draft_citation_error_returns_422(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(
        api,
        "generate_email",
        lambda lead, tier: EmailDraft(email_body="正文", citations=[]),
    )

    resp = client.post("/leads/draft", json=_lead_fields())

    assert resp.status_code == 422
    assert "草稿引用校验失败，已阻断" in resp.json()["detail"]


def test_approve_success(
    client: TestClient, store: dict[str, Lead]
) -> None:
    lead = _seed_lead(store)

    resp = client.post(
        "/leads/approve",
        json={
            "lead_id": "lead-1",
            "draft": {"email_body": "正文", "citations": ["budget: 60000"]},
            "new_state": "qualified",
            "reviewer": "Manager_Wang",
        },
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["reviewer"] == "Manager_Wang"
    assert body["previous_status"] == "new"
    assert body["new_status"] == "qualified"
    assert body["citation_check_result"] == "valid"
    assert lead.status == "qualified"


def test_approve_invalid_transition_returns_400(
    client: TestClient, store: dict[str, Lead]
) -> None:
    lead = _seed_lead(store)

    resp = client.post(
        "/leads/approve",
        json={
            "lead_id": "lead-1",
            "draft": {"email_body": "正文", "citations": ["budget: 60000"]},
            "new_state": "won",
            "reviewer": "Manager_Wang",
        },
    )

    assert resp.status_code == 400
    assert lead.status == "new"


def test_approve_unknown_lead_returns_404(client: TestClient) -> None:
    resp = client.post(
        "/leads/approve",
        json={
            "lead_id": "missing",
            "draft": {"email_body": "正文", "citations": ["budget: 60000"]},
            "new_state": "qualified",
            "reviewer": "Manager_Wang",
        },
    )
    assert resp.status_code == 404


def test_get_status(client: TestClient, store: dict[str, Lead]) -> None:
    _seed_lead(store)

    resp = client.get("/leads/lead-1/status")

    assert resp.status_code == 200
    assert resp.json() == {"lead_id": "lead-1", "status": "new"}


def test_get_lead_detail(client: TestClient, store: dict[str, Lead]) -> None:
    _seed_lead(store)

    resp = client.get("/leads/lead-1")

    assert resp.status_code == 200
    body = resp.json()
    assert body["lead_id"] == "lead-1"
    assert body["company"] == "示例科技有限公司"
    assert body["contact"] == "张三"
    assert body["budget"] == 60000.0
    assert body["timeline"] == "Immediate"
    assert body["status"] == "new"


def test_get_lead_detail_unknown_returns_404(client: TestClient) -> None:
    assert client.get("/leads/missing").status_code == 404


def test_get_status_unknown_lead_returns_404(client: TestClient) -> None:
    assert client.get("/leads/missing/status").status_code == 404


def test_list_leads_returns_summaries(
    client: TestClient, store: dict[str, Lead]
) -> None:
    _seed_lead(store, "lead-1")
    _seed_lead(store, "lead-2")

    resp = client.get("/leads")

    assert resp.status_code == 200
    items = resp.json()
    assert [item["lead_id"] for item in items] == ["lead-1", "lead-2"]
    assert items[0]["status"] == "new"
    assert items[0]["tier"] in {"hot", "warm", "cold"}
    assert items[0]["score"] == items[1]["score"]


def test_list_leads_filter_by_status(
    client: TestClient, store: dict[str, Lead]
) -> None:
    _seed_lead(store, "lead-1")
    lead2 = _seed_lead(store, "lead-2")
    lead2.status = "qualified"

    resp = client.get("/leads", params={"status": "qualified"})

    assert resp.status_code == 200
    assert [item["lead_id"] for item in resp.json()] == ["lead-2"]


def test_list_leads_filter_by_keyword(
    client: TestClient, store: dict[str, Lead]
) -> None:
    _seed_lead(store, "lead-1")
    store["lead-2"] = Lead(
        lead_id="lead-2", **_lead_fields(company="另一家公司", contact="李四")
    )

    by_contact = client.get("/leads", params={"keyword": "李四"})
    assert [item["lead_id"] for item in by_contact.json()] == ["lead-2"]

    # 关键字大小写不敏感，且可匹配线索 ID
    by_lead_id = client.get("/leads", params={"keyword": "LEAD-1"})
    assert [item["lead_id"] for item in by_lead_id.json()] == ["lead-1"]
