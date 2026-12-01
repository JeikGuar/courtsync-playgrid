from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.config import settings
from app.database import SessionLocal, engine
from app.routers import auth, courts, reports, reservations, users
from app.seed import seed_demo_data


@asynccontextmanager
async def lifespan(_: FastAPI):
    # El esquema lo crea Alembic (`alembic upgrade head`); aquí solo se cargan los datos demo si faltan.
    if settings.seed_demo_data:
        with SessionLocal() as db:
            seed_demo_data(db)
    yield


app = FastAPI(title="PlayGrid API", version="0.2.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"], expose_headers=["Content-Disposition"])

for module in (auth, courts, reservations, reports, users):
    app.include_router(module.router)


@app.get("/api/health", tags=["health"])
def health():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return JSONResponse(status_code=503, content={"status": "error", "database": engine.dialect.name})
    return {"status": "ok", "database": engine.dialect.name}
