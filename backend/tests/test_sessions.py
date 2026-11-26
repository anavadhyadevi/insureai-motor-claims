from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy import select

from backend.config import settings
from backend.models import AuthEvent, User, UserSession


def register(client, email):
    response = client.post("/api/auth/register", json={
        "name": "Session Test", "email": email, "password": "safe-password-123",
    })
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def investigator_login(client, db_session, email="reviewer@example.com"):
    register(client, email)
    user = db_session.scalar(select(User).where(User.email == email))
    user.role = "investigator"
    db_session.commit()
    return client.post("/api/auth/login", json={
        "email": email, "password": "safe-password-123",
    }).json()["access_token"]


def test_logout_revokes_old_token_and_records_privacy_minimal_events(client, db_session):
    token = register(client, "logout@example.com")
    assert client.post("/api/auth/logout", headers=bearer(token)).status_code == 200
    assert client.get("/api/auth/me", headers=bearer(token)).status_code == 401
    events = db_session.scalars(select(AuthEvent)).all()
    assert [event.event for event in events] == ["login", "logout"]
    assert all(set(event.__dict__) >= {"event", "user_id", "session_id", "timestamp"} for event in events)
    assert "email" not in AuthEvent.__table__.columns
    assert "claim_id" not in AuthEvent.__table__.columns


def test_idle_expiry_and_revoked_session_return_clean_401(client, db_session, monkeypatch):
    token = register(client, "idle@example.com")
    session = db_session.scalar(select(UserSession))
    session.last_seen_at = datetime.now(timezone.utc) - timedelta(minutes=31)
    db_session.commit()
    response = client.get("/api/auth/me", headers=bearer(token))
    assert response.status_code == 401
    assert "session" in response.json()["detail"].lower()

    fresh = client.post("/api/auth/login", json={"email": "idle@example.com", "password": "safe-password-123"}).json()["access_token"]
    fresh_session_id = jwt.decode(fresh, settings.jwt_secret, algorithms=[settings.jwt_algorithm])["sid"]
    active = db_session.get(UserSession, fresh_session_id)
    active.revoked_at = datetime.now(timezone.utc)
    db_session.commit()
    assert client.get("/api/auth/me", headers=bearer(fresh)).status_code == 401


def test_last_seen_updates_at_most_once_per_minute(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "session_idle_minutes", 180)
    token = register(client, "last-seen@example.com")
    session = db_session.scalar(select(UserSession))
    session.last_seen_at = datetime.now(timezone.utc) - timedelta(minutes=2)
    db_session.commit()
    headers = bearer(token)
    assert client.get("/api/auth/me", headers=headers).status_code == 200
    db_session.refresh(session)
    first_touch = session.last_seen_at
    assert client.get("/api/auth/me", headers=headers).status_code == 200
    db_session.refresh(session)
    assert session.last_seen_at == first_touch


def test_claimant_lists_only_own_sessions_without_credentials(client, db_session):
    one = register(client, "sessions-one@example.com")
    register(client, "sessions-two@example.com")
    listed = client.get("/api/auth/sessions", headers=bearer(one))
    assert listed.status_code == 200
    rows = listed.json()
    assert len(rows) == 1
    assert "access_token" not in str(rows) and "session_secret" not in str(rows)
    assert "token" not in rows[0]
    assert db_session.scalar(select(UserSession).where(UserSession.id == rows[0]["id"])) is not None


def test_cookie_mutation_requires_csrf_and_bearer_skips_csrf(client, db_session):
    token = investigator_login(client, db_session)
    response = client.post("/api/auth/dashboard-login", json={
        "email": "reviewer@example.com", "password": "safe-password-123",
    }, headers={"User-Agent": "x" * 300})
    assert response.status_code == 200
    assert "access_token" not in response.json()
    assert response.cookies.get("insureai_session")
    session = db_session.scalar(select(UserSession).order_by(UserSession.created_at.desc()))
    assert len(session.user_agent) == 200
    assert client.post("/api/auth/logout").status_code == 403

    # An Authorization header has precedence over the cookie and skips CSRF validation.
    result = client.post("/api/auth/logout", headers=bearer(token))
    assert result.status_code == 200


def test_logout_all_revokes_every_session(client, db_session):
    first = register(client, "all-sessions@example.com")
    second = client.post("/api/auth/login", json={
        "email": "all-sessions@example.com", "password": "safe-password-123",
    }).json()["access_token"]
    response = client.post("/api/auth/logout-all", headers=bearer(first))
    assert response.status_code == 200
    assert response.json()["revoked"] == 2
    assert client.get("/api/auth/me", headers=bearer(first)).status_code == 401
    assert client.get("/api/auth/me", headers=bearer(second)).status_code == 401
    assert db_session.scalars(select(UserSession).where(UserSession.revoked_at.is_(None))).all() == []


def test_legacy_token_without_session_id_returns_clean_401(client):
    token = jwt.encode({
        "sub": "1", "role": "claimant", "iat": datetime.now(timezone.utc),
        "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
    }, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    response = client.get("/api/auth/me", headers=bearer(token))
    assert response.status_code == 401
    assert "session" in response.json()["detail"].lower()


def test_dashboard_login_user_agent_truncates_and_no_token_in_body(client, db_session):
    response_token = investigator_login(client, db_session, "user-agent@example.com")
    assert response_token
    response = client.post("/api/auth/dashboard-login", json={
        "email": "user-agent@example.com", "password": "safe-password-123",
    }, headers={"User-Agent": "a" * 240})
    assert response.status_code == 200
    assert set(response.json()) == {"csrf_token", "user"}
    row = db_session.scalar(select(UserSession).where(UserSession.user_id == db_session.scalar(
        select(User.user_id).where(User.email == "user-agent@example.com")), UserSession.user_agent == "a" * 200))
    assert row.user_agent == "a" * 200
