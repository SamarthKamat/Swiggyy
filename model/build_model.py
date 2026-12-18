"""Single source of truth for every number used in the deck, site and videos.
Run: python3 -I build_model.py  -> writes model.json + survey.json + model.md"""
import json, math, pathlib, pandas as pd

HERE = pathlib.Path(__file__).resolve().parent
CSV = HERE.parent / 'responses.csv'
if not CSV.exists():
    # The raw responses are private primary research and are not shipped. model.json and survey.json are committed.
    raise SystemExit('responses.csv not found: keeping the committed model.json and survey.json')
df = pd.read_csv(CSV, encoding='utf-8-sig')
df.columns = ['ts','program','stay','q3_fail','q4_why','q5_spend','q6_frustration','q7_gatetime',
              'q8_windows','q9_slot','q10_freq','q11_features','q12_healthy']
n = len(df)
pct = lambda s: round(float(s) * 100, 1)

# ---------------- SURVEY ----------------
def vc(col, order, labels=None):
    out = []
    for i, k in enumerate(order):
        c = int((df[col] == k).sum())
        out.append({'label': (labels[i] if labels else k), 'raw': k, 'count': c, 'pct': pct(c / n)})
    return out

def multi(col, pats, labels):
    out = []
    for p, l in zip(pats, labels):
        c = int(df[col].str.contains(p, regex=False).sum())
        out.append({'label': l, 'match': p, 'count': c, 'pct': pct(c / n)})
    return out

survey = {
  'n': n, 'college': 'Goa Institute of Management (GIM), Sanquelim, Goa',
  'window': '26 Nov 2026 20:44 – 27 Nov 2026 16:46 IST', 'team': 'Team Syntara',
  'programs': vc('program', ['PGDM (Core)','PGDM – BDA','PGDM – BIFS','PGDM – HCM']),
  'stay': vc('stay', ['On-campus Hostel','Off-campus (Sanquelim / Poriem / nearby)'], ['On-campus hostel','Off-campus']),
  'q3_failure': vc('q3_fail', [
      'Yes — restaurant showed "unserviceable" / outside delivery radius',
      'Yes — abandoned cart because delivery + platform + small-cart fees were too high',
      'Ordered successfully, but faced long waits or gate pickup hassle',
      'Never tried ordering to campus'],
      ['Restaurant "unserviceable"','Abandoned cart: fees too high','Ordered, but long wait / gate hassle','Never tried']),
  'q4_reasons': multi('q4_why', ['Mess menu','Late-night','Group hangouts','Craving specific'],
      ['Mess menu fatigue','Late-night hunger (after 10 PM)','Group / wing hangouts','Specific cuisine or high-protein']),
  'q5_spend': vc('q5_spend', ['Under ₹150','₹150 – ₹250','₹250 – ₹350','Above ₹350']),
  'q6_frustration': vc('q6_frustration', [
      'Walking to the main gate and waiting for the delivery partner',
      'Extra fees (delivery + small-cart + platform fee) inflating small orders',
      'Coordinating group orders and chasing friends for UPI splits',
      'Food arriving cold or delayed'],
      ['Gate walk + rider wait','Fee stack on small orders','Group order + UPI chasing','Cold or late food']),
  'q7_gate': vc('q7_gatetime', ['Under 10 minutes','10 – 15 minutes','15 – 20 minutes','More than 20 minutes'],
      ['< 10 min','10–15 min','15–20 min','> 20 min']),
  'q8_windows': multi('q8_windows', ['Lunch','Evening Snacks','Dinner','Midnight'],
      ['Lunch 1–2 PM','Evening snacks 5–6:30 PM','Dinner 8–9:30 PM','Midnight 11 PM–12:30 AM']),
  'q9_slot': vc('q9_slot', ['Definitely yes','Probably yes','Maybe, depends on restaurant variety','No, I only want instant on-demand delivery'],
      ['Definitely yes','Probably yes','Maybe (depends on variety)','No, instant only']),
  'q10_freq': vc('q10_freq', ['3+ times a week','1 – 2 times a week','2 – 3 times a month','Rarely / Never'],
      ['3+ / week','1–2 / week','2–3 / month','Rarely / never']),
  'q11_features': multi('q11_features', ['Hostel Wing Pooling','Instamart','OTP-secured','AI order planner','Dineout'],
      ['Wing Pod + auto UPI split','Instamart add-ons in same run','OTP drop shelf (no gate wait)','AI order planner','Weekend Dineout 20% off']),
  'q12_healthy': vc('q12_healthy', ['Yes, regularly','Occasionally','No, I mostly order comfort/fast food'],
      ['Yes, regularly','Occasionally','No, comfort food']),
}
unserv = df.q3_fail.str.contains('unserviceable'); feeab = df.q3_fail.str.contains('abandoned')
gate_hassle = df.q3_fail.str.contains('gate pickup')
slot_yes = df.q9_slot.isin(['Definitely yes','Probably yes'])
weekly = df.q10_freq.isin(['3+ times a week','1 – 2 times a week'])
gate_min = df.q7_gatetime.map({'Under 10 minutes':7.5,'10 – 15 minutes':12.5,'15 – 20 minutes':17.5,'More than 20 minutes':25})
spend = df.q5_spend.map({'Under ₹150':120,'₹150 – ₹250':200,'₹250 – ₹350':300,'Above ₹350':425})
freq = df.q10_freq.map({'3+ times a week':3.5,'1 – 2 times a week':1.5,'2 – 3 times a month':0.6,'Rarely / Never':0.1})
iw = df.q9_slot.map({'Definitely yes':0.7,'Probably yes':0.3,'Maybe, depends on restaurant variety':0.1,'No, I only want instant on-demand delivery':0.0})
w = {k: df.q8_windows.str.contains(p, regex=False) for k, p in {'lunch':'Lunch','snack':'Evening Snacks','dinner':'Dinner','mid':'Midnight'}.items()}
heavy = df.q10_freq == '3+ times a week'
survey['headline'] = {
  'failed_or_abandoned_pct': pct((unserv | feeab).mean()),
  'unserviceable_pct': pct(unserv.mean()), 'fee_abandon_pct': pct(feeab.mean()),
  'any_friction_pct': pct((unserv | feeab | gate_hassle).mean()),
  'slot_yes_pct': pct(slot_yes.mean()), 'slot_definitely_pct': pct((df.q9_slot == 'Definitely yes').mean()),
  'instant_only_pct': pct((df.q9_slot == 'No, I only want instant on-demand delivery').mean()),
  'weekly_intent_pct': pct(weekly.mean()),
  'avg_gate_minutes': round(float(gate_min.mean()), 1), 'gate_15plus_pct': pct((gate_min >= 17.5).mean()),
  'avg_spend_inr': int(round(float(spend.mean()))),
  'stated_orders_per_week': round(float(freq.mean()), 2),
  'calibrated_orders_per_week': round(float((freq * iw).mean()), 2),
  'slot_yes_among_unserviceable_pct': pct(slot_yes[unserv].mean()),
  'slot_yes_among_fee_abandoners_pct': pct(slot_yes[feeab].mean()),
  'dinner_or_midnight_pct': pct((w['dinner'] | w['mid']).mean()),
  'healthy_any_pct': pct(df.q12_healthy.isin(['Yes, regularly','Occasionally']).mean()),
  'healthy_regular_pct': pct((df.q12_healthy == 'Yes, regularly').mean()),
  'avg_features_selected': round(float(df.q11_features.apply(lambda s: sum(p in s for p in ['Hostel Wing Pooling','Instamart','OTP-secured','AI order planner','Dineout'])).mean()), 1),
  'heavy_users_pct': pct(heavy.mean()),
  'heavy_users_share_of_volume_pct': pct((freq * iw)[heavy].sum() / (freq * iw).sum()),
  'hostel_pct': pct((df.stay == 'On-campus Hostel').mean()),
}

# ---------------- MODEL ----------------
A = {  # assumptions (all editable)
  'gim_students': 1300, 'gim_note': '685 joined the 2026–28 batch; two batches ≈ 1,300',
  'residents': 1200, 'reach_base': 0.70, 'reach_cons': 0.50, 'reach_opt': 0.90,
  'pod_share_of_meals': 0.40, 'avg_pod_size': 4,
  'runs_per_day': 3, 'days_per_week': 7, 'academic_weeks': 40,
  'run_fee_per_meal': 15, 'take_rate': 0.18, 'ads_per_cart': 3,
  'im_attach': 0.25, 'im_basket': 120, 'im_margin': 0.15,
  'first_mile_per_cart': 14, 'payment_cost_pct': 0.01, 'support_promos_per_cart': 10,
  # run vehicle: EV cargo 3-wheeler, one 5 PM–1 AM shift serves all three runs
  'run_day_costs': {'EV cargo 3W lease': 400, 'Driver (5 PM–1 AM shift)': 750, 'Charging': 160, 'Insurance, hot-boxes, GPS': 190},
  'contingency': 0.10,
  'last_yard_monthly': {'4 Shelf Captains (₹3,000 student stipend)': 12000, 'OTP shelf amortised (₹60k / 12 mo)': 5000},
  'route_km_one_way': 30, 'ondemand_rider_cost_per_km': 8,
  'fee_stack_today': 60,  # delivery + platform + small-cart on a ~₹235 order to a far campus
  'gate_minutes_after': 3,
}
H = survey['headline']
day_cost = sum(A['run_day_costs'].values()) * (1 + A['contingency'])
run_cost = day_cost / A['runs_per_day']
runs_week = A['runs_per_day'] * A['days_per_week']
meals_per_person_per_cart = 1 / ((1 - A['pod_share_of_meals']) + A['pod_share_of_meals'] / A['avg_pod_size'])

def scenario(reach, residents=A['residents'], run_cost=run_cost):
    m_week = residents * H['calibrated_orders_per_week'] * reach
    carts_week = m_week / meals_per_person_per_cart
    carts_run = carts_week / runs_week
    cart_value = H['avg_spend_inr'] * meals_per_person_per_cart
    rev = {
      'Restaurant commission (18%)': A['take_rate'] * cart_value,
      'Run fee (₹15 × meals in cart)': A['run_fee_per_meal'] * meals_per_person_per_cart,
      'Run Menu featured listings': A['ads_per_cart'],
      'Instamart attach margin': A['im_attach'] * A['im_basket'] * A['im_margin'],
    }
    last_yard = sum(A['last_yard_monthly'].values()) / (carts_week * 52 / 12)
    cost = {
      'First-mile hub consolidation': A['first_mile_per_cart'],
      'Line-haul EV run': run_cost / carts_run,
      'Last-yard (shelf + Shelf Captains)': last_yard,
      'Payments': A['payment_cost_pct'] * (cart_value + A['run_fee_per_meal'] * meals_per_person_per_cart),
      'Support, refunds, promos': A['support_promos_per_cart'],
    }
    R, C = sum(rev.values()), sum(cost.values())
    contrib = R - C
    pre_linehaul = R - (C - cost['Line-haul EV run'])
    return {
      'meals_week': m_week, 'carts_week': carts_week, 'carts_per_run': carts_run, 'meals_per_run': m_week / runs_week,
      'cart_value': cart_value, 'revenue': rev, 'cost': cost, 'rev_total': R, 'cost_total': C,
      'contribution_per_cart': contrib, 'contribution_margin_pct': contrib / cart_value * 100,
      'breakeven_carts_per_run': run_cost / pre_linehaul,
      'food_gmv_week': m_week * H['avg_spend_inr'], 'food_gmv_year': m_week * H['avg_spend_inr'] * A['academic_weeks'],
      'im_gmv_year': carts_week * A['im_attach'] * A['im_basket'] * A['academic_weeks'],
      'contribution_week': contrib * carts_week, 'contribution_year': contrib * carts_week * A['academic_weeks'],
    }

base, cons, opt = scenario(A['reach_base']), scenario(A['reach_cons']), scenario(A['reach_opt'])
# today's on-demand economics for the same order over a 27 km line-haul
ondemand_cost = A['route_km_one_way'] * 2 * A['ondemand_rider_cost_per_km'] + A['first_mile_per_cart']
ondemand_rev = A['take_rate'] * H['avg_spend_inr'] + A['fee_stack_today']
ondemand_contrib = ondemand_rev - ondemand_cost - A['support_promos_per_cart']

# slot split from window preference (dinner, midnight, snack run)
wn = {k: int(v.sum()) for k, v in w.items()}
tot = wn['snack'] + wn['dinner'] + wn['mid']
slot_split = {'snack': wn['snack'] / tot, 'dinner': wn['dinner'] / tot, 'mid': wn['mid'] / tot}

# Scale plan (national)
scale_cfg = [
  {'phase': 'Pilot', 'when': 'Feb–Mar 2027', 'campuses': 1, 'residents': 1200, 'live_weeks': 8},
  {'phase': 'Cluster', 'when': 'Jul–Dec 2027', 'campuses': 25, 'residents': 1500, 'live_weeks': 20},
  {'phase': 'Scale', 'when': '2028', 'campuses': 150, 'residents': 1500, 'live_weeks': 30},
  {'phase': 'National', 'when': '2029', 'campuses': 500, 'residents': 1500, 'live_weeks': 36},
]
scale = []
for s in scale_cfg:
    sc = scenario(A['reach_base'], residents=s['residents'])
    carts = sc['carts_week'] * s['live_weeks'] * s['campuses']
    scale.append({**s,
      'students_reached': s['campuses'] * s['residents'],
      'carts': carts, 'meals': sc['meals_week'] * s['live_weeks'] * s['campuses'],
      'food_gmv': sc['food_gmv_week'] * s['live_weeks'] * s['campuses'],
      'im_gmv': sc['carts_week'] * A['im_attach'] * A['im_basket'] * s['live_weeks'] * s['campuses'],
      'contribution': sc['contribution_per_cart'] * carts,
      'contribution_per_cart': sc['contribution_per_cart'], 'carts_per_run': sc['carts_per_run']})

# Pilot budget (cash, 3-week setup + 8-week pilot)
pilot_days = 56
pilot_budget = {
  'EV run vehicle + driver (56 days)': round(day_cost * pilot_days, -2),
  'OTP drop shelf (48 insulated cubbies + tablet)': 60000,
  'Shelf Captains (4 students × ₹3,000 × 2 months)': 24000,
  'Launch: ₹0 run-fee week + posters + wing contests': 40000,
  'DineCash rewards for Wing Pods & referrals': 30000,
}
pilot_budget['Contingency (10%)'] = round(sum(pilot_budget.values()) * 0.10, -2)
pilot_total = sum(pilot_budget.values())
# ramp: weeks 1-8 reach as a share of steady state; week 1 run fee waived (launch week)
ramp = [0.45, 0.60, 0.75, 0.85, 1.0, 1.0, 1.0, 1.0]
pilot_weeks = []
for i, f in enumerate(ramp):
    sc = scenario(A['reach_base'] * f)
    c = sc['contribution_week']
    if i == 0:
        c -= sc['meals_week'] * A['run_fee_per_meal']
    pilot_weeks.append({'week': i + 1, 'ramp': f, 'carts_per_run': sc['carts_per_run'], 'contribution': c,
                        'contribution_per_cart': c / sc['carts_week']})
pilot_contrib = sum(w_['contribution'] for w_ in pilot_weeks)

model = {
  'assumptions': A, 'run_cost': run_cost, 'day_cost': day_cost, 'runs_week': runs_week,
  'meals_per_cart': meals_per_person_per_cart,
  'scenarios': {'conservative': cons, 'base': base, 'optimistic': opt},
  'ondemand_today': {'cost': ondemand_cost, 'revenue': ondemand_rev, 'contribution': ondemand_contrib},
  'slot_split': slot_split,
  'slots': [
    {'id': 'snack', 'name': 'Snack Run', 'time': '6:00 PM', 'cutoff': '5:15 PM', 'share': slot_split['snack'], 'why': f"Evening snacks {survey['q8_windows'][1]['pct']}% > lunch {survey['q8_windows'][0]['pct']}%"},
    {'id': 'dinner', 'name': 'Dinner Run', 'time': '8:30 PM', 'cutoff': '7:45 PM', 'share': slot_split['dinner'], 'why': f"Dinner {survey['q8_windows'][2]['pct']}%: anchor run"},
    {'id': 'mid', 'name': 'Midnight Run', 'time': '11:45 PM', 'cutoff': '11:00 PM', 'share': slot_split['mid'], 'why': f"Midnight {survey['q8_windows'][3]['pct']}%: exam/club nights"},
  ],
  'student_value': {
    'fee_today': A['fee_stack_today'], 'fee_campusrun': A['run_fee_per_meal'], 'saving_per_meal': A['fee_stack_today'] - A['run_fee_per_meal'],
    'gate_minutes_today': H['avg_gate_minutes'], 'gate_minutes_after': A['gate_minutes_after'],
    'minutes_saved_per_order': round(H['avg_gate_minutes'] - A['gate_minutes_after'], 1),
    'hours_saved_per_week_gim': base['meals_week'] * (H['avg_gate_minutes'] - A['gate_minutes_after']) / 60,
    'savings_per_week_gim': base['meals_week'] * (A['fee_stack_today'] - A['run_fee_per_meal']),
  },
  'restaurant_value': {'partners': 15, 'orders_per_partner_week': base['carts_week'] / 15, 'revenue_per_partner_week': base['carts_week'] * base['cart_value'] / 15},
  'pilot_weeks': pilot_weeks,
  'tam': {'higher_ed_students': '4.33 Cr (AISHE 2021-22)', 'colleges': 45473, 'universities': 1168,
          'target_campuses_2029': 500, 'note': 'Target = residential campuses 10–40 km from the nearest restaurant cluster; list to be validated with Swiggy serviceability data'},
  'scale': scale, 'pilot_budget': pilot_budget, 'pilot_total': pilot_total, 'pilot_contribution_8w': pilot_contrib,
}

def r(x):
    if isinstance(x, float): return round(x, 2)
    if isinstance(x, dict): return {k: r(v) for k, v in x.items()}
    if isinstance(x, list): return [r(v) for v in x]
    return x
(HERE / 'survey.json').write_text(json.dumps(survey, ensure_ascii=False, indent=1))
(HERE / 'model.json').write_text(json.dumps(r(model), ensure_ascii=False, indent=1))

# human readable summary
L = []
p = L.append
p('# CampusRun model summary (auto-generated)\n')
p('## Survey headline'); [p(f'- {k}: {v}') for k, v in H.items()]
p('\n## Run economics')
p(f'- Day cost (EV 3W, incl. 10% contingency): ₹{day_cost:,.0f} → per run ₹{run_cost:,.0f}; runs/week {runs_week}')
p(f'- Meals per cart (pods): {meals_per_person_per_cart:.2f}')
for name, s in [('Conservative', cons), ('Base', base), ('Optimistic', opt)]:
    p(f"\n### {name}: meals/wk {s['meals_week']:.0f}, carts/wk {s['carts_week']:.0f}, carts/run {s['carts_per_run']:.1f}, cart value ₹{s['cart_value']:.0f}")
    p('Revenue/cart: ' + ', '.join(f'{k} ₹{v:.1f}' for k, v in s['revenue'].items()) + f" = ₹{s['rev_total']:.1f}")
    p('Cost/cart: ' + ', '.join(f'{k} ₹{v:.1f}' for k, v in s['cost'].items()) + f" = ₹{s['cost_total']:.1f}")
    p(f"Contribution/cart ₹{s['contribution_per_cart']:.1f} ({s['contribution_margin_pct']:.1f}% of cart) | breakeven carts/run {s['breakeven_carts_per_run']:.1f}")
    p(f"Food GMV/yr ₹{s['food_gmv_year']/1e5:.1f} L | IM GMV/yr ₹{s['im_gmv_year']/1e5:.1f} L | contribution/yr ₹{s['contribution_year']/1e5:.2f} L")
p(f"\nOn-demand today ({A["route_km_one_way"]} km): cost ₹{ondemand_cost:.0f}, revenue ₹{ondemand_rev:.0f}, contribution ₹{ondemand_contrib:.0f}/order")
p(f"Slot split: " + ', '.join(f'{k} {v*100:.0f}%' for k, v in slot_split.items()))
p('\n## Scale')
for s in scale:
    p(f"- {s['phase']} ({s['when']}): {s['campuses']} campuses, {s['students_reached']:,} students, carts {s['carts']/1e5:.2f} L, food GMV ₹{s['food_gmv']/1e7:.2f} Cr, IM GMV ₹{s['im_gmv']/1e7:.2f} Cr, contribution ₹{s['contribution']/1e7:.2f} Cr (₹{s['contribution_per_cart']:.0f}/cart, {s['carts_per_run']:.0f} carts/run)")
p('\n## Pilot budget'); [p(f'- {k}: ₹{v:,.0f}') for k, v in pilot_budget.items()]
p(f'- TOTAL ₹{pilot_total:,.0f}; contribution earned in 8 weeks (with ramp + ₹0-fee launch week) ₹{pilot_contrib:,.0f}; net ₹{pilot_total - pilot_contrib:,.0f}')
[p(f"  - wk{w_['week']}: ramp {w_['ramp']:.2f}, carts/run {w_['carts_per_run']:.1f}, contribution ₹{w_['contribution']:,.0f} (₹{w_['contribution_per_cart']:.1f}/cart)") for w_ in pilot_weeks]
sv = model['student_value']
p(f"\nStudent value: saves ₹{sv['saving_per_meal']}/meal, {sv['minutes_saved_per_order']} min/order; GIM weekly: {sv['hours_saved_per_week_gim']:.0f} hours, ₹{sv['savings_per_week_gim']:,.0f}")
rv = model['restaurant_value']
p(f"Restaurant value: {rv['orders_per_partner_week']:.0f} orders/partner/week, ₹{rv['revenue_per_partner_week']:,.0f}/partner/week")
(HERE / 'model.md').write_text('\n'.join(L))
print('\n'.join(L))
