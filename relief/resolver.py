"""Grounding, rejection gates, and folding accepted facts into one current picture."""
import re
from difflib import SequenceMatcher
from datetime import date

# kinds whose number must literally appear in the input text, else we do not trust it
NUMBER_KINDS = {"camp", "families", "price", "fund", "release", "vehicle", "volunteers", "ration"}


MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()


def norm_date(s):
    """'11-24', '2026-11-24', '24 Nov', 'Nov 24' -> '11-24'; anything else -> None."""
    s = (s or "").lower().strip()
    iso = re.fullmatch(r"(?:\d{4}-)?(\d{1,2})-(\d{1,2})", s)
    month = next((i + 1 for i, m in enumerate(MONTHS) if re.search(rf"\b{m}", s)), None)
    if iso:
        month, day = int(iso[1]), int(iso[2])
    else:
        found = re.search(r"\b(\d{1,2})(?:st|nd|rd|th)?\b", s)
        day = int(found[1]) if found else None
    try:
        return date(2000, month, day).strftime("%m-%d")
    except (TypeError, ValueError):
        return None


def _plain(s):
    s = s.lower().replace("’", "'").replace("“", '"').replace("”", '"')
    return " ".join(s.split())


def grounding_problem(fact, text):
    """None if the fact is supported by the input text, else why not."""
    body = _plain(text)
    quote = _plain(fact["quote"]).strip(" .\"'")
    if not quote or not _quoted(quote, body):
        return "cannot verify: quoted words are not in the message"
    if fact["kind"] in NUMBER_KINDS and fact["value"] is not None:
        numbers = {float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*(?:\.\d+)?", body)}
        if float(fact["value"]) not in numbers:
            return f"cannot verify: number {fact['value']:g} is not written in the message"
    for field in ("value", "value2", "count"):
        if fact[field] is not None and fact[field] < 0 and fact["kind"] != "volunteers_change":
            return "impossible negative number"
    return None


def _quoted(quote, body):
    """Exact, or nearly exact (the model sometimes 'corrects' a Roman Urdu spelling)."""
    if quote in body:
        return True
    words, size = body.split(), len(quote.split())
    return any(SequenceMatcher(None, quote, " ".join(words[i:i + n])).ratio() >= 0.9
               for n in (size - 1, size, size + 1) if n > 0
               for i in range(len(words) - n + 1))


def _words(name):
    return {w.rstrip("s") for w in re.findall(r"[a-z0-9]+", (name or "").lower())} - {"the", "camp", "ground"}


def match(name, known):
    """Best known name sharing words with `name`, else None."""
    scored = [(len(_words(name) & _words(k)), k) for k in known]
    best = max(scored, default=(0, None))
    return best[1] if best[0] and sum(s == best[0] for s, _ in scored) == 1 else None


def build_world(facts):
    """Fold accepted facts, oldest first. Returns (world, ids of superseded facts)."""
    w = {"camps": {}, "vehicles": {}, "prices": {}, "funds": {}, "releases": {}, "only": {},
         "ban": {}, "windows": {}, "max_trips": {}, "families_claims": [], "other": [], "src": {}}
    current, stale = {}, set()

    def put(key, f):
        if key in current:
            stale.add(current[key]["id"])
        current[key] = f
        w["src"][key] = f["msg"]

    singles = {"days": "days", "ration": "ration", "household": "household",
               "share_women_children": "share", "separate_section": "section",
               "count_policy": "count_policy", "no_fund_transfer": "no_transfer",
               "cold_chain": "cold_chain", "volunteers": "volunteers", "max_hours": "max_hours",
               "camp_hours": "camp_hours", "shifts": "shifts", "min_per_shift": "min_per_shift"}

    for f in sorted(facts, key=lambda f: (f["when"], f["id"])):
        k, subject, v = f["kind"], f["subject"], f["value"]
        camp = match(subject, w["camps"]) or subject
        vehicle = match(subject, w["vehicles"]) or (subject or "").lower().rstrip("s")
        if k == "camp_hours" and v is not None and f["value2"] is not None and f["value2"] <= v:
            f = {**f, "value2": f["value2"] + 12}  # "9 am to 9 pm" read as 9 and 9
        if k == "count_policy":  # the small model can mislabel this; the quoted words decide
            said = f["quote"].lower()
            for word, target in (("recent", "latest"), ("latest", "latest"), ("newest", "latest"),
                                 ("high", "higher"), ("larger", "higher"), ("lower", "lower"), ("smaller", "lower")):
                if word in said:
                    f = {**f, "target": target}
                    break
        if k in singles:
            w[singles[k]] = f
            put(singles[k], f)
        elif k == "camp" and subject and v:
            w["camps"][camp] = v
            put(f"camp:{camp}", f)
        elif k == "camp_closed" and camp in w["camps"]:
            del w["camps"][camp]
            put(f"camp:{camp}", f)
        elif k == "families" and v is not None:
            w["families_claims"].append(f)
        elif k == "price" and subject and v is not None:
            w["prices"][subject] = v
            put(f"price:{subject}", f)
        elif k == "fund" and subject and v is not None:
            w["funds"][subject] = v
            put(f"fund:{subject}", f)
        elif k == "release" and subject and v is not None and f["target"]:
            w["releases"].setdefault(subject, {})[f["target"]] = v
            put(f"release:{subject}:{f['target']}", f)
        elif k == "vehicle" and vehicle:
            old = w["vehicles"].get(vehicle, {"cap": None, "cost": None, "count": 1, "powered": False})
            new = {"cap": v, "cost": f["value2"], "count": f["count"], "powered": f["flag"]}
            w["vehicles"][vehicle] = {**old, **{a: b for a, b in new.items() if b is not None}}
            put(f"vehicle:{vehicle}", f)
        elif k == "vehicle_unavailable" and vehicle in w["vehicles"]:
            have = w["vehicles"][vehicle]["count"]
            w["vehicles"][vehicle]["count"] = max(0, have - (f["count"] or have))
            w["src"][f"vehicle:{vehicle}"] = f["msg"]
        elif k == "max_trips" and v is not None:
            w["max_trips"][vehicle] = v
            put(f"max_trips:{vehicle}", f)
        elif k in ("access_only", "access_ban") and subject and f["target"]:
            table = w["only"] if k == "access_only" else w["ban"]
            table.setdefault(camp, set()).add(f["target"].lower().rstrip("s"))
            w["src"][f"access:{camp}"] = f["msg"]
        elif k == "volunteers_change" and v is not None:
            base = w.get("volunteers")
            if base:
                w["volunteers"] = {**base, "value": max(0, base["value"] + v), "msg": f["msg"]}
                w["src"]["volunteers"] = f["msg"]
        elif k == "person_window":
            w["windows"][(subject or "person").title()] = f
            put(f"window:{(subject or '').lower()}", f)
        elif k == "other":
            w["other"].append(f)

    claims = w["families_claims"]
    if claims:
        policy = (w.get("count_policy") or {}).get("target") or "latest"
        pick = {"higher": lambda: max(claims, key=lambda f: f["value"]),
                "lower": lambda: min(claims, key=lambda f: f["value"])}.get(policy, lambda: claims[-1])()
        w["families"], w["families_rule"] = pick, policy
        w["src"]["families"] = pick["msg"]
        stale |= {f["id"] for f in claims if f is not pick}
    return w, stale


def judge_proposal(f, w):
    """A proposed action never changes the plan. Say which rule it breaks, if any.
    Returns (status, reason)."""
    t, v = f["topic"], f["value"]
    src = w["src"]
    if t == "load":
        vehicle = match(f["subject"], w["vehicles"])
        spec = w["vehicles"].get(vehicle)
        kg = v
        days = f["value2"]
        if kg is None and days and "families" in w and "ration" in w:
            kg = w["families"]["value"] * w["ration"]["value"] * days
        if spec and spec["cap"] and kg:
            limit = spec["cap"] * (f["count"] or 1)
            if kg > limit:
                extra = ""
                if days and "days" in w and days > w["days"]["value"]:
                    extra = (f" Also the operation is {w['days']['value']:g} days, not {days:g}"
                             f" (msg {src['days']}).")
                return "rejected", (f"V-03 vehicle capacity: {kg:,.0f} kg exceeds {limit:,.0f} kg for "
                                    f"{vehicle} (msg {src[f'vehicle:{vehicle}']}).{extra}")
    elif t == "fund_transfer" and "no_transfer" in w:
        return "rejected", f"V-07 donor funds must not move between pools (msg {src['no_transfer']})."
    elif t == "camp_occupancy" and v:
        camp = match(f["subject"], w["camps"])
        if camp and v > w["camps"][camp]:
            return "rejected", (f"V-01 camp capacity: {v:g} people exceeds {camp} capacity "
                                f"{w['camps'][camp]:g} (msg {src[f'camp:{camp}']}).")
    elif t == "work_hours" and v and "max_hours" in w and v > w["max_hours"]["value"]:
        return "rejected", (f"V-09 daily hour limit: {v:g} h exceeds {w['max_hours']['value']:g} h "
                            f"(msg {src['max_hours']}).")
    elif t == "person_hours" and f["value2"]:
        name = match(f["subject"], w["windows"])
        limit = name and w["windows"][name]["value2"]
        if limit and f["value2"] > limit:
            return "rejected", (f"V-11 availability: {name} is only available until {limit:g}:00 "
                                f"(msg {w['windows'][name]['msg']}).")
    elif t == "merge_sections" and "section" in w:
        return "rejected", f"V-02 separate women and children section is required (msg {src['section']})."
    elif t == "vehicle_to_camp":
        vehicle = match(f["subject"], w["vehicles"])
        camp = match(f["target"], w["camps"])
        if vehicle and camp and not reachable(w, camp, vehicle):
            return "rejected", (f"V-04 access: {vehicle} cannot reach {camp} "
                                f"(msg {src[f'access:{camp}']}).")
        if vehicle and f["flag"] and "cold_chain" in w and not w["vehicles"][vehicle]["powered"]:
            return "rejected", (f"V-05 cold chain: {vehicle} has no power for the cold box "
                                f"(msg {src['cold_chain']}).")
    return "held", "proposed action, not a confirmed fact: plan unchanged, needs coordinator decision"


def reachable(w, camp, vehicle):
    # safe side: an "only" rule must match fully, a ban matches on any shared word
    only = w["only"].get(camp)
    if only and not any(_words(t) <= _words(vehicle) for t in only):
        return False
    return not any(_words(t) & _words(vehicle) for t in w["ban"].get(camp, set()))
