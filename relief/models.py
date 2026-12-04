"""Typed shapes for what the model returns. Everything else is plain dicts built from these."""
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict

KINDS = (
    "days", "ration", "household", "share_women_children", "separate_section",
    "camp", "camp_closed", "families", "count_policy", "price", "fund", "release",
    "no_fund_transfer", "vehicle", "vehicle_unavailable", "max_trips",
    "access_only", "access_ban", "access_open", "cold_chain", "volunteers",
    "volunteers_change", "max_hours", "camp_hours", "shifts", "min_per_shift",
    "person_window", "proposal", "other",
)
TOPICS = ("load", "fund_transfer", "camp_occupancy", "work_hours", "person_hours",
          "vehicle_to_camp", "merge_sections", "other")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Msg(Strict):
    id: int
    sender: str
    date: Optional[str]
    cls: Literal["info", "proposal", "request", "irrelevant"]


class Fact(Strict):
    m: int
    kind: Literal[KINDS]
    subject: Optional[str]
    target: Optional[str]
    value: Optional[float]
    value2: Optional[float]
    count: Optional[float]
    flag: Optional[bool]
    topic: Optional[Literal[TOPICS]]
    quote: str


class Reading(Strict):
    messages: list[Msg]
    facts: list[Fact]
