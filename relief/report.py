"""Plain-text plan and trace, for the terminal and the uploaded file."""
from .planner import AREAS

DISCLAIMER = ("Advisory only. A coordinator must check this plan before acting. "
              "Unchecked or unmet items are listed as issues.")


def plan_text(state):
    lines = [f"PLAN STATUS: {state['status']}", DISCLAIMER]
    if not state["plan"]:
        return "\n".join(lines)
    for name in AREAS:
        area = state["plan"][name]
        lines += ["", f"== {name.upper()} [{area['status']}]"]
        lines += [f"  {k}: {_show(v)}" for k, v in area["key"].items()]
        lines += ["  - " + ", ".join(f"{k}={_show(v)}" for k, v in row.items()) for row in area["rows"]]
        lines += [f"  note: {n}" for n in area["notes"]]
        lines += [f"  ISSUE: {i}" for i in area["issues"]]
        lines += [f"  sources: {'; '.join(area['sources'])}"]
    lines += ["", "== CHECKS"] + [f"  {c['id']} {c['result'].upper():7} {c['name']}" for c in state["checks"]]
    lines += ["", "== MESSAGES"]
    lines += [f"  msg {m['id']} [{m['status']}] {m['sender']} {m['date'] or ''} " + "; ".join(m["reasons"])
              for m in state["messages"]]
    return "\n".join(lines)


def trace_text(state, only_run=None):
    lines = ["== TRACE"]
    for run in state["runs"]:
        if only_run and run["n"] != only_run:
            continue
        lines += ["", f"--- run {run['n']} ({run['type']}) {run['at']}"]
        for c in (c for c in state["calls"] if c["run"] == run["n"]):
            u = c["usage"]
            tokens = (f"input={u['in']} output={u['out']} total={u['total']}" if u
                      else "not reported by the model")
            lines += [f"CALL {c['n']} model={c['model']} area={c['area']} seconds={c.get('seconds')}",
                      f"  INPUT: {c['input']}", f"  OUTPUT: {c['output']}", f"  TOKENS: {tokens}"]
            if c["error"]:
                lines.append(f"  ERROR: {c['error']}")
        if run["error"]:
            lines.append(f"ERROR: {run['error']}")
        lines += [f"  {entry}" for entry in run["log"]]
        label = "TOTAL for this " + run["type"]
        extra = f" ({run['unreported']} call(s) reported no usage)" if run.get("unreported") else ""
        lines.append(f"{label}: {run['calls']} call(s), {run['tokens']} tokens, {run['seconds']} s{extra}")
    lines.append(f"\nTOTAL TOKENS, all runs: {sum(r['tokens'] for r in state['runs'])}")
    return "\n".join(lines)


def export(state):
    return f"# ReliefDesk plan and trace\n\n{plan_text(state)}\n\n{trace_text(state)}\n"


def _show(v):
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    if isinstance(v, list):
        return "+".join(v)
    return f"{v:,}" if isinstance(v, (int, float)) and not isinstance(v, bool) else v
