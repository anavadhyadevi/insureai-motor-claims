"""Privacy-minimal JSON-lines security logging."""
import json
import logging
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path

LOG_PATH = Path(__file__).resolve().parents[1] / "logs" / "security.log"
_LOGGER_NAME = "insureai.security"


class _JsonFormatter(logging.Formatter):
    def format(self, record):
        data = getattr(record, "security_event", {})
        return json.dumps({
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "level": record.levelname,
            "event": data.get("event"),
            "user_id": data.get("user_id"),
            "session_id": data.get("session_id"),
            "claim_id": data.get("claim_id"),
            "ip": data.get("ip"),
        }, separators=(",", ":"))


def configure_security_logger(path=LOG_PATH):
    logger = logging.getLogger(_LOGGER_NAME)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    for handler in logger.handlers[:]:
        logger.removeHandler(handler)
        handler.close()
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(path, maxBytes=1024 * 1024, backupCount=5, encoding="utf-8")
    handler.setFormatter(_JsonFormatter())
    logger.addHandler(handler)
    return logger


_logger = configure_security_logger()


def log_security_event(event, *, user_id=None, session_id=None, claim_id=None, ip=None,
                       level=logging.INFO):
    _logger.log(level, "security event", extra={"security_event": {
        "event": event, "user_id": user_id, "session_id": session_id,
        "claim_id": claim_id, "ip": ip,
    }})
