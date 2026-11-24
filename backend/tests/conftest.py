import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base, get_db
from backend.main import app
from backend import models  # noqa: F401


class _TestFraudScorer:
    def score(self, _frame):
        import numpy as np
        return np.array([0.42])


@pytest.fixture(autouse=True)
def mock_fraud_scorer(monkeypatch):
    """Pytest must not deserialize the large production model artifact."""
    from backend.services import fraud
    monkeypatch.setattr(fraud, "load_scorer", lambda: _TestFraudScorer())


@pytest.fixture
def db_session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()
    try:
        yield session
    finally:
        session.close(); Base.metadata.drop_all(engine); engine.dispose()


@pytest.fixture
def client(db_session):
    def override_db():
        yield db_session
    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
