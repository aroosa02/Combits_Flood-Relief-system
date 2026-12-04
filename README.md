# ReliefDesk

Turns a pack of messy flood-relief messages (English and Roman Urdu) into a plan for shelter, food, transport, medical, budget and volunteer shifts.

**Advisory only. A coordinator must check the plan before acting.**

## Setup

```
python -m venv venv
venv\Scripts\pip install -r requirements.txt
copy .env.example .env        (then fill GROQ_API_KEY and GROQ_MODEL)
cd web && npm install && npm run build && cd ..
```

## Run

```
venv\Scripts\python -m relief <messages.txt>     # the one command: first pack and every update
venv\Scripts\python -m relief.reset              # start again
venv\Scripts\python -m uvicorn relief.api:app --host 127.0.0.1   # web page at http://127.0.0.1:8000
venv\Scripts\python -m unittest discover -s tests -t .
```

The plan and full trace are saved to `out/plan_and_trace.md` after every run.

## How it works

```
text -> Reader (model) -> grounding check -> gates -> accepted facts -> planner -> validator -> plan + trace
```

| Part | What it does | Without it |
|------|--------------|------------|
| `reader.py` (model) | Reads language into typed facts | New wording is unreadable |
| `llm.py` | One retry, 5-call cap, deadline, logs every attempt | Unproven tokens, hung runs |
| `resolver.py` | Checks quotes and numbers, picks between conflicting facts, rejects actions that break a rule | Invented or stale facts reach the plan |
| `planner.py` | All arithmetic and allocation | No plan |
| `validator.py` | Re-checks the finished plan | A planner bug goes unnoticed |
| `pipeline.py` | Single entry point, atomic save, duplicate detection | CLI and web would differ |
| `api.py`, `web/` | One-page view | Plan readable only in a terminal |

## Model choice

`openai/gpt-oss-20b` on Groq: small, supports strict JSON schema output, low reasoning effort. One call per run. Larger models and one-agent-per-area designs were rejected: more tokens, no extra need. Whether it is on the organisers' small-model list is **not yet confirmed**.

## Rules

- A **reported fact** is applied, even if it causes a shortage. A **proposed action** never changes the plan: it is rejected with the rule it breaks, or held.
- A fact is held if its quote is not in the message, or (for key figures) its number is not written there.
- A reopened route is held until a coordinator confirms.
- Missing facts show as "cannot determine". No defaults are invented.
- A message the model cannot turn into a fact is flagged for a person to read.

Priority when supplies fall short:

| ID | Rule |
|----|------|
| P-01 | Never exceed camp capacity; list unsheltered families. Camps with fewer access limits fill first |
| P-02 | Fund food days in order; report the first uncovered day |
| P-03 | Shelter and transport fund pays vehicle trips before bedding kits |
| P-04 | Medical shortfall is reported; a person decides who is served |
| P-05 | Fill earlier shifts first, one volunteer per camp at a time; never break the hour limit |

## Assumptions

- One bulk food delivery, unless money released by day 1 cannot cover it (then daily).
- Truck loads count ration weight only; bedding and medicine weights are not given.
- One vehicle trip may drop at several camps. One medicine trip per powered vehicle used.
- Medicines travel only on powered vehicles when one exists.
- "Truck trips" counts trips by vehicles whose name contains "truck".

## Limitations

- Rules outside the known kinds are **flagged, not enforced**.
- A matching quote shows the words exist, not that the model read them correctly.
- A believable false fact from any sender is accepted; senders are not authenticated.
- Number words ("six hundred") are held for key figures.
- Duplicate detection works on a whole file, not on single messages.
- Medicines use powered vehicles even when no cold-chain rule is stated.
- No login; local use only. Message text is sent to the model provider.
- Free-plan limit of 8,000 tokens per minute: back-to-back runs may wait or fail (the old plan is kept).
- Input limit 10,000 characters.
- Access safety checks share one matching function between planner and validator.

## Rubric mapping

| Requirement | Code | Test | Criterion |
|-------------|------|------|-----------|
| Six areas, funds, capacity, access, cold chain | `planner.py`, `validator.py` | `test_figures_funds_access_and_cold_chain`, `test_ban_applies_to_longer_vehicle_name` | Plan output |
| Model reads, code computes; errors do not crash | `reader.py`, `llm.py` | `test_model_failure_keeps_plan_and_logs_attempts`, `test_call_cap` | AI integration |
| Updates | `pipeline.py` | `test_real_change_updates_only_affected_areas` | Handling change |
| Wrong message with specific rule | `resolver.judge_proposal` | `test_wrong_action_rejected_with_rule_and_plan_unchanged` | Wrong message |
| Priority rule, sources, honest trace | `planner.py`, `report.py` | `test_volunteer_shortage_is_declared` | Decision quality, integrity |
| No invented facts | `resolver.grounding_problem` | `test_invented_number_or_quote_is_held`, `test_missing_fact_is_not_invented` | Integrity |
| Safety holds | `pipeline.py` | `test_route_reopening_waits_for_a_person`, `test_message_with_no_facts_is_not_silently_dropped` | Wrong message |
| Interface | `api.py`, `web/` | `test_api_validation` (API only; page checked by hand) | UI/UX |

Tests use a stand-in model and invented data. They prove the plain code, not the model's reading.
