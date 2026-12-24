import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes import private


@pytest.fixture()
def workspace(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///" + str(tmp_path / "unit.db"))
    monkeypatch.delenv("GOOGLE_MAIL_URL", raising=False)
    monkeypatch.delenv("SMTP_HOST", raising=False)
    monkeypatch.delenv("BREVO_API_KEY", raising=False)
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


def test_https_delivery(workspace, monkeypatch):
    post, _, _, _ = workspace
    monkeypatch.setenv("BREVO_API_KEY", "test")
    monkeypatch.setenv("EMAIL_FROM", "sender@example.com")
    import httpx

    sent = []

    def send(url, **kwargs):
        assert url == "https://api.brevo.com/v3/smtp/email"
        sent.append(kwargs["json"])
        return httpx.Response(201, request=httpx.Request("POST", url))

    monkeypatch.setattr(private.httpx, "post", send)
    result = post("reset", "auth", email="owner@example.com")
    assert sent[0]["to"] == [{"email": "owner@example.com"}]
    assert sent[0]["textContent"].split()[1] not in str(result)

    def unavailable(*args, **kwargs):
        raise httpx.ConnectTimeout("unavailable")

    monkeypatch.setattr(private.httpx, "post", unavailable)
    post("reset", "auth", email="owner@example.com", status=503)


def test_google_ticket(workspace, monkeypatch):
    import httpx

    url = "https://script.google.com/macros/s/mock/exec"
    monkeypatch.setenv("GOOGLE_MAIL_URL", url)

    def send(self, target, json):
        assert target == url
        with pytest.raises(private.Failure):
            private.confirm_mail(
                private.MailTicket(**{**json, "email": "other@example.com"})
            )
        assert private.confirm_mail(private.MailTicket(**json))["accepted"]
        with pytest.raises(private.Failure):
            private.confirm_mail(private.MailTicket(**json))
        return httpx.Response(
            302, headers={"location": "https://script.googleusercontent.com/result"}
        )

    monkeypatch.setattr(httpx.Client, "post", send)
    monkeypatch.setattr(
        httpx.Client, "get", lambda *a, **kw: httpx.Response(200, text="sent")
    )
    assert "inbox" in private.deliver("owner@example.com", "00112233")


def test_username_signup_and_login(workspace):
    post, _, _, _ = workspace
    credentials = dict(username="Studio_One", password="a test password")
    post("register", "auth", username="bad@email.com", status=422)
    post("register", "auth", username="studio", password="short", status=400)
    post("register", "auth", **credentials)
    post("profile", title="My studio", name="Alex")
    post("logout")
    post("load", status=401)
    post("register", "auth", status=409, **credentials)
    post("reset", "auth", status=400, **credentials)
    post("login", "auth", username="studio_one", password="wrong", status=401)
    post("login", "auth", username="studio_one", password=credentials["password"])
    assert post("load")["workspace"] == "My studio"


def test_email_as_login_alias(workspace):
    post, _, _, _ = workspace
    data = dict(email="alex.test123@example.com", password="a test password")
    post("register", "auth", **data)
    assert post("load")["email"] == data["email"]
    post("logout")
    post("login", "auth", email=data["email"].upper(), password=data["password"])
    assert post("load")["name"] == "alex.test123"
    post("register", "auth", status=409, **data)
    post(
        "register",
        "auth",
        email="owner@example.com",
        password=data["password"],
        status=409,
    )
