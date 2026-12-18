"""PROPOSED CampusRun MCP server (Swiggy-internal extension, not a published Swiggy server). Lets any AI assistant order
into a scheduled run: slots, Run Menu, Wing Pods, bill split, shelf cubbies, run status. Port of frontend/src/mcp/sim/campusrun.js."""
from ..data import PLACES, POD_MEMBERS, RESTAURANTS, run_stage_at
from ..jsutil import get, js_round, js_str, or_, truthy
from ..mcp_base import A, N, S, Tool, ToolFail, VirtualServer, ok, p
from ..world import FEE_STACK_PER_MEAL, RUN_FEE


def get_run_slots(ctx, a):
    return ok({"campus": {"id": "gim", "name": PLACES["gim"]["name"], "residents": 1200, "shelf": "GIM Gate Shelf"}, "runFeePerMeal": RUN_FEE,
               "typicalFeeStackPerMeal": FEE_STACK_PER_MEAL,
               "slots": [{"slotId": s["slotId"], "name": s["name"], "arrivesAt": s["arrivesAt"], "cutoffAt": s["cutoffAt"], "departsAt": s["departsAt"], "atGateAt": s["atGateAt"],
                          "status": s["status"], "cartsBooked": s["fill"], "capacity": s["capacity"]} for s in ctx.world.all_slots(ctx.now)]})


def get_run_menu(ctx, a):
    return ok({"slotId": a["slotId"], "hubAddressId": "addr_hub_mapusa",
               "restaurants": [{"id": r["id"], "name": r["name"], "area": r["area"], "runReady": get(r, "runReady"), "prepMins": get(r, "prepMins")} for r in RESTAURANTS]})


def create_wing_pod(ctx, a):
    w = ctx.world
    pod_id = f"POD-C2-{'2345' if a['slotId'] == 'run_mid' else '2030'}"
    w.pod = {"podId": pod_id, "slotId": a["slotId"], "wing": a["wing"], "members": [POD_MEMBERS[0]]}
    return ok({"podId": pod_id, "wing": a["wing"], "inviteLink": f"https://campusrun.example/p/{pod_id}", "members": w.pod["members"], "closesAt": "Run cut-off 7:45 PM"},
              "Pod created. Share the link with your wing.")


def join_wing_pod(ctx, a):
    w = ctx.world
    if not w.pod or w.pod["podId"] != a["podId"]:
        raise ToolFail("Pod not found or closed")
    m = next((x for x in POD_MEMBERS if x["name"] == a["memberName"]), None)
    if not m:
        raise ToolFail("Unknown member")
    if not any(x["id"] == m["id"] for x in w.pod["members"]):
        w.pod["members"].append(m)
    return ok({"podId": a["podId"], "members": w.pod["members"]}, f"{js_str(a['memberName'])} joined the pod")


def split_bill(ctx, a):
    w = ctx.world
    if not w.pod:
        raise ToolFail("No pod")
    shares = a["shares"]
    if not isinstance(shares, list):
        raise TypeError("shares.map is not a function")
    n = len(shares) or 1
    shared_each = or_(a.get("sharedAmount"), 0) / n
    lines = []
    for s in shares:
        m = next((x for x in w.pod["members"] if x["id"] == get(s, "memberId")), None) or {}
        you = truthy(m.get("you"))
        lines.append({"memberId": get(s, "memberId"), "name": get(m, "name"), "amount": js_round(s["amount"] + shared_each),
                      "upiLink": None if you else f"https://campusrun.example/pay/{w.pod['podId']}/{js_str(get(s, 'memberId'))}",
                      "status": "CAPTAIN_PAYS" if you else "LINK_SENT"})
    if truthy(a.get("billTotal")):
        diff = js_round(a["billTotal"]) - sum(x["amount"] for x in lines)
        cap = next((x for x in lines if x["status"] == "CAPTAIN_PAYS"), None) or (lines[0] if lines else None)
        if cap:
            cap["amount"] += diff
    return ok({"podId": w.pod["podId"], "lines": lines, "total": sum(x["amount"] for x in lines)}, "Pay links sent to pod members")


def assign_shelf_cubby(ctx, a):
    c = {"cubby": "C-14", "otp": "4821", "shelf": "GIM Main Gate Shelf", "holdMins": 45}
    ctx.world.cubbies[a["orderId"] if isinstance(a["orderId"], str) else js_str(a["orderId"])] = c
    return ok({"orderId": a["orderId"], **c}, "Cubby C-14 reserved")


def get_run_status(ctx, a):
    run = ctx.world.run
    prog = run["progress"]
    return ok({"slotId": run["slotId"], "progress": prog, "stage": run_stage_at(prog), "vehicle": "EV cargo 3W · GA-03-EV-1182", "driver": "Sanjay N.", "bags": run["bags"],
               "hotBoxTempC": run["tempC"], "departsText": "7:52 PM", "lineHaulKm": 30, "lineHaulMins": 35, "gateEtaText": "8:27 PM", "etaText": "8:30 PM"})


campusrun = VirtualServer(
    name="campusrun", title="CampusRun (proposed)", sse=False, structured=True,
    instructions="Proposed by Team Syntara: scheduled group runs to campuses outside on-demand radius.",
    tools=[
        Tool("get_run_slots", get_run_slots, {"campusId": p(S, True)}, "Tonight's runs: cut-offs, status and fill."),
        Tool("get_run_menu", get_run_menu, {"campusId": p(S, True), "slotId": p(S, True)}, "Run-Ready restaurants for a slot (served via the Run Hub address)."),
        Tool("create_wing_pod", create_wing_pod, {"slotId": p(S, True), "wing": p(S, True), "captainName": p(S, True)}, "Create a hostel-wing group cart.", mutating=True),
        Tool("join_wing_pod", join_wing_pod, {"podId": p(S, True), "memberName": p(S, True)}, "Join a pod.", mutating=True),
        Tool("split_bill", split_bill, {"podId": p(S, True), "shares": p(A, True), "sharedAmount": p(N), "billTotal": p(N)},
             "Split the pod bill: each member pays their own dishes plus an equal share of shared dishes, taxes and run fees. Sends UPI pay links (never collects a VPA). "
             "Rounding remainder goes to the captain so lines add up to billTotal.", mutating=True),
        Tool("assign_shelf_cubby", assign_shelf_cubby, {"orderId": p(S, True), "podId": p(S)}, "Reserve an insulated cubby and issue a pickup OTP.", mutating=True),
        Tool("get_run_status", get_run_status, {"slotId": p(S, True)}, "Live run status."),
    ],
)
