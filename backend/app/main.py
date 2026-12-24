import logging
import os
from pathlib import Path
from time import perf_counter

from app.config import settings
from app.core.request_limits import RequestLimits, error
from app.routes import brief, private, reply, review
from app.routes.analyze import router
from app.schemas.project import ErrorResponse
from app.services.hosted import configured_adapters
from app.services.inference import Failure, current
from app.services.sequential import Sequential
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

app = FastAPI(title="BriefReady")
app.state.adapters = configured_adapters(settings)


@app.middleware("http")
async def inference_scope(request, call_next):
    runner = Sequential(
        request.app.state.adapters,
        settings.llm_timeout_seconds,
        settings.inference_deadline_seconds,
    )
    token = current.set(runner)
    started = perf_counter()
    try:
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response
    except Exception:  # noqa: BLE001 - final HTTP boundary must never disclose exception data
        return error(
            500, "internal", "Processing failed. Your existing work is unchanged."
        )
    finally:
        current.reset(token)
        if runner.metrics:
            runner.metrics["elapsed_seconds"] = perf_counter() - started
            logging.getLogger("briefready.metrics").info(
                "Inference metrics %s", dict(runner.metrics)
            )


app.add_middleware(RequestLimits)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_methods=["GET", "POST"],
    allow_credentials=True,
    allow_headers=["Content-Type", "X-BriefReady"],
    expose_headers=["X-Max-Request-Length"],
)
app.include_router(router)
if not (private.production and not os.getenv("DATABASE_URL")):
    app.include_router(private.router)
app.include_router(review.router)
app.include_router(brief.router)
app.include_router(reply.router)


@app.exception_handler(Failure)
async def failure(request, exc):
    error = ErrorResponse(
        code=exc.code, message=str(exc), retryable=exc.retryable, details=None
    )
    return JSONResponse(error.model_dump(), status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return await failure(
        request,
        Failure(
            422,
            "invalid_input",
            "Enter a valid request, project snapshot or action. Check required fields and IDs.",
        ),
    )


@app.exception_handler(StarletteHTTPException)
async def http_error(request, exc):
    return error(
        exc.status_code,
        "http_error",
        {404: "Endpoint not found.", 405: "Method not allowed."}.get(
            exc.status_code, "Invalid HTTP request."
        ),
    )


# Optional same-origin public build.


site = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if private.production and site.is_dir():
    app.mount("/", StaticFiles(directory=site, html=True))
