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
          since: { $min: "$window_start" },
          latestStart: { $max: "$window_start" },
          latestEnd: { $max: "$window_end" },
        },
      },
    ])
    .toArray();
  const modelRows = await db
    .collection(COLLECTIONS.metrics)
    .aggregate([{ $group: { _id: "$model" } }])
    .toArray();
  const row = totals[0];
  const models = modelRows.filter((entry) => typeof entry._id === "string").length;
  return {
    // hasData separates "pipeline stored nothing yet" from real zeroes, so
    // the landing page never calls an empty database "live".
    hasData: Boolean(row),
    requests: row ? num(row.requests) : null,
    tokens: row ? num(row.tokens) : null,
    cost: row ? num(row.cost) : null,
    models,
    since: row?.since ?? null,
    latestWindow: row ? { start: row.latestStart, end: row.latestEnd } : null,
  };
}

export async function getDashboardData() {
  const db = await getDb();
  const now = new Date();
  const minuteMs = 60_000;
  const end = new Date(Math.floor(now.getTime() / minuteMs) * minuteMs);
  const start = new Date(end.getTime() - 60 * minuteMs);
  const since24h = new Date(end.getTime() - 24 * 60 * minuteMs);
  const metrics = db.collection(COLLECTIONS.metrics);

  const costRows = { $sum: { $cond: [{ $isNumber: "$total_cost" }, 1, 0] } };
  const [minutes, models, latest, endpointWindows, recentLogs] = await Promise.all([
    metrics.aggregate([
      { $match: { window_start: { $gte: start, $lt: end } } },
      { $group: {
        _id: "$window_start",
        requests: { $sum: "$total_requests" },
        tokens: { $sum: "$total_tokens" },
        errors: { $sum: { $add: ["$client_error_requests", "$server_error_requests"] } },
        cost: { $sum: "$total_cost" }, costRows, rows: { $sum: 1 },
      } },
    ]).toArray(),
    metrics.aggregate([
      { $match: { window_start: { $gte: since24h, $lt: end } } },
      { $group: {
        _id: "$model",
        requests: { $sum: "$total_requests" },
        tokens: { $sum: "$total_tokens" },
        cost: { $sum: "$total_cost" }, costRows, rows: { $sum: 1 },
        firstWindow: { $min: "$window_start" }, lastWindow: { $max: "$window_start" },
      } },
    ]).toArray(),
    metrics.findOne({ window_start: { $type: "date" } }, {
      sort: { window_start: -1 }, projection: { _id: 0, window_start: 1, window_end: 1 },
    }),
    // Keep one unmerged Spark CMS ranking per tenant/model, regardless of chart range.
    metrics.aggregate([
      { $match: { tenant_id: { $type: "string" }, model: { $type: "string" }, window_start: { $type: "date" }, "top_endpoints.0": { $exists: true } } },
      { $sort: { tenant_id: 1, model: 1, window_start: -1 } },
      { $group: {
        _id: { tenant: "$tenant_id", model: "$model" },
        latest: { $first: { start: "$window_start", end: "$window_end", endpoints: "$top_endpoints" } },
      } },
      { $sort: { "latest.start": -1, "_id.tenant": 1, "_id.model": 1 } },
    ]).toArray(),
    db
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
    .toArray(),
  ]);

  const byMinute = new Map(minutes.map((m) => [m._id.getTime(), m]));
  const series = Array.from({ length: 60 }, (_, i) => {
    const time = start.getTime() + i * minuteMs;
    const m = byMinute.get(time);
    return {
      label: new Date(time).toISOString().slice(11, 16),
      requests: m ? num(m.requests) : null,
      errors: m ? num(m.errors) : null,
      cost: m && m.costRows === m.rows ? num(m.cost) : null,
    };
  });
  const requests = minutes.reduce((sum, m) => sum + num(m.requests), 0);
  const errors = minutes.reduce((sum, m) => sum + num(m.errors), 0);

  const modelWindows = models
    .map((entry) => entry.firstWindow?.getTime?.() ?? null)
    .filter((value) => value != null);
  const modelLastWindows = models
    .map((entry) => entry.lastWindow?.getTime?.() ?? null)
    .filter((value) => value != null);
  return {
    hasData: minutes.length > 0,
    // Chart range bounds, so the UI can state actual coverage ("since …
    // UTC", "N of 60 minutes") instead of only the requested window.
    range: { start, end },
    modelsCoverage: modelWindows.length ? {
      since: new Date(Math.min(...modelWindows)),
      until: new Date(Math.max(...modelLastWindows)),
    } : null,
    latestWindow: latest ? { start: latest.window_start, end: latest.window_end } : null,
    totals: minutes.length ? {
      requests,
      tokens: minutes.reduce((sum, m) => sum + num(m.tokens), 0),
      cost: minutes.every((m) => m.costRows === m.rows)
        ? minutes.reduce((sum, m) => sum + num(m.cost), 0) : null,
      errorRate: requests > 0 ? errors / requests : null,
    } : null,
    series,
    models: models.map((m) => ({
      model: m._id,
      requests: num(m.requests),
      tokens: num(m.tokens),
      cost: m.costRows === m.rows ? num(m.cost) : null,
    })),
    endpointWindows: endpointWindows.map(({ _id, latest }) => ({
      ..._id,
      start: latest.start,
      end: latest.end,
      endpoints: latest.endpoints.map((row) => ({
        endpoint: row.endpoint, rank: num(row.rank), requests: num(row.estimated_requests),
      })).sort((a, b) => a.rank - b.rank),
    })),
    recentLogs,
  };
}
