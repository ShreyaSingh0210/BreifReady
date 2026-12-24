import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes import private


@pytest.fixture()
def workspace(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///" + str(tmp_path / "unit.db"))
    monkeypatch.delenv("SMTP_HOST", raising=False)
    monkeypatch.setattr(private, "local", tmp_path)
    private.engine.cache_clear()
    private.box.cache_clear()
    client = TestClient(app, headers={"X-BriefReady": "1"})

    def post(action, path="workspace", status=200, **values):
        response = client.post(
            "/api/private/" + path, json=dict(action=action, **values)
        )
        assert response.status_code == status, response.text
        return response.json()

    def code():
        return (tmp_path / "latest-code.txt").read_text()

    def register(email):
        post("register", "auth", email=email)
        post(
            "register",
            "auth",
            email=email,
            code=code(),
            password="a test password",
            name="Alex",
        )
        post("profile", title="Studio", name="Alex")

    register("owner@example.com")
    pid = post(
        "create",
        title="Cake shop",
        text="Bakery cakes",
        client="Baker",
        email="baker@example.com",
    )["id"]
    yield post, pid, register, code
    private.engine().dispose()
    private.engine.cache_clear()
    private.box.cache_clear()


def test_isolation(workspace, monkeypatch):
    post, pid, register, _ = workspace
    token = post("invite", id=pid)["token"]
    post("revoke", id=pid)
    post("challenge", "client", token=token, status=403)
    second = post("invite", id=pid, hours=1)["token"]
    assert token != second
    post("logout")
    post("load", status=401)
    register("other@example.com")
    assert not post("load")["projects"]
    post("delete", id=pid, status=403)
    post("logout")
    post("login", "auth", email="owner@example.com", password="a test password")
    assert post("load")["projects"][0]["id"] == pid
    future = private.now() + 3601
    monkeypatch.setattr(private, "now", lambda: future)
    post("challenge", "client", token=second, status=403)


@pytest.mark.parametrize("days", [0, 7])
def test_delivery(workspace, days):
    post, pid, _, code = workspace
    post("profile", title="Studio", name="Alex", days=days, designs=True)
    token = post("invite", id=pid)["token"]
    post("submit", "client", token=token, status=403)
    post("challenge", "client", token=token)
    post("verify", "client", token=token, code="bogus", status=400)
    result = post("verify", "client", token=token, code=code())
    form = result["form"]
    assert "email" not in form and form["industry"] == "Bakery"
    assert any(q["when"] for q in form["questions"])
    data = {
        "token": token,
        "grant": result["grant"],
        "answers": {q["id"]: "Yes" for q in form["questions"]},
        "choices": {"Palette": form["styles"][0]},
    }
    post("submit", "client", **data)
    post("submit", "client", status=403, **data)
    project = post("load")["projects"][0]
    assert project["preferences"] == [data["choices"]]
    chat = project["conversations"][0]
    if days:
        assert chat["body"]["turns"]
        post("remove", id=pid, text=chat["id"])
    else:
        assert chat["body"] is None
        assert post("collect", id=pid, text=chat["id"])["turns"]
        post("collect", id=pid, text=chat["id"], status=403)
    assert not post("load")["projects"][0]["conversations"]
    post("delete", id=pid)
    assert not post("load")["projects"]


def test_personalized_follow_up():
    from app.discovery import follow_up, questionnaire

    form = questionnaire("Bakery", "Modern booking studio website for a bakery")
    assert form["styles"][0] == "Studio"
    gate = next(q for q in form["questions"] if q["id"] == "gate")
    follow_up(
        form,
        [{"turns": [{"question": gate["label"], "answer": "No"}]}],
        ["Name a competitor", "name a competitor "],
    )
    assert not any(q["when"] or q["id"] == "gate" for q in form["questions"])
    assert sum(q["id"].startswith("custom") for q in form["questions"]) == 1


def test_temporary_expiry(workspace, monkeypatch):
    post, pid, _, code = workspace
    token = post("invite", id=pid)["token"]
    post("challenge", "client", token=token)
    result = post("verify", "client", token=token, code=code())
    answers = {q["id"]: "No" for q in result["form"]["questions"] if not q["when"]}
    post("submit", "client", token=token, grant=result["grant"], answers=answers)
    assert post("load")["projects"][0]["conversations"]
    post("logout")
    future = private.now() + 86401
    monkeypatch.setattr(private, "now", lambda: future)
    post("login", "auth", email="owner@example.com", password="a test password")
    assert not post("load")["projects"][0]["conversations"]


def test_google_auth(workspace, monkeypatch):
    post, pid, _, _ = workspace
    post("logout")

    # Missing server config returns 503
    monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
    client = TestClient(app, headers={"X-BriefReady": "1"})
    r = client.post("/api/private/auth/google", json={"credential": "tok"})
    assert r.status_code == 503

    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-client-id.apps.googleusercontent.com")

    # Invalid token returns 401
    def bad_token(credential, client_id):
        raise ValueError("Invalid token")

    monkeypatch.setattr(private, "verify_google_token", bad_token)
    r = client.post("/api/private/auth/google", json={"credential": "bad"})
    assert r.status_code == 401

    # Unverified email returns 403
    monkeypatch.setattr(
        private,
        "verify_google_token",
        lambda c, cid: {"email": "new@example.com", "email_verified": False},
    )
    r = client.post("/api/private/auth/google", json={"credential": "unverified"})
    assert r.status_code == 403

    # Valid token for new account creates user & sets session cookie
    monkeypatch.setattr(
        private,
        "verify_google_token",
        lambda c, cid: {
            "email": "googleuser@example.com",
            "name": "Google User",
            "email_verified": True,
        },
    )
    r = client.post(
        "/api/private/auth/google", json={"credential": "valid-new", "remember": True}
    )
    assert r.status_code == 200 and r.json() == {"authenticated": True}
    loaded = client.post("/api/private/workspace", json={"action": "load"})
    assert loaded.status_code == 200
    assert loaded.json()["email"] == "googleuser@example.com"
    assert loaded.json()["name"] == "Google User"
    assert loaded.json()["projects"] == []

    # Valid token for existing owner logs into their existing workspace
    monkeypatch.setattr(
        private,
        "verify_google_token",
        lambda c, cid: {
            "email": "OWNER@example.com",
            "name": "Owner",
            "email_verified": True,
        },
    )
    r = client.post("/api/private/auth/google", json={"credential": "valid-owner"})
    assert r.status_code == 200
    loaded = client.post("/api/private/workspace", json={"action": "load"})
    assert loaded.status_code == 200
    assert loaded.json()["projects"][0]["id"] == pid
