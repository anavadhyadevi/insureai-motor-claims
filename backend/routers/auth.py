from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AuthEvent, User, UserSession
from backend.schemas import LoginInput, UserCreate, UserOut, UserProfileUpdate
from backend.config import settings
from backend.security import COOKIE_NAME, create_session, csrf_token, current_user, get_auth_context, hash_password, verify_password, AuthContext
from backend.security_log import log_security_event

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", status_code=201)
def register(payload: UserCreate, request: Request, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == payload.email.lower())):
        raise HTTPException(409, "Email is already registered")
    user = User(name=payload.name, email=payload.email.lower(), phone=payload.phone,
                password_hash=hash_password(payload.password), role="claimant")
    db.add(user); db.flush()
    _, token = create_session(db, user, request.headers.get("user-agent"))
    db.commit(); db.refresh(user)
    return {"access_token": token, "token_type": "bearer", "user": UserOut.model_validate(user)}


@router.post("/login")
def login(payload: LoginInput, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        log_security_event("login_failure", user_id=user.user_id if user else None,
                           ip=request.client.host if request.client else None, level=40)
        raise HTTPException(401, "Invalid email or password")
    session, token = create_session(db, user, request.headers.get("user-agent"))
    db.commit()
    log_security_event("login_success", user_id=user.user_id, session_id=session.id,
                       ip=request.client.host if request.client else None)
    return {"access_token": token, "token_type": "bearer", "user": UserOut.model_validate(user)}


@router.post("/dashboard-login")
def dashboard_login(payload: LoginInput, request: Request, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        log_security_event("login_failure", user_id=user.user_id if user else None,
                           ip=request.client.host if request.client else None, level=40)
        raise HTTPException(401, "Invalid email or password")
    if user.role not in {"investigator", "admin"}:
        log_security_event("role_check_denial", user_id=user.user_id,
                           ip=request.client.host if request.client else None, level=40)
        raise HTTPException(403, "This dashboard is available to investigator accounts only")
    session, token = create_session(db, user, request.headers.get("user-agent"))
    db.commit()
    log_security_event("login_success", user_id=user.user_id, session_id=session.id,
                       ip=request.client.host if request.client else None)
    response.set_cookie(COOKIE_NAME, token, httponly=True, secure=settings.session_cookie_secure,
                        samesite=settings.session_cookie_samesite, max_age=settings.jwt_expire_minutes * 60,
                        path="/api")
    return {"csrf_token": csrf_token(session.id), "user": UserOut.model_validate(user)}


@router.post("/logout")
def logout(response: Response, context: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    if context.session.revoked_at is None:
        context.session.revoked_at = now
        db.add(AuthEvent(event="logout", user_id=context.user.user_id,
                         session_id=context.session.id, timestamp=now))
        db.commit()
        log_security_event("logout", user_id=context.user.user_id, session_id=context.session.id)
    response.delete_cookie(COOKIE_NAME, path="/api", secure=settings.session_cookie_secure,
                           httponly=True, samesite=settings.session_cookie_samesite)
    return {"status": "logged_out"}


@router.post("/logout-all")
def logout_all(response: Response, context: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    active = list(db.scalars(select(UserSession).where(
        UserSession.user_id == context.user.user_id, UserSession.revoked_at.is_(None))))
    for session in active:
        session.revoked_at = now
        db.add(AuthEvent(event="logout" if session.id == context.session.id else "revocation",
                         user_id=context.user.user_id, session_id=session.id, timestamp=now))
    db.commit()
    for session in active:
        log_security_event("session_revoke", user_id=context.user.user_id, session_id=session.id)
    response.delete_cookie(COOKIE_NAME, path="/api", secure=settings.session_cookie_secure,
                           httponly=True, samesite=settings.session_cookie_samesite)
    return {"status": "logged_out_all", "revoked": len(active)}


@router.get("/sessions")
def list_sessions(context: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    rows = db.scalars(select(UserSession).where(UserSession.user_id == context.user.user_id)
                      .order_by(UserSession.created_at.desc())).all()
    return [{"id": item.id, "created_at": item.created_at, "last_seen_at": item.last_seen_at,
             "expires_at": item.expires_at, "revoked_at": item.revoked_at,
             "user_agent": item.user_agent} for item in rows]


@router.get("/csrf")
def get_csrf(context: AuthContext = Depends(get_auth_context)):
    return {"csrf_token": csrf_token(context.session.id)}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(payload: UserProfileUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    updates = payload.model_dump(exclude_unset=True)
    if "email" in updates and updates["email"] is not None:
        email = str(updates["email"]).lower()
        existing = db.scalar(select(User).where(User.email == email, User.user_id != user.user_id))
        if existing:
            raise HTTPException(409, "Email is already registered")
        updates["email"] = email
    for field, value in updates.items():
        setattr(user, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "Email is already registered") from exc
    db.refresh(user)
    return user
