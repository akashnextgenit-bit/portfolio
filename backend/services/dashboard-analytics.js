import { Lead } from '../models/lead.js';
import { Client } from '../models/client.js';
import { BusinessProject } from '../models/business-project.js';
import { Transaction } from '../models/transaction.js';

// Lead stages that count as qualified or beyond (not counting "new", "researched" or "contacted").
export const QUALIFIED_STAGES = ['qualified', 'interested', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'won'];

const percentChange = (current, previous) => (previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null);

const dayKey = (date) => date.toISOString().slice(0, 10);

/**
 * Real aggregates from MongoDB only. Nothing here is estimated or seeded.
 * Returns null for a comparison when the previous period has no data, so the UI can show "no comparison" rather than a made-up trend.
 */
export async function buildAnalytics(now = new Date()) {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const days30 = new Date(now.getTime() - 30 * 864e5);
  const days60 = new Date(now.getTime() - 60 * 864e5);
  const since30 = new Date(now); since30.setDate(since30.getDate() - 29); since30.setHours(0, 0, 0, 0);

  const [
    leadsTotal, leadsNew30, leadsPrev30, leadsWon, leadsQualified,
    clientsTotal, clientsNew30, clientsPrev30,
    projectsTotal, projectsCompleted,
    revenueThisMonth, revenueLastMonth, revenueTotal,
    leadStatusRows, projectStatusRows, leadsDailyRows
  ] = await Promise.all([
    Lead.countDocuments(),
    Lead.countDocuments({ createdAt: { $gte: days30 } }),
    Lead.countDocuments({ createdAt: { $gte: days60, $lt: days30 } }),
    Lead.countDocuments({ status: 'won' }),
    Lead.countDocuments({ status: { $in: QUALIFIED_STAGES } }),
    Client.countDocuments(),
    Client.countDocuments({ createdAt: { $gte: days30 } }),
    Client.countDocuments({ createdAt: { $gte: days60, $lt: days30 } }),
    BusinessProject.countDocuments(),
    BusinessProject.countDocuments({ status: 'completed' }),
    sumPaidIncome({ $gte: startOfMonth }),
    sumPaidIncome({ $gte: startOfLastMonth, $lt: startOfMonth }),
    sumPaidIncome(),
    Lead.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    BusinessProject.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Lead.aggregate([
      { $match: { createdAt: { $gte: since30 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ])
  ]);

  // Fill every day in the 30-day window so the chart has no gaps.
  const leadsDailyMap = new Map(leadsDailyRows.map((row) => [row._id, row.count]));
  const leadsDaily = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    const key = dayKey(d);
    leadsDaily.push({ date: key, count: leadsDailyMap.get(key) || 0 });
  }

  // Last six calendar months, oldest first, with zero-filled gaps.
  const monthKeys = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthKeys.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('en-IN', { month: 'short' }), start: d });
  }
  const sixMonthsAgo = monthKeys[0].start;
  const [revenueRows, clientRows, serviceRows] = await Promise.all([
    Transaction.aggregate([
      { $match: { type: 'income', status: 'paid', transactionDate: { $gte: sixMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$transactionDate' } }, total: { $sum: '$amount' } } }
    ]),
    Client.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } }
    ]),
    Lead.aggregate([
      { $match: { requiredService: { $nin: ['', null] } } },
      { $group: { _id: '$requiredService', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 }
    ])
  ]);
  const revenueMap = new Map(revenueRows.map((r) => [r._id, r.total]));
  const clientMap = new Map(clientRows.map((r) => [r._id, r.count]));
  const revenueMonthly = monthKeys.map((m) => ({ month: m.label, total: revenueMap.get(m.key) || 0 }));
  const clientsMonthly = monthKeys.map((m) => ({ month: m.label, count: clientMap.get(m.key) || 0 }));
  const serviceDistribution = serviceRows.map((r) => ({ service: r._id, count: r.count }));

  const pendingProjects = projectsTotal - projectsCompleted;

  return {
    leads: {
      total: leadsTotal,
      newLast30: leadsNew30,
      newChange: percentChange(leadsNew30, leadsPrev30),
      qualified: leadsQualified,
      won: leadsWon,
      conversionRate: leadsTotal > 0 ? Math.round((leadsWon / leadsTotal) * 1000) / 10 : null
    },
    clients: {
      total: clientsTotal,
      newLast30: clientsNew30,
      newChange: percentChange(clientsNew30, clientsPrev30)
    },
    projects: {
      total: projectsTotal,
      completed: projectsCompleted,
      pending: pendingProjects
    },
    revenue: {
      thisMonth: revenueThisMonth,
      lastMonth: revenueLastMonth,
      monthChange: percentChange(revenueThisMonth, revenueLastMonth),
      total: revenueTotal
    },
    leadStatus: leadStatusRows.map((r) => ({ status: r._id, count: r.count })),
    projectStatus: projectStatusRows.map((r) => ({ status: r._id, count: r.count })),
    leadsDaily,
    revenueMonthly,
    clientsMonthly,
    serviceDistribution
  };
}

async function sumPaidIncome(dateFilter) {
  const filter = { type: 'income', status: 'paid' };
  if (dateFilter) filter.transactionDate = dateFilter;
  const [row] = await Transaction.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  return row ? row.total : 0;
}
