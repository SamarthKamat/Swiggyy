// The guided demo's script: the same 15 beats as the prototype walkthrough video (video/walkthrough/actions.cjs),
// played live on this page through window.CR. Each beat runs its UI actions while its narration lines play;
// h.at(i, s) waits until s seconds into line i, h.hold(s) waits s seconds (both freeze while paused),
// h.tap(selector) glides the demo cursor to a control and taps it (the CR call then does the work).
const CR = () => window.CR;
const d = () => window.CR.demo;

export const BEATS = {
  b01_site: { title: 'Three runs a day', where: '/', async run(h) {
    await h.hold(1.4);
    await h.act(() => CR().hero(0.46, 3800));
    await h.at(1, -0.6);
    await h.act(() => CR().story(0.0, 1300));
    await h.act(() => CR().story(0.5, 3000));
    await h.hold(0.3);
    await h.act(() => CR().story(0.97, 2300));
    await h.tap('[data-demo="nav-try"]');
  } },
  b02_app: { title: 'Ten screens, end to end', where: '/app', async run(h) {
    await h.act(async () => { await CR().go('/app'); window.scrollTo(0, 0); await CR().reset(); CR().panel('3d'); await CR().ready(); });
    await h.at(0, 4.3);
    await h.act(() => d().onboard());
  } },
  b03_home: { title: "Tonight's runs", where: '/app', async run(h) {
    await h.hold(0.3);
  } },
  b04_captain: { title: 'Run Captain AI', where: '/app', async run(h) {
    await h.tap('[data-demo="home-captain"]');
    await h.act(() => CR().panel('inspector'));
    await h.act(() => d().runCaptain());
  } },
  b05_compare: { title: 'Why this plan', where: '/app', async run(h) {
    await h.at(1, -0.35);
    await h.act(() => CR().panel('why'));
    await h.at(1, 4.2);
    await h.hold(1.0);
    await h.tap('[data-demo="captain-accept"]');
  } },
  b06_pod: { title: 'Wing Pod and UPI split', where: '/app', async run(h) {
    await h.act(() => d().acceptPlan());
    await h.at(0, 2.6);
    await h.act(() => d().podJoinAll());
  } },
  b07_instamart: { title: 'Instamart in the same van', where: '/app', async run(h) {
    await h.tap('[data-demo="pod-instamart"]');
    await h.act(() => d().addInstamart());
    await h.hold(0.6);
  } },
  b08_pay: { title: 'Checkout on the real order flow', where: '/app', async run(h) {
    if (!(await h.tap('[data-demo="im-done"]'))) await h.tap('[data-demo="pod-checkout"]');
    await h.act(() => d().checkout());
    await h.at(1, -0.6);
    await h.act(() => CR().panel('inspector'));
    await h.tap('[data-demo="pay"]');
    await h.act(() => d().openPaySheet());
    await h.hold(0.4);
    await h.tap('[data-demo="pay-gpay"]');
    await h.act(() => d().payWith('gpay://upi/'));
  } },
  b09_inspector: { title: 'Every Swiggy MCP call, logged', where: '/app', async run(h) {
    await h.hold(0.2);
  } },
  b10_track: { title: 'The live run', where: '/app', async run(h) {
    await h.tap('[data-demo="track"]');
    await h.act(async () => { await d().startTracking(); CR().panel('why'); await CR().ready(); });
    await h.at(0, 1.2);
    await h.act(() => d().track('animate'));
  } },
  b11_shelf: { title: 'OTP Drop Shelf', where: '/app', async run(h) {
    await h.tap('[data-demo="go-shelf"]');
    await h.act(async () => { await d().goShelf(); CR().panel('why'); await CR().ready(); });
    await h.at(0, 1.0);
    await h.act(() => d().openShelf());
  } },
  b12_weekend: { title: 'Weekend Out', where: '/app', async run(h) {
    await h.tap('[data-demo="go-weekend"]');
    await h.act(() => CR().panel('inspector'));
    await h.act(() => d().weekend());
  } },
  b13_partner: { title: 'Restaurant partner', where: '/partner', async run(h) {
    await h.tap('[data-demo="nav-partner"]');
    await h.act(async () => { await CR().go('/partner'); window.scrollTo(0, 0); await CR().ready(); });
    await h.hold(1.4);
    await h.act(() => CR().scrollY(240, 3200));
  } },
  b14_ops: { title: 'Ops and unit economics', where: '/ops', async run(h) {
    await h.tap('[data-demo="nav-ops"]');
    await h.act(async () => { await CR().go('/ops'); window.scrollTo(0, 0); await CR().ready(); });
    await h.hold(0.5);
    await h.act(() => CR().scrollY(360, 1400));
    await h.slide('input[type="range"][data-demo^="calc-"]', 2, 0.32);
    await h.at(1, -0.2);
    await h.tap('[data-demo="calc-reset"]', { click: true });
  } },
  b15_insights: { title: 'Survey insights', where: '/insights', async run(h) {
    await h.tap('[data-demo="nav-insights"]');
    await h.act(async () => { await CR().go('/insights'); window.scrollTo(0, 0); await CR().ready(); });
    await h.hold(0.8);
    await h.act(() => CR().scrollY(330, 4200));
  } },
};
