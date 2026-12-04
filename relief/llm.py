"""One wrapper for every model call: logging, retry, call cap and deadline."""
import json
import os
import time
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

MAX_CALLS = 5
MAX_OUTPUT_TOKENS = 4500  # shortcut: prompt + this must fit the 8k tokens/min free limit


class ModelError(Exception):
    pass


def model_name():
    return os.environ.get("GROQ_MODEL", "")


def groq_send(messages, schema, timeout):
    """Real call. Returns (text, usage dict or None, model name, finish reason)."""
    from groq import Groq

    extra = {}
    if "gpt-oss" in model_name():
        extra = {"reasoning_effort": "low", "include_reasoning": False}
    client = Groq(max_retries=0, timeout=timeout)  # no hidden SDK retries: every call is traced
    r = client.chat.completions.create(
        model=model_name(), messages=messages, temperature=0,
        # the provider counts this reservation against the per-minute limit, so size it to the input
        max_completion_tokens=min(MAX_OUTPUT_TOKENS, 2500 + int(len(messages[-1]["content"]) * 1.4)),
        response_format={"type": "json_schema",
                         "json_schema": {"name": "reading", "strict": True, "schema": schema}},
        **extra)
    usage = None
    if r.usage:
        usage = {"in": r.usage.prompt_tokens, "out": r.usage.completion_tokens,
                 "total": r.usage.total_tokens}
    return r.choices[0].message.content, usage, r.model, r.choices[0].finish_reason


def call(messages, schema, parse, area, calls, deadline, send=groq_send):
    """Call with one retry. Appends every attempt to `calls`, successful or not."""
    last = "no attempt made"
    for attempt in range(2):
        left = deadline - time.monotonic()
        if left <= 1 or len(calls) >= MAX_CALLS:
            break
        record = {"model": model_name(), "area": area,
                  "input": json.dumps({"messages": messages, "schema": schema}, ensure_ascii=False),
                  "output": "", "usage": None, "error": None}
        calls.append(record)
        started = time.monotonic()
        try:
            text, usage, used_model, finish = send(messages, schema, left)
            record.update(output=text or "", usage=usage, model=used_model)
            if finish == "length":
                raise ValueError("model output was cut off")
            result = parse(text)
            record["seconds"] = round(time.monotonic() - started, 2)
            return result
        except Exception as e:  # any provider or parse failure must leave the old plan intact
            last = f"{type(e).__name__}: {e}"[:300]
            record["error"] = last
            record["seconds"] = round(time.monotonic() - started, 2)
            wait = _retry_after(e)
            if wait and attempt == 0:
                if wait >= deadline - time.monotonic() - 2:
                    break
                time.sleep(wait)
    raise ModelError(last)


def _retry_after(e):
    response = getattr(e, "response", None)
    try:
        return float(response.headers.get("retry-after"))
    except (AttributeError, TypeError, ValueError):
        return 0
