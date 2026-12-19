// Daily discovery planner. Walks the city x category plan, skipping work once today's
// target is met. Results are real: if the sources return fewer prospects, the
// shortfall is reported, not padded with made-up records.
import { DiscoveredBusiness } from '../../models/discovered-business.js';
import { runSearch } from './runner.js';
import { getConfig, saveConfig, getProviderStates } from './store.js';
import { sleep } from './util.js';

const RUN_BUDGET_MS = 4 * 60 * 1000;
const PAUSE_BETWEEN_QUERIES_MS = 2500; // be gentle with the free OSM servers

export function startOfToday(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function runDailyDiscovery({ trigger = 'scheduled', triggeredBy = null, now = new Date(), deps = {} } = {}) {
  const cfg = await getConfig();
  if (trigger === 'scheduled' && !cfg.enabled) return { skipped: true, reason: 'Automatic discovery is turned off in configuration.' };
  const osm = (await getProviderStates()).find((p) => p.id === 'osm');
  if (!osm?.enabled) return { skipped: true, reason: 'OpenStreetMap provider is disabled in API manager.' };

  const todayNew = await DiscoveredBusiness.countDocuments({ createdAt: { $gte: startOfToday(now) } });
  const target = cfg.dailyTarget;
  if (todayNew >= target) return { skipped: true, reason: `Today's target of ${target} is already met.`, todayNew, target };

  const plan = [];
  for (const city of cfg.cities) for (const category of cfg.categories) plan.push({ city, category });
  if (!plan.length) return { skipped: true, reason: 'No cities or categories configured.' };

  const started = Date.now();
  let added = 0, attempted = 0, failed = 0;
  let index = cfg.lastPlanIndex % plan.length;
  const runs = [];
  for (let i = 0; i < plan.length && todayNew + added < target; i++) {
    if (Date.now() - started > RUN_BUDGET_MS) break;
    const combo = plan[(cfg.lastPlanIndex + i) % plan.length];
    index = ((cfg.lastPlanIndex + i) + 1) % plan.length;
    const result = await (deps.runSearch || runSearch)({ ...combo, trigger, triggeredBy, provider: 'osm', ...(deps.searchOptions || {}) });
    attempted++;
    if (result.ok) added += result.added; else failed++;
    runs.push({ ...combo, status: result.status, added: result.added || 0 });
    if (i < plan.length - 1) await sleep(deps.pauseMs ?? PAUSE_BETWEEN_QUERIES_MS);
  }

  await saveConfig({ lastPlanIndex: index, lastRunAt: new Date() }, triggeredBy);
  const totalToday = todayNew + added;
  return {
    skipped: false, target, todayNew: totalToday, addedThisRun: added,
    shortfall: Math.max(0, target - totalToday), attempted, failed, runs,
    note: totalToday >= target ? 'Daily target reached.' : 'Target not reached. Sources returned fewer new prospects than the target. Add cities or categories, or try again tomorrow.'
  };
}

// In-process scheduler. Opt-in with DISCOVERY_AUTO=true. It only runs while the server
// process is alive, so hosts that sleep idle processes will skip scheduled runs. Use the
// manual "Run daily discovery" button in that case.
export function startDiscoveryScheduler({ intervalMs = 60 * 60 * 1000 } = {}) {
  if (process.env.DISCOVERY_AUTO !== 'true') return null;
  const tick = async () => {
    try {
      const cfg = await getConfig();
      const last = cfg.lastRunAt ? new Date(cfg.lastRunAt).getTime() : 0;
      if (cfg.enabled && Date.now() - last >= 20 * 60 * 60 * 1000) {
        const result = await runDailyDiscovery({ trigger: 'scheduled' });
        console.info(`[discovery] scheduled run: ${result.skipped ? result.reason : `added ${result.addedThisRun}, today ${result.todayNew}/${result.target}`}`);
      }
    } catch (err) {
      console.error('[discovery] scheduled run failed:', err.message);
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return timer;
}
