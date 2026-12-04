"""ingest(text): the single path used by both the command line and the web service."""
import hashlib
import json
import os
import time
from datetime import datetime
from pathlib import Path

from . import llm, reader, report
from .planner import AREAS, make_plan
from .resolver import build_world, grounding_problem, judge_proposal, norm_date
from .validator import overall, validate

ROOT = Path(__file__).resolve().parent.parent
MAX_CHARS = 10_000


class InputError(Exception):
    pass


def paths():
    state = Path(os.environ.get("RELIEF_STATE", ROOT / "state"))
    out = Path(os.environ.get("RELIEF_OUT", ROOT / "out"))
    return state / "state.json", out / "plan_and_trace.md"


def empty_state():
    return {"hashes": [], "messages": [], "facts": [], "runs": [], "calls": [], "plan": None,
            "checks": [], "status": "No plan yet", "changed": []}


def load():
    file = paths()[0]
    return json.loads(file.read_text(encoding="utf-8")) if file.exists() else empty_state()


def save(state):
    state_file, out_file = paths()
    for file, body in ((state_file, json.dumps(state, ensure_ascii=False, indent=1)),
                       (out_file, report.export(state))):
        file.parent.mkdir(parents=True, exist_ok=True)
        tmp = file.with_suffix(".tmp")
        tmp.write_text(body, encoding="utf-8")
        tmp.replace(file)  # atomic: a crash never leaves half a plan


def reset():
    for file in paths():
        file.unlink(missing_ok=True)


def ingest(text, send=llm.groq_send):
    """Returns (state, run). The previous plan survives any model failure."""
    if not text.strip():
        raise InputError("The input is empty. Plan unchanged.")
    if len(text) > MAX_CHARS:
        raise InputError(f"Input has {len(text)} characters; the limit is {MAX_CHARS}. Nothing was read. "
                         "Split it into smaller files.")
    state = load()
    first = state["plan"] is None
    run = {"n": len(state["runs"]) + 1, "type": "full run" if first else "update",
           "at": datetime.now().isoformat(timespec="seconds"), "log": [], "error": None}
    digest = hashlib.sha256(" ".join(text.split()).encode()).hexdigest()
    if digest in state["hashes"]:
        run["log"].append("Duplicate of an earlier input: no model call, plan unchanged.")
        run.update(calls=0, tokens=0, seconds=0)
        state["runs"].append(run)
        state["changed"] = []
        save(state)
        return state, run

    started = time.monotonic()
    deadline = started + (100 if first else 50)  # margin under the 120 s / 60 s limits
    calls = []
    world, _ = build_world(state["facts"])
    known = "" if first else ", ".join([*world["camps"], *world["vehicles"], *world["windows"]])
    try:
        reading = reader.read(text, known, calls, deadline, send)
    except llm.ModelError as e:
        run["error"] = f"Model failed, previous plan kept: {e}"
        reading = None
    for call in calls:
        call.update(n=len(state["calls"]) + 1, run=run["n"])
        state["calls"].append(call)
    if reading:
        before = json.dumps(state)
        try:
            _apply(state, run, text, reading, first)
            state["hashes"].append(digest)
        except Exception as e:  # odd model values must never destroy the last good plan
            state, run["log"] = json.loads(before), []
            run["error"] = f"Could not apply the reading, previous plan kept: {type(e).__name__}: {e}"
    tokens = [c["usage"]["total"] for c in calls if c["usage"]]
    run.update(calls=len(calls), tokens=sum(tokens), seconds=round(time.monotonic() - started, 2),
               unreported=len(calls) - len(tokens))
    state["runs"].append(run)
    save(state)
    return state, run


def _apply(state, run, text, reading, first):
    offset = len(state["messages"])
    new = {}
    for m in reading.messages:
        new[m.id] = {"id": offset + len(new) + 1, "sender": m.sender, "date": norm_date(m.date), "cls": m.cls,
                     "run": run["n"], "status": "irrelevant" if m.cls == "irrelevant" else "no change",
                     "reasons": [], "quotes": []}
        if m.cls == "irrelevant":
            new[m.id]["reasons"].append("no effect on the relief plan")
    state["messages"] += new.values()

    proposals, accepted = [], []
    next_id = len(state["facts"]) + 1
    for fact in (f.model_dump() for f in reading.facts):
        msg = new.get(fact["m"])
        if not msg:
            run["log"].append(f"Dropped a fact that points to no message: {fact['quote']}")
            continue
        if fact["quote"] not in msg["quotes"]:
            msg["quotes"].append(fact["quote"])
        problem = grounding_problem(fact, text)
        if fact["kind"] in ("days", "release"):
            fact["target"] = norm_date(fact["target"])
            if fact["kind"] == "release" and not fact["target"]:
                problem = problem or "cannot determine the release date"
        if not problem and fact["kind"] == "access_open":
            problem = "reopening a route is high impact: held until a coordinator confirms (road stays closed)"
        if problem:
            msg["status"] = "held"
            msg["reasons"].append(problem)
        elif fact["kind"] == "proposal":
            proposals.append((msg, fact))
        else:
            # undated input: oldest in the first pack, newest in an update
            when = msg["date"] or ("00-00" if first else "99-99")
            fact.update(id=next_id, msg=msg["id"], when=when)
            next_id += 1
            accepted.append((msg, fact))
    state["facts"] += [f for _, f in accepted]

    # a relevant message that produced no fact must stay visible, never silently ignored
    seen = {f.m for f in reading.facts}
    for local, msg in new.items():
        if local not in seen and msg["cls"] != "irrelevant":
            msg["status"] = "held"
            msg["reasons"].append("nothing could be extracted: a coordinator must read this message")
            state["facts"].append({**dict.fromkeys(("subject", "target", "value", "value2", "count", "flag", "topic")),
                                   "kind": "other", "m": local, "msg": msg["id"], "id": next_id,
                                   "when": "99-99", "quote": f"message from {msg['sender']} not understood"})
            next_id += 1

    world, stale = build_world(state["facts"])
    for msg, f in proposals:  # judged against the rules as they now stand
        status, reason = judge_proposal(f, world)
        msg["status"] = status
        msg["reasons"].append(reason)
    by_msg = {}
    for f in state["facts"]:
        by_msg.setdefault(f["msg"], []).append(f["id"])
    for msg in state["messages"]:
        ids = by_msg.get(msg["id"])
        if not ids or msg["status"] in ("held", "rejected"):
            continue
        if all(i in stale for i in ids):
            msg["status"], msg["reasons"] = "stale", ["superseded by a newer message or the count rule"]
        else:
            msg["status"] = "applied"

    old = state["plan"] or {}
    state["plan"] = make_plan(world)
    state["plan"] = json.loads(json.dumps(state["plan"]))  # same shape as when reloaded
    state["checks"] = validate(world, state["plan"])
    state["status"] = overall(state["plan"], state["checks"])
    state["changed"] = [a for a in AREAS if old and _figures(old[a]) != _figures(state["plan"][a])]
    for msg in new.values():
        run["log"].append(f"msg {msg['id']} ({msg['sender']}): {msg['status']}"
                          + (": " + "; ".join(msg["reasons"]) if msg["reasons"] else ""))
    if not first:
        run["log"].append("Areas changed: " + (", ".join(state["changed"]) or "none")
                          + ". Areas recalculated by plain code; only 'reading' used the model.")
    run["log"] += [f"{a}: {i}" for a in AREAS for i in state["plan"][a]["issues"]]


def _figures(area):
    return json.dumps([area["key"], area["rows"], area["issues"]], sort_keys=True)
