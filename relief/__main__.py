"""The one command: python -m relief <messages.txt>"""
import sys
from pathlib import Path

from . import pipeline, report


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(argv) != 1:
        print("usage: python -m relief <messages.txt>")
        return 2
    try:
        raw = Path(argv[0]).read_bytes()
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            print("WARNING: file is not UTF-8; read as Windows-1252")
            text = raw.decode("cp1252", errors="replace")
        state, run = pipeline.ingest(text)
    except (OSError, pipeline.InputError) as e:
        print(f"ERROR: {e}")
        return 1
    print(report.plan_text(state))
    print()
    print(report.trace_text(state, only_run=run["n"]))
    print(f"TOTAL TOKENS, all runs: {sum(r['tokens'] for r in state['runs'])}")
    print(f"Saved: {pipeline.paths()[1]}")
    return 1 if run["error"] else 0


sys.exit(main(sys.argv[1:]))
