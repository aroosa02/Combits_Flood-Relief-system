"""Core logic and safety paths. The model here is a STAND-IN returning hand-written JSON:
these tests prove the plain code, not that a real model reads text correctly.
All names and numbers are invented."""
import json
import os
import tempfile
import unittest

from fastapi.testclient import TestClient

from relief import llm, pipeline
from relief.api import app
from relief.resolver import build_world, norm_date

FIELDS = ("subject", "target", "value", "value2", "count", "flag", "topic")


def fact(kind, quote, m=1, **kw):
    return {"m": m, "kind": kind, "quote": quote, **{f: kw.get(f) for f in FIELDS}}


def stand_in(facts, cls="info"):
    body = {"messages": [{"id": 1, "sender": "Tester", "date": None, "cls": cls}], "facts": facts}
    return lambda messages, schema, timeout: (json.dumps(body), {"in": 10, "out": 5, "total": 15},
                                              "stand-in", "stop")


PACK = """North Hall takes 90. Hill Field takes 60. 30 families, 4 people each. Share 50.
Separate section. 7 kg per family daily for 3 days from 02-01. Price 100. Bedding 10. Medicine 5.
Food fund 90000, medical 5000, shelter 9000. Money stays put. truck 300 kg cost 700, 2 of them.
jeep 200 kg cost 300. coldvan 100 kg cost 400 powered. Hill Field only by jeep. Keep medicine cold.
12 helpers, 8 hours, 2 shifts of 6, minimum 3, open 8 to 20. Medic till 17. No work on Fridays."""


def pack_facts():
    return [
        fact("camp", "North Hall takes 90", subject="North Hall", value=90),
        fact("camp", "Hill Field takes 60", subject="Hill Field", value=60),
        fact("families", "30 families", value=30),
        fact("household", "4 people each", value=4),
        fact("share_women_children", "Share 50", value=50),
        fact("separate_section", "Separate section", flag=True),
        fact("ration", "7 kg per family daily", value=7),
        fact("days", "3 days from 02-01", value=3, target="02-01"),
        fact("price", "Price 100", subject="ration", value=100),
        fact("price", "Bedding 10", subject="bedding", value=10),
        fact("price", "Medicine 5", subject="medicine", value=5),
        fact("fund", "Food fund 90000", subject="food", value=90000),
        fact("fund", "medical 5000", subject="medical", value=5000),
        fact("fund", "shelter 9000", subject="shelter_transport", value=9000),
        fact("no_fund_transfer", "Money stays put"),
        fact("vehicle", "truck 300 kg cost 700", subject="truck", value=300, value2=700, count=2),
        fact("vehicle", "jeep 200 kg cost 300", subject="jeep", value=200, value2=300, count=1),
        fact("vehicle", "coldvan 100 kg cost 400 powered", subject="coldvan", value=100, value2=400,
             count=1, flag=True),
        fact("access_only", "Hill Field only by jeep", subject="Hill Field", target="jeep"),
        fact("cold_chain", "Keep medicine cold"),
        fact("volunteers", "12 helpers", value=12),
        fact("max_hours", "8 hours", value=8),
        fact("shifts", "2 shifts of 6", value=2, value2=6),
        fact("min_per_shift", "minimum 3", value=3),
        fact("camp_hours", "open 8 to 20", value=8, value2=20),
        fact("person_window", "Medic till 17", subject="medic", value2=17),
        fact("other", "No work on Fridays", target="shifts"),
    ]


class Core(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        os.environ["RELIEF_STATE"] = tmp.name
        os.environ["RELIEF_OUT"] = tmp.name

    def full(self):
        return pipeline.ingest(PACK, stand_in(pack_facts()))[0]

    def check(self, state, cid):
        return next(c["result"] for c in state["checks"] if c["id"] == cid)

    def test_figures_funds_access_and_cold_chain(self):
        plan = self.full()["plan"]
        self.assertEqual(plan["food"]["key"]["kg_total"], 30 * 7 * 3)
        self.assertEqual(plan["food"]["key"]["cost_rs"], 63000)
        for row in plan["shelter"]["rows"]:
            self.assertLessEqual(row["people"], row["capacity"])
        for row in plan["transport"]["rows"]:
            if "Hill Field" in row["camps"]:
                self.assertEqual(row["vehicle"], "jeep")
            if "medicine" in row["cargo"]:
                self.assertEqual(row["vehicle"], "coldvan")
        self.assertTrue(any("Hill Field" in i for i in plan["medical"]["issues"]))
        self.assertEqual({r["pool"] for r in plan["budget"]["rows"]},
                         {"food", "medical", "shelter_transport"})

    def test_unknown_rule_is_flagged_not_ignored(self):
        state = self.full()
        self.assertEqual(self.check(state, "V-14"), "fail")
        self.assertTrue(any("NOT ENFORCED" in i for i in state["plan"]["shifts"]["issues"]))

    def test_missing_fact_is_not_invented(self):
        state, _ = pipeline.ingest("20 families", stand_in([fact("families", "20 families", value=20)]))
        self.assertEqual(state["plan"]["food"]["status"], "cannot determine")
        self.assertTrue(state["status"].startswith("INCOMPLETE"))

    def test_invented_number_or_quote_is_held(self):
        for bad in (fact("families", "55 families", value=55), fact("families", "families", value=99)):
            pipeline.reset()
            state, _ = pipeline.ingest("many families came", stand_in([bad]))
            self.assertEqual(state["messages"][0]["status"], "held")
            self.assertEqual(state["facts"], [])

    def test_wrong_action_rejected_with_rule_and_plan_unchanged(self):
        before = self.full()["plan"]
        proposal = fact("proposal", "I will send a month", subject="truck", value2=30, count=1,
                        topic="load")
        state, run = pipeline.ingest("Send a month in one truck", stand_in([proposal], "proposal"))
        self.assertEqual(state["plan"], before)
        self.assertEqual(state["messages"][-1]["status"], "held")  # quote differs: not grounded
        state, run = pipeline.ingest("I will send a month in one truck", stand_in([proposal], "proposal"))
        self.assertEqual(state["messages"][-1]["status"], "rejected")
        self.assertIn("V-03", state["messages"][-1]["reasons"][-1])
        self.assertEqual(state["plan"], before)

    def test_real_change_updates_only_affected_areas(self):
        self.full()
        state, run = pipeline.ingest("price now 120", stand_in(
            [fact("price", "price now 120", subject="ration", value=120)]))
        self.assertEqual(state["changed"], ["food", "budget"])
        self.assertEqual(run["calls"], 1)

    def test_route_reopening_waits_for_a_person(self):
        self.full()
        state, _ = pipeline.ingest("Hill Field road open", stand_in(
            [fact("access_open", "road open", subject="Hill Field")]))
        self.assertEqual(state["messages"][-1]["status"], "held")
        self.assertEqual(state["changed"], [])

    def test_volunteer_shortage_is_declared(self):
        self.full()
        state, _ = pipeline.ingest("5 helpers sick", stand_in(
            [fact("volunteers_change", "helpers sick", value=-5)]))
        self.assertEqual(self.check(state, "V-10"), "fail")
        self.assertTrue(any("P-05" in i for i in state["plan"]["shifts"]["issues"]))

    def test_model_failure_keeps_plan_and_logs_attempts(self):
        before = self.full()["plan"]

        def broken(messages, schema, timeout):
            raise TimeoutError("no answer")

        state, run = pipeline.ingest("anything new", broken)
        self.assertEqual(state["plan"], before)
        self.assertEqual((run["calls"], run["tokens"], run["unreported"]), (2, 0, 2))
        garbage = lambda *a: ("not json", None, "stand-in", "stop")
        state, run = pipeline.ingest("something else", garbage)
        self.assertEqual(state["plan"], before)
        self.assertIsNotNone(run["error"])

    def test_empty_huge_and_duplicate_input(self):
        for bad in ("   ", "x" * (pipeline.MAX_CHARS + 1)):
            with self.assertRaises(pipeline.InputError):
                pipeline.ingest(bad, stand_in([]))
        self.full()
        _, run = pipeline.ingest(PACK, stand_in(pack_facts()))
        self.assertEqual(run["calls"], 0)

    def test_call_cap(self):
        calls = [{}] * llm.MAX_CALLS
        with self.assertRaises(llm.ModelError):
            llm.call([], {}, str, "reading", calls, 1e12, stand_in([]))
        self.assertEqual(len(calls), llm.MAX_CALLS)

    def test_ban_applies_to_longer_vehicle_name(self):
        facts = pack_facts()
        facts[15] = fact("vehicle", "truck 300 kg cost 700", subject="big lorry", value=300, value2=700, count=2)
        facts[18] = fact("access_ban", "Hill Field only by jeep", subject="North Hall", target="lorry")
        plan = pipeline.ingest(PACK, stand_in(facts))[0]["plan"]
        for row in plan["transport"]["rows"]:
            if "North Hall" in row["camps"]:
                self.assertNotEqual(row["vehicle"], "big lorry")

    def test_message_with_no_facts_is_not_silently_dropped(self):
        self.full()
        state, _ = pipeline.ingest("No driving on Sundays", stand_in([]))
        self.assertEqual(state["messages"][-1]["status"], "held")
        self.assertTrue(any("not understood" in i for i in state["plan"]["transport"]["issues"]))

    def test_near_exact_quote_accepted(self):
        state, _ = pipeline.ingest("kam az kam 5 log har shift", stand_in(
            [fact("min_per_shift", "kam azam 5 log har shift", value=5)]))
        self.assertEqual(state["messages"][0]["status"], "applied")

    def test_count_rule_follows_the_quoted_words(self):
        facts = [fact("families", "40 families", value=40), fact("families", "31 families", value=31),
                 fact("count_policy", "use the most recent", target="higher")]
        state, _ = pipeline.ingest("40 families, later 31 families, use the most recent", stand_in(facts))
        self.assertEqual(state["plan"]["shelter"]["status"], "cannot determine")
        self.assertEqual(build_world(state["facts"])[0]["families"]["value"], 31)

    def test_dates(self):
        self.assertEqual([norm_date(s) for s in ("24 Nov", "Nov 24", "2026-11-24", "11-24", "soon", None)],
                         ["11-24"] * 4 + [None, None])

    def test_api_validation(self):
        client = TestClient(app)
        self.assertEqual(client.get("/api/state").status_code, 200)
        self.assertEqual(client.post("/api/messages", json={"text": ""}).status_code, 422)
        self.assertEqual(client.post("/api/messages", json={"text": "   "}).status_code, 422)
        self.assertEqual(client.get("/api/state", headers={"host": "evil.test"}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
