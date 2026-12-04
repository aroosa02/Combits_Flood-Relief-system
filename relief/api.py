"""Local web service. No login: bind to 127.0.0.1 only."""
import threading

from fastapi import FastAPI, HTTPException
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import llm, pipeline, report

app = FastAPI(title="ReliefDesk")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])
busy = threading.Lock()


class NewMessages(BaseModel):
    text: str = Field(min_length=1, max_length=pipeline.MAX_CHARS)


class Confirm(BaseModel):
    confirm: bool


def view(state):
    return {k: state[k] for k in ("plan", "messages", "runs", "calls", "checks", "status", "changed")} | {
        "disclaimer": report.DISCLAIMER, "model": llm.model_name()}


@app.get("/api/state")
def get_state():
    return view(pipeline.load())


@app.post("/api/messages")
def post_messages(body: NewMessages):
    if not busy.acquire(blocking=False):
        raise HTTPException(409, "Another update is still running")
    try:
        state, run = pipeline.ingest(body.text)
    except pipeline.InputError as e:
        raise HTTPException(422, str(e))
    finally:
        busy.release()
    return view(state) | {"error": run["error"]}


@app.post("/api/reset")
def post_reset(body: Confirm):
    if not body.confirm:
        raise HTTPException(422, "Set confirm to true")
    with busy:
        pipeline.reset()
    return {"ok": True}


@app.get("/api/export", response_class=PlainTextResponse)
def get_export():
    return report.export(pipeline.load())


dist = pipeline.ROOT / "web" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))
