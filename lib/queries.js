import { getDb, COLLECTIONS } from "./mongodb";

// Server-only read queries against the same Atlas database the Spark
// pipeline writes. No writes happen here.

function num(v) {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export async function getLandingStats() {
  const db = await getDb();
  const totals = await db
    .collection(COLLECTIONS.metrics)
    .aggregate([
      {
        $group: {
          _id: null,
          requests: { $sum: "$total_requests" },
          tokens: { $sum: "$total_tokens" },
          cost: { $sum: "$total_cost" },
        },
      },
    ])
    .toArray();
  const modelRows = await db
    .collection(COLLECTIONS.metrics)
    .aggregate([{ $group: { _id: "$model" } }])
    .toArray();
  const row = totals[0] || { requests: 0, tokens: 0, cost: 0 };
  return {
    requests: num(row.requests),
    tokens: num(row.tokens),
    cost: num(row.cost),
    models: modelRows.length,
  };
}

export async function getDashboardData() {
  const db = await getDb();
  const now = new Date();
  const since60 = new Date(now.getTime() - 65 * 60 * 1000);
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  // Last-hour series + totals (documents are already per-minute windows).
  const recent = await db
    .collection(COLLECTIONS.metrics)
    .find(
      { window_start: { $gte: since60 } },
      {
        projection: {
          window_start: 1,
          total_requests: 1,
          total_tokens: 1,
          total_cost: 1,
          client_error_requests: 1,
          server_error_requests: 1,
          _id: 0,
        },
      }
    )
    .sort({ window_start: 1 })
    .toArray();

  const byMinute = new Map();
  const totals = { requests: 0, tokens: 0, cost: 0, errors: 0 };
  for (const d of recent) {
    const key = new Date(d.window_start).toISOString().slice(0, 16);
    byMinute.set(key, (byMinute.get(key) || 0) + num(d.total_requests));
    totals.requests += num(d.total_requests);
    totals.tokens += num(d.total_tokens);
    totals.cost += num(d.total_cost);
    totals.errors += num(d.client_error_requests) + num(d.server_error_requests);
  }

  const currentMinute = new Date(now);
  currentMinute.setUTCSeconds(0, 0);
  const series = [];
  for (let i = 59; i >= 0; i--) {
    const t = new Date(currentMinute.getTime() - i * 60 * 1000);
    const iso = t.toISOString();
    series.push({
      label: iso.slice(11, 16),
      requests: byMinute.get(iso.slice(0, 16)) || 0,
    });
  }

  // Per-model aggregates over the last 24 hours (server-side aggregation).
  const models = await db
    .collection(COLLECTIONS.metrics)
    .aggregate([
      { $match: { window_start: { $gte: since24h } } },
      {
        $group: {
          _id: "$model",
          requests: { $sum: "$total_requests" },
          tokens: { $sum: "$total_tokens" },
          cost: { $sum: "$total_cost" },
          uniqueClients: { $sum: "$estimated_unique_clients" },
        },
      },
      { $sort: { requests: -1 } },
    ])
    .toArray();

  const recentLogs = await db
    .collection(COLLECTIONS.raw)
    .find(
      {},
      {
        projection: {
          _id: 1,
          timestamp: 1,
          tenantId: 1,
          clientId: 1,
          endpoint: 1,
          model: 1,
          inputTokens: 1,
          outputTokens: 1,
          latencyMs: 1,
          statusCode: 1,
          estimated_cost_usd: 1,
        },
      }
    )
    .sort({ timestamp: -1 })
    .limit(15)
    .toArray();

  return {
    totals: {
      requests: totals.requests,
      tokens: totals.tokens,
      cost: totals.cost,
      errorRate: totals.requests > 0 ? totals.errors / totals.requests : 0,
    },
    series,
    models: models.map((m) => ({
      model: m._id,
      requests: num(m.requests),
      tokens: num(m.tokens),
      cost: num(m.cost),
      uniqueClients: num(m.uniqueClients),
    })),
    recentLogs,
    generatedAt: now.toISOString(),
  };
}
