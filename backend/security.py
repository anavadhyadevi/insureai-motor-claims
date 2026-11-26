from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import uuid

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from passlib.context import CryptContext
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.models import AuthEvent, User, UserSession
from backend.security_log import log_security_event

passwords = CryptContext(schemes=["argon2"], deprecated="auto")
bearer = HTTPBearer(auto_error=False)
COOKIE_NAME = "insureai_session"


def hash_password(password: str) -> str:
    return passwords.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return passwords.verify(password, hashed)


def create_session(db: Session, user: User, user_agent: str | None = None) -> tuple[UserSession, str]:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=settings.jwt_expire_minutes)
    session = UserSession(id=str(uuid.uuid4()), user_id=user.user_id, created_at=now,
                          last_seen_at=now, expires_at=expires,
                          user_agent=user_agent[:200] if user_agent else None)
    db.add(session)
    db.flush()
    db.add(AuthEvent(event="login", user_id=user.user_id, session_id=session.id, timestamp=now))
    token = jwt.encode({"sub": str(user.user_id), "role": user.role, "sid": session.id,
                        "iat": now, "exp": expires}, settings.jwt_secret,
                       algorithm=settings.jwt_algorithm)
    return session, token


def csrf_token(session_id: str) -> str:
    return hmac.new(settings.jwt_secret.encode(), f"csrf:{session_id}".encode(), hashlib.sha256).hexdigest()


@dataclass
class AuthContext:
    user: User
    session: UserSession
    via_cookie: bool


def auth_context(request: Request, creds: HTTPAuthorizationCredentials | None,
                 db: Session) -> AuthContext:
    # A supplied Authorization header always takes precedence, even when invalid.
    authorization_present = request.headers.get("authorization") is not None
    token = creds.credentials if authorization_present and creds else None
    via_cookie = not authorization_present
    if not authorization_present:
        token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(401, "Authentication required", headers={"WWW-Authenticate": "Bearer"})
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        user_id, session_id = int(payload["sub"]), payload["sid"]
    except (jwt.InvalidTokenError, KeyError, ValueError, TypeError):
        raise HTTPException(401, "Invalid or expired session", headers={"WWW-Authenticate": "Bearer"})
    user = db.get(User, user_id)
    session = db.get(UserSession, str(session_id))
    if user is None or session is None or session.user_id != user_id:
        raise HTTPException(401, "Session is no longer valid")
    now = datetime.now(timezone.utc)
    last_seen = session.last_seen_at
    if last_seen.tzinfo is None:
        last_seen = last_seen.replace(tzinfo=timezone.utc)
    expires_at = session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if session.revoked_at is not None or expires_at <= now or last_seen + timedelta(minutes=settings.session_idle_minutes) <= now:
        raise HTTPException(401, "Session expired or revoked; please sign in again")
    if (now - last_seen).total_seconds() >= 60:
        db.execute(update(UserSession).where(
            UserSession.id == session.id,
            UserSession.last_seen_at <= now - timedelta(seconds=60),
        ).values(last_seen_at=now).execution_options(synchronize_session=False))
        db.commit()
    return AuthContext(user=user, session=session, via_cookie=via_cookie)


def get_auth_context(request: Request, creds: HTTPAuthorizationCredentials | None = Depends(bearer),
                     db: Session = Depends(get_db)) -> AuthContext:
    context = auth_context(request, creds, db)
    request.state.auth_context = context
    return context


def current_user(context: AuthContext = Depends(get_auth_context)) -> User:
    return context.user


def current_session(context: AuthContext = Depends(get_auth_context)) -> UserSession:
    return context.session


def require_roles(*roles: str):
    def dependency(request: Request, user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            context = getattr(request.state, "auth_context", None)
            log_security_event("role_check_denial", user_id=user.user_id,
                               session_id=context.session.id if context else None,
                               ip=request.client.host if request.client else None, level=40)
            raise HTTPException(403, "Insufficient role")
        return user
    return dependency


def owned_claim(claim_id: int, user: User, db: Session):
    from backend.models import Claim
    claim = db.get(Claim, claim_id)
    if claim is None:
        raise HTTPException(404, "Claim not found")
    if user.role == "claimant" and claim.policy.user_id != user.user_id:
        raise HTTPException(404, "Claim not found")
    return claim
