"""All arithmetic and allocation. A missing fact gives 'cannot determine', never a default."""
import math
from datetime import date, timedelta

from .resolver import reachable

AREAS = ("shelter", "food", "transport", "medical", "budget", "shifts")


def _area():
    return {"status": "ok", "key": {}, "rows": [], "notes": [], "issues": [], "sources": []}


def _missing(area, w, *names):
    gone = [n for n in names if not w.get(n)]
    if gone:
        area["status"] = "cannot determine"
        area["issues"].append("Cannot determine: no verified message gives " + ", ".join(gone))
    return bool(gone)


def _cite(area, w, *keys):
    area["sources"] += [f"{k} = msg {w['src'][k]}" for k in keys if k in w["src"]]


def _day(mmdd, offset=0):
    month, day = map(int, mmdd.split("-"))
    return (date(2000, month, day) + timedelta(days=offset)).strftime("%m-%d")


def shelter(w):
    a = _area()
    if _missing(a, w, "camps", "families", "household"):
        return a, {}
    families, size = int(w["families"]["value"]), w["household"]["value"]
    share = w.get("share", {}).get("value")
    # priority P-01: camps with the fewest access limits fill first; capacity is never exceeded
    order = sorted(w["camps"], key=lambda c: (c in w["only"] or c in w["ban"], -w["camps"][c]))
    left, placed = families, {}
    for camp in order:
        n = min(left, int(w["camps"][camp] // size))
        placed[camp], left = n, left - n
        people = math.ceil(n * size)
        row = {"camp": camp, "capacity": w["camps"][camp], "families": n, "people": people}
        if "section" in w:
            women = math.ceil(people * share / 100) if share is not None else None
            row["women_children_section"] = women if women is not None else "unknown"
            row["other_section"] = people - women if women is not None else "unknown"
        a["rows"].append(row)
        _cite(a, w, f"camp:{camp}")
    a["key"] = {"families": families, "people": math.ceil(families * size),
                "capacity": sum(w["camps"].values()), "unsheltered_families": left}
    claims = sorted({f"{f['value']:g} (msg {f['msg']})" for f in w["families_claims"]})
    a["notes"].append(f"Family count {families} chosen by '{w['families_rule']}' rule from: " + ", ".join(claims))
    if left:
        a["issues"].append(f"P-01: {left} families have no camp space. Coordinator must decide where they go.")
    _cite(a, w, "families", "household", "share", "section", "count_policy")
    return a, placed


def food(w, placed):
    a = _area()
    if _missing(a, w, "families", "ration", "days"):
        return a, None
    families, ration, days = w["families"]["value"], w["ration"]["value"], int(w["days"]["value"])
    daily = families * ration
    for camp, n in placed.items():
        a["rows"].append({"camp": camp, "kg_per_day": n * ration, "kg_total": n * ration * days})
    a["key"] = {"kg_total": daily * days, "kg_per_day": daily, "days": days}
    a["notes"].append(f"{families:g} families x {ration:g} kg x {days} days = {daily * days:,.0f} kg")
    _cite(a, w, "families", "ration", "days")
    price = w["prices"].get("ration")
    if price is None:
        a["status"] = "partial"
        a["issues"].append("Cannot determine food cost: no ration price")
        return a, {"daily": daily, "days": days, "mode": "bulk", "cost": None}
    cost = daily * days * price
    a["key"]["cost_rs"] = cost
    _cite(a, w, "price:ration")

    releases = w["releases"].get("food", {})
    start = w["days"].get("target")
    total = w["funds"].get("food")
    mode = "bulk"
    if releases and start:
        released = lambda day: sum(v for d, v in releases.items() if d <= day)
        if cost > released(_day(start)):
            mode = "daily"
            for i in range(days):
                if daily * price * (i + 1) > released(_day(start, i)):
                    a["issues"].append(f"P-02: released food money does not cover day {i + 1} "
                                       f"({_day(start, i)}) onward. Coordinator must act.")
                    break
    elif total is None:
        a["issues"].append("Cannot determine whether food is funded: no food fund stated")
    if total is not None and cost > total:
        a["issues"].append(f"P-02: food fund short by Rs {cost - total:,.0f}; only "
                           f"{int(total // (daily * price))} of {days} days are funded.")
    a["notes"].append("One bulk delivery before day 1 (assumption: storage limits not stated)" if mode == "bulk"
                      else "Daily deliveries: first money release does not cover a bulk purchase")
    return a, {"daily": daily, "days": days, "mode": mode, "cost": cost}


def transport(w, placed, supply):
    a = _area()
    if _missing(a, w, "vehicles", "camps") or not placed or not supply:
        if a["status"] == "ok":
            a["status"] = "cannot determine"
            a["issues"].append("Cannot determine transport without shelter and food figures")
        return a, None
    fleet = {n: s for n, s in w["vehicles"].items() if s["cap"] and s["count"] > 0}
    runs = 1 if supply["mode"] == "bulk" else supply["days"]
    per_run_days = supply["days"] if supply["mode"] == "bulk" else 1
    kg_per_family = supply["daily"] / w["families"]["value"] * per_run_days

    groups = {}  # camps reachable by the same food vehicles share loads
    for camp, n in placed.items():
        if not n:
            continue
        usable = [v for v in fleet if reachable(w, camp, v)]
        # keep powered vehicles free for medicine when something else can carry food
        usable = [v for v in usable if not fleet[v]["powered"]] or usable
        if not usable:
            a["issues"].append(f"BLOCKER: no vehicle can take food to {camp}")
            continue
        groups.setdefault(tuple(sorted(usable)), []).append((camp, n * kg_per_family))

    for usable, camps in groups.items():
        # fewest trips (largest vehicle), then cheapest
        vehicle = min(usable, key=lambda v: (-fleet[v]["cap"], fleet[v]["cost"] or 0))
        cap, trip = fleet[vehicle]["cap"], {}
        loads = []
        for camp, kg in camps:
            while kg > 1e-9:
                take = min(kg, cap - sum(trip.values()))
                trip[camp] = trip.get(camp, 0) + take
                kg -= take
                if sum(trip.values()) >= cap - 1e-9:
                    loads.append(trip)
                    trip = {}
        if trip:
            loads.append(trip)
        for load in loads:
            a["rows"].append({"vehicle": vehicle, "cargo": "ration", "camps": list(load),
                              "load_kg": round(sum(load.values()), 2), "capacity_kg": cap,
                              "trips": runs, "cost_rs": _cost(fleet[vehicle], runs)})

    med_camps = [c for c, n in placed.items() if n]
    powered = [v for v in fleet if fleet[v]["powered"]]
    served = {}
    for camp in med_camps:
        options = [v for v in powered if reachable(w, camp, v)]
        if options:
            served.setdefault(min(options, key=lambda v: fleet[v]["cost"] or 0), []).append(camp)
        else:
            a["issues"].append(f"BLOCKER: no powered cold-box vehicle can reach {camp}. Medicines are NOT "
                               f"assigned there. Coordinator must decide how patients are served.")
    for vehicle, camps in served.items():
        a["rows"].append({"vehicle": vehicle, "cargo": "medicine (powered)", "camps": camps,
                          "load_kg": "not stated", "capacity_kg": fleet[vehicle]["cap"],
                          "trips": 1, "cost_rs": _cost(fleet[vehicle], 1)})

    used = {}
    for r in a["rows"]:
        used[r["vehicle"]] = used.get(r["vehicle"], 0) + r["trips"]
    for vehicle, trips in used.items():
        limit = w["max_trips"].get(vehicle)
        if limit is not None and trips > limit:
            a["issues"].append(f"BLOCKER: {vehicle} needs {trips} trips but only {limit:g} are allowed")
    costs = [r["cost_rs"] for r in a["rows"]]
    cost = None if None in costs else sum(costs)
    a["key"] = {"truck_trips": sum(n for v, n in used.items() if "truck" in v), "all_trips": sum(used.values()),
                "cost_rs": cost if cost is not None else "cannot determine"}
    for camp in placed:
        if camp in w["only"]:
            a["notes"].append(f"{camp}: reachable only by {', '.join(sorted(w['only'][camp]))}")
        if camp in w["ban"]:
            a["notes"].append(f"{camp}: not reachable by {', '.join(sorted(w['ban'][camp]))}")
    a["notes"].append("Loads count ration weight only; other weights are not stated. One trip may drop at "
                      "several camps (assumption).")
    _cite(a, w, *[f"vehicle:{v}" for v in fleet], *[f"access:{c}" for c in placed], "cold_chain")
    return a, cost


def _cost(spec, trips):
    return None if spec["cost"] is None else spec["cost"] * trips


def medical(w, placed, transport_area):
    a = _area()
    if _missing(a, w, "families", "household"):
        return a, None
    people = math.ceil(w["families"]["value"] * w["household"]["value"])
    price = w["prices"].get("medicine")
    cost = None
    a["key"] = {"people": people}
    if price is None:
        a["status"] = "partial"
        a["issues"].append("Cannot determine medicine cost: no medicine price")
    else:
        cost = people * price
        a["key"]["cost_rs"] = cost
        fund = w["funds"].get("medical")
        if fund is None:
            a["issues"].append("Cannot determine whether medicine is funded: no medical fund stated")
        elif cost > fund:
            a["issues"].append(f"P-04: medical fund short by Rs {cost - fund:,.0f}. Coordinator decides who "
                               f"is served; the system does not rank patients.")
    carried = {c: r["vehicle"] for r in transport_area["rows"] if "medicine" in r["cargo"] for c in r["camps"]}
    for camp, n in placed.items():
        if n:
            a["rows"].append({"camp": camp, "people": math.ceil(n * w["household"]["value"]),
                              "carried_by": carried.get(camp, "NOT DELIVERABLE")})
    a["issues"] += [i for i in transport_area["issues"] if "powered" in i]
    if "cold_chain" in w:
        a["notes"].append("Cold-chain items must stay powered for the whole trip")
    for name, f in w["windows"].items():
        a["notes"].append(f"{name}: available {_hours(w, f)} only; no cover outside these hours")
    _cite(a, w, "price:medicine", "fund:medical", "cold_chain", "families", "household")
    return a, cost


def _hours(w, f):
    opening = f["value"] if f["value"] is not None else (w.get("camp_hours") or {}).get("value")
    start = f"{opening:g}:00" if opening is not None else "(start not stated)"
    end = f"{f['value2']:g}:00" if f["value2"] is not None else "(end not stated)"
    return f"{start} to {end}"


def budget(w, placed, food_cost, transport_cost, medical_cost):
    a = _area()
    if _missing(a, w, "funds"):
        return a
    funds = w["funds"]
    bedding_price = w["prices"].get("bedding")
    families = w.get("families", {}).get("value")
    bedding = bedding_price * families if bedding_price is not None and families is not None else None
    if bedding is not None and transport_cost is not None and "shelter_transport" in funds:
        # priority P-03: trips carrying food and medicine first, then bedding kits
        room = funds["shelter_transport"] - transport_cost
        if bedding > room:
            kits = max(0, int(room // bedding_price))
            a["issues"].append(f"P-03: only {kits} of {families:g} bedding kits are funded after transport.")
            bedding = kits * bedding_price
        if room < 0:
            a["issues"].append(f"BLOCKER: transport alone exceeds the shelter and transport fund by Rs {-room:,.0f}")
    lines = {"food": [("ration", food_cost)], "medical": [("medicine packs", medical_cost)],
             "shelter_transport": [("bedding kits", bedding), ("vehicle trips", transport_cost)]}
    for pool, items in lines.items():
        available = funds.get(pool)
        known = [v for _, v in items if v is not None]
        spend = sum(known)
        if available is not None:
            spend = min(spend, available)  # never plan to spend money a pool does not have
        a["rows"].append({"pool": pool, "available_rs": available if available is not None else "unknown",
                          "planned_rs": spend,
                          "remaining_rs": available - spend if available is not None else "unknown",
                          "needed_rs": sum(known),
                          "items": ", ".join(f"{n}: {'unknown' if v is None else f'{v:,.0f}'}" for n, v in items)})
        if len(known) < len(items):
            a["issues"].append(f"{pool}: some costs cannot be determined, so the total is incomplete")
        if available is not None and sum(known) > available:
            a["issues"].append(f"{pool}: needs Rs {sum(known) - available:,.0f} more than the fund holds")
        _cite(a, w, f"fund:{pool}")
    a["key"] = {r["pool"] + "_remaining_rs": r["remaining_rs"] for r in a["rows"]}
    a["notes"].append("Each pool pays only for its own items; no transfers between pools")
    _cite(a, w, "price:bedding", "no_transfer")
    return a


def shifts(w):
    a = _area()
    if _missing(a, w, "camps", "volunteers", "max_hours", "shifts", "min_per_shift"):
        return a
    people = int(w["volunteers"]["value"])
    count, length = int(w["shifts"]["value"] or 0), w["shifts"]["value2"]
    minimum = int(w["min_per_shift"]["value"])
    if not count or not length:
        a["status"] = "cannot determine"
        a["issues"].append("Cannot determine shifts: number or length of shifts not stated")
        return a
    each = int(w["max_hours"]["value"] // length)
    slots = {(c, s): 0 for s in range(count) for c in w["camps"]}
    free = people if each else 0
    pool = free * each
    # priority P-05: earlier shifts first, spread one person at a time; one person never repeats a shift
    for s in range(count):
        on_shift = free
        for _ in range(minimum):
            for camp in w["camps"]:
                if pool and on_shift:
                    slots[(camp, s)] += 1
                    pool -= 1
                    on_shift -= 1
    opening = (w.get("camp_hours") or {}).get("value")
    for (camp, s), n in slots.items():
        when = f"{opening + s * length:g}:00-{opening + (s + 1) * length:g}:00" if opening is not None else f"shift {s + 1}"
        a["rows"].append({"camp": camp, "shift": when, "volunteers": n, "minimum": minimum, "short_by": minimum - n})
    for name, f in w["windows"].items():
        a["rows"].append({"camp": f"{name} (all camps)", "shift": _hours(w, f), "volunteers": "availability",
                          "minimum": "-", "short_by": "-"})
        _cite(a, w, f"window:{name.lower()}")
    needed, assigned = len(slots) * minimum, sum(slots.values())
    a["key"] = {"volunteers": people, "assignments_needed_per_day": needed, "assigned": assigned,
                "spare_people": max(0, people * each - needed)}
    if not each:
        a["issues"].append("BLOCKER: one shift is longer than the daily hour limit")
    elif assigned < needed:
        a["issues"].append(f"P-05: short {needed - assigned} volunteer shifts per day. Coordinator must find cover.")
    _cite(a, w, "volunteers", "max_hours", "shifts", "min_per_shift", "camp_hours")
    return a


def make_plan(w):
    sh, placed = shelter(w)
    fd, supply = food(w, placed)
    tr, transport_cost = transport(w, placed, supply)
    md, medical_cost = medical(w, placed, tr)
    bd = budget(w, placed, supply and supply["cost"], transport_cost, medical_cost)
    plan = {"shelter": sh, "food": fd, "transport": tr, "medical": md, "budget": bd, "shifts": shifts(w)}
    for camp in {*w["only"], *w["ban"]}:
        targets = w["only"].get(camp, set()) | w["ban"].get(camp, set())
        unknown = [t for t in targets if not any(set(t.split()) & set(v.split()) for v in w["vehicles"])]
        if camp not in w["camps"] or unknown:
            plan["transport"]["issues"].append(
                f"NOT ENFORCED (msg {w['src'][f'access:{camp}']}): access rule for '{camp}' names a camp "
                f"or vehicle not in the plan. Coordinator must check routes by hand.")
    for f in w["other"]:
        note = f"NOT ENFORCED (msg {f['msg']}): \"{f['quote']}\". Coordinator must check this by hand."
        hit = [x for x in AREAS if x in (f["target"] or "").lower()] or list(AREAS)
        for name in hit:
            plan[name]["issues"].append(note)
    return plan
