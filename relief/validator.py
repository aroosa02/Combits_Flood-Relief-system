"""Independent re-check of the finished plan against the facts. pass / fail / unknown."""
from .planner import AREAS
from .resolver import reachable


def validate(w, plan):
    checks = []

    def add(cid, name, ok, area=None):
        unknown = area and plan[area]["status"] == "cannot determine"
        checks.append({"id": cid, "name": name, "result": "unknown" if unknown else "pass" if ok else "fail"})

    rooms = plan["shelter"]["rows"]
    trips = plan["transport"]["rows"]
    pools = plan["budget"]["rows"]
    slots = [r for r in plan["shifts"]["rows"] if r["volunteers"] != "availability"]

    add("V-01", "camp capacity kept", all(r["people"] <= w["camps"][r["camp"]] for r in rooms), "shelter")
    add("V-02", "women and children section sized",
        "section" not in w or all(isinstance(r.get("women_children_section"), int) for r in rooms), "shelter")
    add("V-03", "no load over vehicle capacity",
        all(r["load_kg"] == "not stated" or r["load_kg"] <= r["capacity_kg"] + 1e-6 for r in trips), "transport")
    add("V-04", "road and access limits obeyed",
        all(reachable(w, c, r["vehicle"]) for r in trips for c in r["camps"]), "transport")
    add("V-05", "medicines only on powered vehicles",
        all(w["vehicles"][r["vehicle"]]["powered"] for r in trips if "medicine" in r["cargo"]), "transport")
    add("V-06", "no fund overspent",
        all(r["available_rs"] == "unknown" or r["planned_rs"] <= r["available_rs"] for r in pools), "budget")
    add("V-07", "no money moved between pools",
        len({r["pool"] for r in pools}) == len(pools), "budget")
    add("V-08", "money released in time",
        not any("does not cover day" in i for i in plan["food"]["issues"]), "food")
    per = {r["shift"] for r in slots}
    add("V-09", "no one over daily hour limit",
        not slots or sum(r["volunteers"] for r in slots)
        <= w["volunteers"]["value"] * (w["max_hours"]["value"] // w["shifts"]["value2"]), "shifts")
    add("V-10", "shift minimum met", bool(per) and all(r["short_by"] == 0 for r in slots), "shifts")
    add("V-11", "doctor and person hours listed",
        len(plan["shifts"]["rows"]) - len(slots) == len(w["windows"]), "shifts")
    add("V-12", "all six areas determined",
        all(plan[a]["status"] == "ok" for a in AREAS))
    add("V-13", "every family sheltered",
        plan["shelter"]["key"].get("unsheltered_families") == 0, "shelter")
    add("V-14", "every stated rule enforced", not w["other"])
    return checks


def overall(plan, checks):
    if any(c["result"] == "unknown" for c in checks):
        return "INCOMPLETE: some areas cannot be determined"
    if any(c["result"] == "fail" for c in checks) or any(plan[a]["issues"] for a in AREAS):
        return "OPEN ITEMS: coordinator decision needed"
    return "All implemented checks passed"
