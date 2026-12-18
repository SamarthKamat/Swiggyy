// PROPOSED CampusRun MCP server (Swiggy-internal extension, not a published Swiggy server).
// Lets any AI assistant order into a scheduled run: slots, Run Menu, Wing Pods, bill split, shelf cubbies, run status.
import { VirtualServer, ToolFail, ok } from './base.js';
import { world, allSlots, RUN_FEE, FEE_STACK_PER_MEAL } from './world.js';
import { RESTAURANTS, POD_MEMBERS, PLACES, runStageAt } from '../../data/goa.js';
const S = 'string', N = 'number', A = 'array';
export const campusrun = new VirtualServer({
  name: 'campusrun', title: 'CampusRun (proposed)', sse: false, structured: true,
  instructions: 'Proposed by Team Syntara: scheduled group runs to campuses outside on-demand radius.',
  tools: [
    { name: 'get_run_slots', params: { campusId: [S, true] }, description: "Tonight's runs: cut-offs, status and fill.",
      run: () => ok({ campus: { id: 'gim', name: PLACES.gim.name, residents: 1200, shelf: 'GIM Gate Shelf' }, runFeePerMeal: RUN_FEE, typicalFeeStackPerMeal: FEE_STACK_PER_MEAL,
        slots: allSlots().map((s) => ({ slotId: s.slotId, name: s.name, arrivesAt: s.arrivesAt, cutoffAt: s.cutoffAt, departsAt: s.departsAt, atGateAt: s.atGateAt, status: s.status, cartsBooked: s.fill, capacity: s.capacity })) }) },
    { name: 'get_run_menu', params: { campusId: [S, true], slotId: [S, true] }, description: 'Run-Ready restaurants for a slot (served via the Run Hub address).',
      run: (a) => ok({ slotId: a.slotId, hubAddressId: 'addr_hub_mapusa', restaurants: RESTAURANTS.map((r) => ({ id: r.id, name: r.name, area: r.area, runReady: r.runReady, prepMins: r.prepMins })) }) },
    { name: 'create_wing_pod', mutating: true, params: { slotId: [S, true], wing: [S, true], captainName: [S, true] }, description: 'Create a hostel-wing group cart.',
      run: (a) => { const podId = `POD-C2-${a.slotId === 'run_mid' ? '2345' : '2030'}`; world.pod = { podId, slotId: a.slotId, wing: a.wing, members: [POD_MEMBERS[0]] };
        return ok({ podId, wing: a.wing, inviteLink: `https://campusrun.example/p/${podId}`, members: world.pod.members, closesAt: 'Run cut-off 7:45 PM' }, 'Pod created. Share the link with your wing.'); } },
    { name: 'join_wing_pod', mutating: true, params: { podId: [S, true], memberName: [S, true] }, description: 'Join a pod.',
      run: (a) => { if (!world.pod || world.pod.podId !== a.podId) throw new ToolFail('Pod not found or closed'); const m = POD_MEMBERS.find((x) => x.name === a.memberName); if (!m) throw new ToolFail('Unknown member'); if (!world.pod.members.find((x) => x.id === m.id)) world.pod.members.push(m); return ok({ podId: a.podId, members: world.pod.members }, `${a.memberName} joined the pod`); } },
    { name: 'split_bill', mutating: true, params: { podId: [S, true], shares: [A, true], sharedAmount: [N], billTotal: [N] }, description: 'Split the pod bill: each member pays their own dishes plus an equal share of shared dishes, taxes and run fees. Sends UPI pay links (never collects a VPA). Rounding remainder goes to the captain so lines add up to billTotal.',
      run: (a) => { if (!world.pod) throw new ToolFail('No pod'); const n = a.shares.length || 1; const sharedEach = (a.sharedAmount || 0) / n;
        const lines = a.shares.map((s) => { const m = world.pod.members.find((x) => x.id === s.memberId) || {}; return { memberId: s.memberId, name: m.name, amount: Math.round(s.amount + sharedEach), upiLink: m.you ? null : `https://campusrun.example/pay/${world.pod.podId}/${s.memberId}`, status: m.you ? 'CAPTAIN_PAYS' : 'LINK_SENT' }; });
        if (a.billTotal) { const diff = Math.round(a.billTotal) - lines.reduce((x, y) => x + y.amount, 0); const cap = lines.find((l) => l.status === 'CAPTAIN_PAYS') || lines[0]; if (cap) cap.amount += diff; }
        return ok({ podId: world.pod.podId, lines, total: lines.reduce((x, y) => x + y.amount, 0) }, 'Pay links sent to pod members'); } },
    { name: 'assign_shelf_cubby', mutating: true, params: { orderId: [S, true], podId: [S] }, description: 'Reserve an insulated cubby and issue a pickup OTP.',
      run: (a) => { const c = { cubby: 'C-14', otp: '4821', shelf: 'GIM Main Gate Shelf', holdMins: 45 }; world.cubbies[a.orderId] = c; return ok({ orderId: a.orderId, ...c }, 'Cubby C-14 reserved'); } },
    { name: 'get_run_status', params: { slotId: [S, true] }, description: 'Live run status.',
      run: () => { const p = world.run.progress; return ok({ slotId: world.run.slotId, progress: p, stage: runStageAt(p), vehicle: 'EV cargo 3W · GA-03-EV-1182', driver: 'Sanjay N.', bags: world.run.bags, hotBoxTempC: world.run.tempC, departsText: '7:52 PM', lineHaulKm: 30, lineHaulMins: 35, gateEtaText: '8:27 PM', etaText: '8:30 PM' }); } },
  ],
});
