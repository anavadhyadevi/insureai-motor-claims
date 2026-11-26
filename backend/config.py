"""Environment-backed application settings."""
from functools import lru_cache
from pathlib import Path

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = f"sqlite:///{(ROOT / 'backend' / 'insureai.db').as_posix()}"
    jwt_secret: str = Field(default="dev-only-change-this-secret-change-before-use", min_length=32)
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24
    session_idle_minutes: int = Field(default=30, ge=1)
    cors_origins: str = "http://localhost:8081,http://localhost:19006,http://localhost:3000"
    dashboard_origin: str = "http://localhost:5173"
    session_cookie_secure: bool = False
    session_cookie_samesite: str = "lax"
    upload_dir: Path = ROOT / "backend" / "private_uploads"
    # PLACEHOLDERS: tune on validated local data; scorer rank is not a fraud probability.
    fraud_medium_cutoff: float = Field(default=0.60, ge=0.0, le=1.0)
    fraud_high_cutoff: float = Field(default=0.80, ge=0.0, le=1.0)
    # PLACEHOLDER: tune after extraction confidence is calibrated.
    field_confidence_cutoff: float = 0.70
    groq_api_key: str | None = None
    groq_model: str | None = None

    @model_validator(mode="after")
    def validate_fraud_cutoffs(self):
        if self.fraud_high_cutoff < self.fraud_medium_cutoff:
            raise ValueError("FRAUD_HIGH_CUTOFF must be greater than or equal to FRAUD_MEDIUM_CUTOFF")
        if "*" in self.allowed_origins or self.dashboard_origin.strip() == "*":
            raise ValueError("CORS origins must be explicit; wildcard origins are not allowed")
        return self

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
