/**
 * Pure client-side What-If Simulator derived strictly from the live verified plan.
 * Contains zero hardcoded pack facts; when no plan is loaded, returns null.
 */

export function baseParamsFromPlan(plan) {
  if (!plan) return null;
  const shKey = plan.shelter?.key || {};
  const fdKey = plan.food?.key || {};
  const trRows = plan.transport?.rows || [];
  const mdKey = plan.medical?.key || {};
  const bdRows = plan.budget?.rows || [];
  const sfKey = plan.shifts?.key || {};

  const families = Number(shKey.families) || 0;
  const people = Number(shKey.people) || 0;
  const householdSize = families > 0 && people > 0 ? Math.max(1, Math.round((people / families) * 10) / 10) : 1;

  const firstWcRow = (plan.shelter?.rows || []).find(
    (r) => typeof r.women_children_section === "number" && r.people > 0
  );
  const wcShare = firstWcRow ? Math.round((firstWcRow.women_children_section / firstWcRow.people) * 100) : 0;

  const days = Number(fdKey.days) || 1;
  const rationPerFamily =
    families > 0 && typeof fdKey.kg_per_day === "number"
      ? Math.round((fdKey.kg_per_day / families) * 100) / 100
      : 0;
  const rationPrice =
    typeof fdKey.cost_rs === "number" && typeof fdKey.kg_total === "number" && fdKey.kg_total > 0
      ? Math.round(fdKey.cost_rs / fdKey.kg_total)
      : 0;

  const medPrice =
    typeof mdKey.cost_rs === "number" && people > 0 ? Math.round(mdKey.cost_rs / people) : 0;

  const poolMap = Object.fromEntries(bdRows.map((r) => [r.pool, r]));
  const foodPool = typeof poolMap.food?.available_rs === "number" ? poolMap.food.available_rs : 0;
  const medPool = typeof poolMap.medical?.available_rs === "number" ? poolMap.medical.available_rs : 0;
  const stPool =
    typeof poolMap.shelter_transport?.available_rs === "number"
      ? poolMap.shelter_transport.available_rs
      : 0;

  const stItems = String(poolMap.shelter_transport?.items || "");
  const beddingMatch = stItems.match(/bedding kits:\s*([\d,]+)/i);
  const beddingSpend = beddingMatch ? Number(beddingMatch[1].replaceAll(",", "")) : 0;
  const beddingPrice = families > 0 && beddingSpend > 0 ? Math.round(beddingSpend / families) : 0;

  const rationTrips = trRows.filter((r) => r.cargo === "ration");
  const primaryRationRow = rationTrips[0];
  const primaryCap = Number(primaryRationRow?.capacity_kg) || 0;
  const primaryCost =
    typeof primaryRationRow?.cost_rs === "number" && primaryRationRow.trips > 0
      ? Math.round(primaryRationRow.cost_rs / primaryRationRow.trips)
      : 0;
  const extraTransportCost = trRows
    .filter((r) => r !== primaryRationRow && typeof r.cost_rs === "number")
    .reduce((acc, r) => acc + r.cost_rs, 0);

  const shiftRows = (plan.shifts?.rows || []).filter((r) => r.volunteers !== "availability");
  const volunteers = Number(sfKey.volunteers) || 0;
  const minPerShift = Number(shiftRows[0]?.minimum) || 0;
  const shiftSlots = shiftRows.length;

  return {
    families,
    householdSize,
    wcShare,
    capacityTotal: Number(shKey.capacity) || 0,
    rationPerFamily,
    days,
    rationPrice,
    foodPool,
    primaryCap,
    primaryCost,
    extraTransportCost,
    medPrice,
    medPool,
    stPool,
    beddingPrice,
    volunteers,
    minPerShift,
    shiftSlots,
    shiftMultiplier: 1,
  };
}

export function runSimulation(plan, params) {
  if (!plan || !params) return null;
  const people = Math.ceil(params.families * params.householdSize);
  const campRows = plan.shelter?.rows || [];
  let remainingFamilies = params.families;
  const simCamps = campRows.map((r) => {
    const maxFam = params.householdSize > 0 ? Math.floor(r.capacity / params.householdSize) : 0;
    const f = Math.min(remainingFamilies, maxFam);
    remainingFamilies -= f;
    const p = Math.ceil(f * params.householdSize);
    const wc = params.wcShare > 0 ? Math.ceil((p * params.wcShare) / 100) : null;
    return {
      camp: r.camp,
      capacity: r.capacity,
      families: f,
      people: p,
      women_children: wc,
      other: wc !== null ? p - wc : null,
    };
  });

  const kgPerDay = Math.round(params.families * params.rationPerFamily * 100) / 100;
  const kgTotal = Math.round(kgPerDay * params.days * 100) / 100;
  const foodCost = Math.round(kgTotal * params.rationPrice);
  const foodRemaining = params.foodPool - foodCost;

  const primaryTrips = params.primaryCap > 0 ? Math.ceil(kgTotal / params.primaryCap) : 0;
  const primaryTotalCost = primaryTrips * params.primaryCost;
  const transportCost = primaryTotalCost + params.extraTransportCost;

  const medCost = Math.round(people * params.medPrice);
  const medRemaining = params.medPool - medCost;

  const beddingDesired = Math.round(params.families * params.beddingPrice);
  const stAfterTransport = params.stPool - transportCost;
  const kitsFunded =
    params.beddingPrice > 0 && stAfterTransport >= 0
      ? Math.min(params.families, Math.floor(stAfterTransport / params.beddingPrice))
      : 0;
  const beddingPlanned = kitsFunded * params.beddingPrice;
  const stRemaining = Math.max(0, params.stPool - transportCost - beddingPlanned);

  const assignmentsNeeded = params.shiftSlots * params.minPerShift;
  const assignmentsAvail = params.volunteers * params.shiftMultiplier;
  const shiftAssigned = Math.min(assignmentsNeeded, assignmentsAvail);
  const shiftShort = Math.max(0, assignmentsNeeded - shiftAssigned);

  return {
    shelter: {
      families: params.families,
      people,
      capacity: params.capacityTotal,
      unsheltered_families: remainingFamilies,
      camps: simCamps,
    },
    food: {
      kg_per_day: kgPerDay,
      kg_total: kgTotal,
      days: params.days,
      cost_rs: foodCost,
      remaining_rs: foodRemaining,
    },
    transport: {
      primary_trips: primaryTrips,
      cost_rs: transportCost,
    },
    medical: {
      people,
      cost_rs: medCost,
      remaining_rs: medRemaining,
    },
    budget: {
      food_remaining_rs: foodRemaining,
      medical_remaining_rs: medRemaining,
      shelter_transport_remaining_rs: stRemaining,
      kits_funded: kitsFunded,
      bedding_desired: beddingDesired,
      st_overshoot: stAfterTransport < 0 ? -stAfterTransport : 0,
    },
    shifts: {
      volunteers: params.volunteers,
      assignments_needed: assignmentsNeeded,
      assigned: shiftAssigned,
      short_by: shiftShort,
      spare: Math.max(0, assignmentsAvail - assignmentsNeeded),
    },
  };
}
