"""Configuración leída desde variables de entorno (ver backend/.env.example)."""
import os


def _bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    def __init__(self) -> None:
        self.database_url: str = os.getenv("DATABASE_URL", "postgresql+psycopg://playgrid:playgrid@localhost:5432/playgrid")
        self.secret_key: str = os.getenv("SECRET_KEY", "playgrid-development-secret-change-in-production")
        self.algorithm: str = "HS256"
        self.token_hours: int = int(os.getenv("TOKEN_HOURS", "8"))
        self.seed_demo_data: bool = _bool(os.getenv("SEED_DEMO_DATA"), True)
        self.cors_origins: list[str] = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",") if o.strip()]


settings = Settings()
