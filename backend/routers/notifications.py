from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Notification, User
from backend.security import current_user

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("")
def list_notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    items = db.scalars(select(Notification).where(Notification.user_id == user.user_id).order_by(Notification.created_at.desc()))
    return [{"notification_id": n.notification_id, "claim_id": n.claim_id, "message": n.message,
             "is_read": n.is_read, "created_at": n.created_at} for n in items]


@router.post("/{notification_id}/read")
def mark_read(notification_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    item = db.get(Notification, notification_id)
    if not item or item.user_id != user.user_id:
        raise HTTPException(404, "Notification not found")
    item.is_read = True; db.commit()
    return {"notification_id": item.notification_id, "is_read": True}
