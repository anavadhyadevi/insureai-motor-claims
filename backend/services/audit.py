from backend.models import AuditLog, Claim


def record(db, claim: Claim, actor_type: str, actor: str, action: str, details: dict):
    db.add(AuditLog(claim_id=claim.claim_id, actor_type=actor_type, actor=actor,
                    action=action, details=details))
