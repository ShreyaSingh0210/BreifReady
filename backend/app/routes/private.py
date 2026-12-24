"""Private account and discovery actions. Public client calls never load owner views."""

import base64
import hashlib
import json
import os
import secrets
import smtplib
import ssl
import time
from email.message import EmailMessage
from functools import lru_cache
from typing import Literal

import httpx
from cryptography.fernet import Fernet
from fastapi import APIRouter, Depends, Request, Response
from pwdlib import PasswordHash
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import delete, insert, select, update

from app.config import settings
from app.database import (
    accounts,
    codes,
    engine,
    links,
    local,
    messages,
    preferences,
    production,
    projects,
    sessions,
)
from app.discovery import classify, follow_up, profiles, questionnaire, styles
from app.services.inference import Failure


def fail(msg="Access unavailable. Check your link or sign in again.", status=403):
    raise Failure(status, "workspace", msg)


def guard(request: Request):
    if request.headers.get("x-briefready") != "1" or (
        request.headers.get("origin")
        and request.headers["origin"] not in settings.origins
    ):
        fail()


router = APIRouter(prefix="/api/private", dependencies=[Depends(guard)])
passwords = PasswordHash.recommended()
cookie = "__Host-briefready" if production else "br_session"


def now():
    return int(time.time())


def uid():
    return secrets.token_urlsafe(32)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def row(db, t, where):
    return db.execute(select(t).where(where)).mappings().first()


def rows(db, t, where):
    return db.execute(select(t).where(where)).mappings().all()


@lru_cache
def box():
    key = os.getenv("BRIEFREADY_KEY")
    secret = os.getenv("BRIEFREADY_SECRET")
    if not key and secret:
        key = base64.urlsafe_b64encode(hashlib.sha256(secret.encode()).digest())
    if not key:
        if production:
            fail("Workspace encryption is not configured.", 503)
        local.mkdir(parents=True, exist_ok=True, mode=0o700)
        path = local / "workspace.key"
        if not path.exists():
            try:
                with path.open("xb") as f:
                    f.write(Fernet.generate_key())
            except FileExistsError:
                pass
        key = path.read_bytes()
    return Fernet(key)


def seal(data):
    return box().encrypt(json.dumps(data, ensure_ascii=False).encode()).decode()


def read(data):
    return json.loads(box().decrypt(data.encode())) if data else None


def purge(db):
    expired = select(messages.c.project).where(
        messages.c.expires <= now(), messages.c.temporary.is_(False)
    )
    db.execute(
        update(projects)
        .where(projects.c.id.in_(expired))
        .values(snapshot=None, version=projects.c.version + 1)
    )
    for table in (codes, sessions, messages, preferences):
        db.execute(delete(table).where(table.c.expires <= now()))
    db.execute(delete(links).where(links.c.expires <= now()))


class MailTicket(BaseModel):
    ticket: str = Field(min_length=43, max_length=43)
    email: EmailStr
    code: str = Field(pattern=r"^[0-9]{8}$")


@router.post("/mail/confirm")
def confirm_mail(b: MailTicket):
    # The public script cannot choose its own recipients or messages.
    with engine().begin() as db:
        accepted = db.execute(
            delete(codes).where(
                codes.c.id == digest("mail:" + b.ticket),
                codes.c.digest == digest(b.ticket + "|" + str(b.email) + "|" + b.code),
                codes.c.expires > now(),
            )
        ).rowcount
    if accepted != 1:
        fail()
    return {"accepted": True}


def google_mail(url, address, code):
    if not url.startswith("https://script.google.com/macros/s/") or not url.endswith(
        "/exec"
    ):
        fail("Check email configuration.", 503)
    throttle("google-mail-global", 12)
    ticket = uid()
    key = digest("mail:" + ticket)
    with engine().begin() as db:
        db.execute(
            insert(codes).values(
                id=key,
                digest=digest(ticket + "|" + address + "|" + code),
                expires=now() + 60,
                attempts=0,
            )
        )
    try:
        with httpx.Client(timeout=16, follow_redirects=False) as client:
            response = client.post(
                url, json={"ticket": ticket, "email": address, "code": code}
            )
            location = response.headers.get("location", "")
            if response.status_code in (302, 303) and location.startswith(
                "https://script.googleusercontent.com/"
            ):
                response = client.get(location, timeout=6)
            if response.status_code != 200 or response.text.strip() != "sent":
                fail("Verification email could not be sent. Try again later.", 503)
    except httpx.HTTPError:
        fail("Email service unavailable. Please retry.", 503)
    finally:
        with engine().begin() as db:
            db.execute(delete(codes).where(codes.c.id == key))
    return "Check your inbox and spam folder. Your code expires in 10 minutes."


def deliver(address, code):
    if url := os.getenv("GOOGLE_MAIL_URL"):
        return google_mail(url, address, code)
    api_key = os.getenv("BREVO_API_KEY")
    if api_key:
        sender = os.getenv("EMAIL_FROM")
        if not sender:
            fail("Email sender is not configured.", 503)
        try:
            result = httpx.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={"api-key": api_key},
                json={
                    "sender": {"name": "BriefReady", "email": sender},
                    "to": [{"email": address}],
                    "subject": "Your BriefReady verification code",
                    "textContent": f"Enter {code} in BriefReady within 10 minutes. Do not share this code. If you did not request it, ignore this email.",
                },
                timeout=12,
                follow_redirects=False,
            )
            result.raise_for_status()
        except httpx.HTTPError:
            fail("Could not send a verification email. Please try again later.", 503)
        return "Check your inbox and spam folder. Your code expires in 10 minutes."
    host = os.getenv("SMTP_HOST")
    if not host:
        if production:
            fail("Email delivery is not configured.", 503)
        local.mkdir(parents=True, exist_ok=True, mode=0o700)
        (local / "latest-code.txt").write_text(code, encoding="utf8")
        return "Development only. Read backend/.local/latest-code.txt on the server."
    msg = EmailMessage()
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = address
    msg["Subject"] = "Your BriefReady verification code"
    msg.set_content(
        f"Your code is {code}. It expires in 10 minutes. Do not forward it."
    )
    with smtplib.SMTP_SSL(
        host,
        int(os.getenv("SMTP_PORT", "465")),
        context=ssl.create_default_context(),
        timeout=12,
    ) as smtp:
        smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(msg)
    return "Check the recipient inbox for a verification code."


def throttle(key, limit):
    key = digest("limit:" + key)
    with engine().begin() as db:
        db.execute(delete(codes).where(codes.c.expires <= now()))
        updated = db.execute(
            update(codes).where(codes.c.id == key).values(attempts=codes.c.attempts + 1)
        )
        if not updated.rowcount:
            db.execute(insert(codes).values(id=key, attempts=1, expires=now() + 600))
        elif row(db, codes, codes.c.id == key).attempts > limit:
            fail("Too many attempts. Try later.", 429)


def challenge(address, purpose):
    throttle(address, 5)
    code = str(secrets.randbelow(100000000)).zfill(8)
    key = digest(purpose)
    with engine().begin() as db:
        db.execute(delete(codes).where(codes.c.id == key))
        db.execute(
            insert(codes).values(
                id=key, digest=digest(key + code), attempts=0, expires=now() + 600
            )
        )
    try:
        return {"notice": deliver(address, code)}
    except Exception:
        with engine().begin() as db:
            db.execute(
                delete(codes).where(
                    codes.c.id == key, codes.c.digest == digest(key + code)
                )
            )
        raise


def verify(purpose, code):
    key = digest(purpose)
    with engine().begin() as db:
        valid = db.execute(
            delete(codes).where(
                codes.c.id == key,
                codes.c.digest == digest(key + code),
                codes.c.expires > now(),
                codes.c.attempts < 5,
            )
        ).rowcount
        if not valid:
            db.execute(
                update(codes)
                .where(codes.c.id == key)
                .values(attempts=codes.c.attempts + 1)
            )
    if not valid:
        fail("Invalid or expired code. Request another code.", 400)


def user(db, req):
    s = row(
        db,
        sessions,
        (sessions.c.id == digest(req.cookies.get(cookie, "")))
        & (sessions.c.expires > now()),
    )
    if not s:
        fail("Sign in again.", 401)
    u = (
        db.execute(select(accounts).where(accounts.c.id == s.owner).with_for_update())
        .mappings()
        .first()
    )
    if not u:
        fail()
    return u


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=320)


class Auth(Input):
    action: Literal["register", "login", "reset"]
    email: EmailStr | None = None
    username: str | None = Field(None, pattern=r"^[a-zA-Z0-9_]{3,30}$")
    name: str = Field("", max_length=100)
    password: str = ""
    code: str = ""
    remember: bool = False


@router.post("/auth")
def auth(b: Auth, req: Request, res: Response):
    if (b.email is None) == (b.username is None):
        fail("Enter a username or email address.", 400)
    # The unique login column also holds handles. No handle can contain @,
    # so it cannot claim an email identity or receive an email reset.
    if b.username and b.action == "reset":
        fail("Username accounts cannot use email recovery.", 400)
    addr = (b.username or str(b.email)).lower()
    throttle("ip:" + req.client.host, 40)
    purpose = b.action + ":" + addr
    # An email used as a login alias is not proof of mailbox ownership.
    # Keep it outside the verified email and password-reset namespaces.
    alias_signup = b.action == "register" and b.email and b.password and not b.code
    if b.action != "login":
        if b.email and not alias_signup:
            if not b.code:
                return challenge(addr, purpose)
            verify(purpose, b.code)
        if len(b.password) < 12:
            fail("Use at least 12 characters.", 400)
    throttle("account:" + addr, 12)
    with engine().begin() as db:
        purge(db)
        u = row(db, accounts, accounts.c.email == addr)
        if b.email and not u and b.action != "reset":
            u = row(db, accounts, accounts.c.email == "alias:" + addr)
        if b.action == "register":
            if u:
                if b.username:
                    fail("Username taken. Try another or log in.", 409)
                fail("An account already exists. Sign in or reset your password.", 409)
            display_name = b.username or b.name.strip()
            if alias_signup:
                display_name = addr.split("@")[0][:100]
                addr = "alias:" + addr
            if not display_name:
                fail("Enter your name.", 400)
            owner = uid()
            db.execute(
                insert(accounts).values(
                    id=owner,
                    email=addr,
                    name=display_name,
                    password=passwords.hash(b.password),
                    days=0,
                    briefs=False,
                    designs=False,
                    workspace="",
                )
            )
        else:
            if not u:
                fail("Invalid account or password.", 401)
            owner = u.id
            if b.action == "reset":
                db.execute(
                    update(accounts)
                    .where(accounts.c.id == owner)
                    .values(password=passwords.hash(b.password))
                )
                db.execute(delete(sessions).where(sessions.c.owner == owner))
            elif not passwords.verify(b.password, u.password):
                fail("Invalid account or password.", 401)
        token = uid()
        ttl = 86400 * 7 if b.remember else 43200
        db.execute(
            insert(sessions).values(id=digest(token), owner=owner, expires=now() + ttl)
        )
        res.set_cookie(
            cookie,
            token,
            httponly=True,
            secure=production,
            samesite="strict",
            max_age=ttl if b.remember else None,
        )
        return {"authenticated": True}


class Action(Input):
    action: Literal[
        "load",
        "logout",
        "profile",
        "deleteAccount",
        "create",
        "save",
        "delete",
        "invite",
        "revoke",
        "clear",
        "remove",
        "collect",
        "preview",
        "forgetDesigns",
    ]
    id: str = ""
    name: str = Field("", max_length=100)
    title: str = Field("", max_length=100)
    client: str = Field("", max_length=100)
    email: EmailStr | None = None
    industry: str = ""
    text: str = Field("", max_length=5000)
    intro: str = Field("", max_length=600)
    extra: list[str] = Field(default_factory=list, max_length=8)
    version: int = 0
    snapshot: dict | None = None
    days: Literal[0, 7, 30, 90] = 0
    hours: int = Field(48, ge=1, le=720)
    briefs: bool = False
    designs: bool = False
    password: str = ""
    strict: bool = False


def owned(db, u, id):
    p = row(db, projects, (projects.c.id == id) & (projects.c.owner == u.id))
    if not p:
        fail()
    return p


def overview(db, u):
    items = []
    for p in rows(db, projects, projects.c.owner == u.id):
        l = row(db, links, links.c.project == p.id)
        chats = [
            {
                "id": m.id,
                "created": m.created,
                "expires": m.expires,
                "temporary": m.temporary,
                "body": None if m.temporary else read(m.body),
            }
            for m in rows(db, messages, messages.c.project == p.id)
        ]
        items.append(
            {
                "id": p.id,
                "title": p.title,
                "client": p.client,
                "email": p.email,
                "industry": p.industry,
                "version": p.version,
                "text": read(p.request),
                "snapshot": read(p.snapshot),
                "updated": p.updated,
                "state": l.state if l else "Draft",
                "expiry": l.expires if l else None,
                "conversations": sorted(chats, key=lambda m: -m["created"]),
                "preferences": [
                    read(x.body)
                    for x in rows(db, preferences, preferences.c.project == p.id)
                ],
            }
        )
    return {
        "name": u.name,
        "workspace": u.workspace,
        "email": u.email.removeprefix("alias:"),
        "days": u.days,
        "briefs": u.briefs,
        "designs": u.designs,
        "industries": list(profiles),
        "projects": sorted(items, key=lambda x: -x["updated"]),
    }


@router.post("/workspace")
def workspace(b: Action, req: Request, res: Response):
    with engine().begin() as db:
        purge(db)
        u = user(db, req)
        if b.action == "load":
            return overview(db, u)
        if b.action == "logout":
            db.execute(
                delete(sessions).where(sessions.c.id == digest(req.cookies[cookie]))
            )
            res.delete_cookie(cookie, path="/", secure=production)
        elif b.action == "deleteAccount":
            if not passwords.verify(b.password, u.password):
                fail("Check your password.")
            db.execute(delete(accounts).where(accounts.c.id == u.id))
            res.delete_cookie(cookie, path="/", secure=production)
        elif b.action == "profile":
            if not b.name.strip() or not b.title.strip():
                fail("Enter both names.", 400)
            db.execute(
                update(accounts)
                .where(accounts.c.id == u.id)
                .values(
                    name=b.name.strip(),
                    workspace=b.title.strip(),
                    days=b.days,
                    briefs=b.briefs,
                    designs=b.designs,
                )
            )
            if (u.days, u.designs) != (b.days, b.designs):
                db.execute(
                    delete(links).where(
                        links.c.project.in_(
                            select(projects.c.id).where(projects.c.owner == u.id)
                        )
                    )
                )
        elif b.action == "create":
            if (
                not b.title.strip()
                or not b.email
                or not b.client.strip()
                or not b.text.strip()
            ):
                fail("Complete the project details.", 400)
            industry = b.industry or classify(b.text)
            if industry not in profiles:
                fail()
            id = uid()
            db.execute(
                insert(projects).values(
                    id=id,
                    owner=u.id,
                    title=b.title,
                    client=b.client,
                    email=str(b.email),
                    industry=industry,
                    request=seal(b.text),
                    version=1,
                    updated=now(),
                )
            )
            return {"id": id}
        elif b.action == "clear":
            for p in rows(db, projects, projects.c.owner == u.id):
                erase(db, p.id)
        else:
            p = owned(db, u, b.id)
            if b.action == "delete":
                db.execute(delete(projects).where(projects.c.id == p.id))
            if b.action == "save":
                if not u.briefs:
                    fail("Enable brief storage in Settings first.")
                if p.version != b.version:
                    fail("Project changed. Reopen before saving.", 409)
                db.execute(
                    update(projects)
                    .where(projects.c.id == p.id)
                    .values(
                        snapshot=seal(b.snapshot), version=p.version + 1, updated=now()
                    )
                )
            if b.action in ("preview", "invite"):
                industry = b.industry or p.industry
                if industry not in profiles:
                    fail()
                questions = questionnaire(industry, read(p.request))
                history = rows(
                    db,
                    messages,
                    (messages.c.project == p.id) & messages.c.temporary.is_(False),
                )
                follow_up(
                    questions,
                    [read(m.body) for m in sorted(history, key=lambda m: m.created)],
                    b.extra,
                )
                form = dict(
                    **questions,
                    title=p.title,
                    client=p.client,
                    intro=b.intro,
                    industry=industry,
                    days=0 if b.strict else u.days,
                    designs=u.designs and not b.strict,
                    strict=b.strict,
                )
                if b.action == "preview":
                    return form
                db.execute(delete(links).where(links.c.project == p.id))
                token = uid()
                db.execute(
                    insert(links).values(
                        id=uid(),
                        project=p.id,
                        token=digest(token),
                        expires=now() + 3600 * b.hours,
                        state="Issued",
                        form=seal(form),
                    )
                )
                db.execute(
                    update(projects)
                    .where(projects.c.id == p.id)
                    .values(industry=industry, updated=now())
                )
                return {"token": token}
            if b.action == "revoke":
                db.execute(delete(links).where(links.c.project == p.id))
            if b.action == "forgetDesigns":
                db.execute(delete(preferences).where(preferences.c.project == p.id))
            if b.action in ("collect", "remove"):
                return erase(db, p.id, b.text, b.action == "collect")
        return {"ok": True}


def erase(db, pid, mid=None, collect=False):
    where = messages.c.project == pid
    if mid is not None:
        where = where & (messages.c.id == mid)
    if collect:
        record = db.execute(
            delete(messages)
            .where(where, messages.c.temporary.is_(True))
            .returning(messages.c.body)
        ).scalar_one_or_none()
        if not record:
            fail()
        return read(record)
    db.execute(delete(messages).where(where))
    db.execute(
        update(projects)
        .where(projects.c.id == pid)
        .values(snapshot=None, version=projects.c.version + 1)
    )
    return {"ok": True}


class Client(Input):
    action: Literal["challenge", "verify", "submit"]
    token: str = Field(min_length=30, max_length=80)
    code: str = ""
    feedback: str = ""
    grant: str = ""
    answers: dict[str, str] = Field(default_factory=dict, max_length=40)
    choices: dict[str, str] = Field(default_factory=dict, max_length=8)


def invitation(db, token):
    l = (
        db.execute(
            select(links)
            .where(
                links.c.token == digest(token),
                links.c.expires > now(),
                links.c.state != "Submitted",
            )
            .with_for_update()
        )
        .mappings()
        .first()
    )
    if not l:
        fail()
    return l


@router.post("/client")
def client(b: Client):
    purpose = "client:" + digest(b.token)
    if b.action == "challenge":
        with engine().begin() as db:
            l = invitation(db, b.token)
            address = row(db, projects, projects.c.id == l.project).email
        return challenge(address, purpose)
    if b.action == "verify":
        verify(purpose, b.code)
    with engine().begin() as db:
        l = invitation(db, b.token)
        form = read(l.form)
        if b.action == "verify":
            grant = uid()
            db.execute(
                update(links)
                .where(links.c.id == l.id)
                .values(grant_hash=digest(grant), until=now() + 1800, state="Verified")
            )
            return {"grant": grant, "form": form}
        if (
            not l.grant_hash
            or l.until <= now()
            or digest(b.grant) != l.grant_hash
            or form["strict"]
        ):
            fail()
        qs = [
            q
            for q in form["questions"]
            if not q["when"] or b.answers.get("gate") == "Yes"
        ]
        if set(b.answers) != {q["id"] for q in qs} or any(
            not a.strip() for a in b.answers.values()
        ):
            fail("Review the questions again.", 400)
        if any(
            k not in ("Layout", "Palette", "Typography", "Favourite") or v not in styles
            for k, v in b.choices.items()
        ):
            fail()
        claimed = db.execute(
            update(links)
            .where(
                links.c.id == l.id,
                links.c.state == "Verified",
                links.c.grant_hash == digest(b.grant),
            )
            .values(state="Submitted", grant_hash=None)
        )
        if not claimed.rowcount:
            fail()
        body = {
            "turns": [
                {"id": q["id"], "question": q["label"], "answer": b.answers[q["id"]]}
                for q in qs
            ],
            "choices": b.choices,
            "feedback": b.feedback,
        }
        days = form["days"]
        db.execute(
            insert(messages).values(
                id=uid(),
                project=l.project,
                created=now(),
                expires=now() + 86400 * (days or 1),
                body=seal(body),
                temporary=not days,
            )
        )
        if form["designs"] and b.choices:
            db.execute(
                insert(preferences).values(
                    id=uid(),
                    project=l.project,
                    expires=now() + 86400 * 30,
                    body=seal(b.choices),
                )
            )
        db.execute(
            update(projects).where(projects.c.id == l.project).values(updated=now())
        )
        return {"received": True}
