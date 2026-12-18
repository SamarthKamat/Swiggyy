// Port of work/model/build_model.py scenario() so the Ops calculator recomputes with identical formulas.
import MODEL from '../../../model/model.json';
import SURVEY from '../../../model/survey.json';
export { MODEL, SURVEY };
export const H = SURVEY.headline;
export const A = MODEL.assumptions;
export const DEFAULTS = {
  residents: A.residents, reach: A.reach_base, podShare: A.pod_share_of_meals, podSize: A.avg_pod_size,
  runsPerDay: A.runs_per_day, daysPerWeek: A.days_per_week, academicWeeks: A.academic_weeks,
  runFee: A.run_fee_per_meal, takeRate: A.take_rate, ads: A.ads_per_cart,
  imAttach: A.im_attach, imBasket: A.im_basket, imMargin: A.im_margin,
  firstMile: A.first_mile_per_cart, paymentPct: A.payment_cost_pct, support: A.support_promos_per_cart,
  runCost: MODEL.run_cost, lastYardMonthly: Object.values(A.last_yard_monthly).reduce((a, b) => a + b, 0),
  calibrated: H.calibrated_orders_per_week, aov: H.avg_spend_inr,
};
export function scenario(p = {}) {
  const q = { ...DEFAULTS, ...p };
  const mealsPerCart = 1 / ((1 - q.podShare) + q.podShare / q.podSize);
  const runsWeek = q.runsPerDay * q.daysPerWeek;
  const mealsWeek = q.residents * q.calibrated * q.reach;
  const cartsWeek = mealsWeek / mealsPerCart;
  const cartsRun = cartsWeek / runsWeek;
  const cartValue = q.aov * mealsPerCart;
  const revenue = {
    commission: q.takeRate * cartValue,
    runFee: q.runFee * mealsPerCart,
    ads: q.ads,
    instamart: q.imAttach * q.imBasket * q.imMargin,
  };
  const lastYard = q.lastYardMonthly / (cartsWeek * 52 / 12);
  const cost = {
    firstMile: q.firstMile,
    lineHaul: q.runCost / cartsRun,
    lastYard,
    payments: q.paymentPct * (cartValue + q.runFee * mealsPerCart),
    support: q.support,
  };
  const R = Object.values(revenue).reduce((a, b) => a + b, 0);
  const C = Object.values(cost).reduce((a, b) => a + b, 0);
  const contribution = R - C;
  const preLineHaul = R - (C - cost.lineHaul);
  return {
    q, mealsPerCart, runsWeek, mealsWeek, cartsWeek, cartsRun, cartValue, revenue, cost, R, C, contribution,
    marginPct: (contribution / cartValue) * 100,
    breakeven: q.runCost / preLineHaul,
    foodGmvYear: mealsWeek * q.aov * q.academicWeeks,
    imGmvYear: cartsWeek * q.imAttach * q.imBasket * q.academicWeeks,
    contributionYear: contribution * cartsWeek * q.academicWeeks,
  };
}
/** contribution per cart as a function of carts per run, other inputs fixed (for the sensitivity line) */
export function contributionAtFill(cartsRun, p = {}) {
  const base = scenario(p);
  const lineHaul = base.q.runCost / cartsRun;
  const cartsWeek = cartsRun * base.runsWeek;
  const lastYard = base.q.lastYardMonthly / (cartsWeek * 52 / 12);
  return base.R - (base.C - base.cost.lineHaul - base.cost.lastYard) - lineHaul - lastYard;
}
export const REV_LABELS = { commission: 'Restaurant commission', runFee: 'Run fee', ads: 'Run Menu listings', instamart: 'Instamart attach margin' };
export const COST_LABELS = { firstMile: 'First-mile hub consolidation', lineHaul: 'Line-haul EV run', lastYard: 'Last-yard (shelf + Shelf Captains)', payments: 'Payments', support: 'Support, refunds, promos' };
