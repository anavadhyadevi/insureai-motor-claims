"""Environment-backed application settings."""
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = f"sqlite:///{(ROOT / 'backend' / 'insureai.db').as_posix()}"
    jwt_secret: str = Field(default="dev-only-change-this-secret-change-before-use", min_length=32)
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24
    cors_origins: str = "http://localhost:8081,http://localhost:19006,http://localhost:3000"
    upload_dir: Path = ROOT / "backend" / "private_uploads"
    # PLACEHOLDER: tune using validated project data; never treat as a fraud verdict.
    fraud_score_cutoff: float = 0.70
    # PLACEHOLDER: tune after extraction confidence is calibrated.
    field_confidence_cutoff: float = 0.70

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
