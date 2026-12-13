"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "./dashboard.css";

const nf = new Intl.NumberFormat("en-US");
const metrics = { requests: "Requests", errors: "Errors", cost: "Cost" };
const fmtNumber = (value) => value == null ? "—" : nf.format(value);
const fmtMetric = (metric, value) => metric === "cost" ? fmtCost(value, 4) : fmtNumber(value);

function fmtCost(v, digits = 2) {
  if (v == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(v || 0);
}

function fmtTime(ts) {
  return new Date(ts).toLocaleString("en-GB", {
    hour12: false,
    timeZone: "UTC",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function chipClass(status) {
  if (status < 300) return "chip chip-ok";
  if (status < 500) return "chip chip-warn";
  return "chip chip-err";
}

export default function DashboardClient({ email }) {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const pending = useRef(false);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [metric, setMetric] = useState("requests");
  const [modelSort, setModelSort] = useState("requests");
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [expandedLog, setExpandedLog] = useState(null);
  const [endpointSelection, setEndpointSelection] = useState({});

  const load = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setRefreshing(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) throw new Error("bad response");
      const json = await res.json();
      setData(json);
      setFetchedAt(new Date());
      setError(null);
    } catch {
      setError("Could not reach the dashboard data. Try refreshing again.");
    } finally {
      pending.current = false;
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const measured = data?.series.filter((point) => point[metric] != null) ?? [];
  const peak = measured.reduce((best, point) => !best || point[metric] > best[metric] ? point : best, null);
  const ceiling = peak?.[metric] || (metric === "cost" ? 0.01 : 1);
  const models = [...(data?.models ?? [])].sort((a, b) =>
    (b[modelSort] ?? -1) - (a[modelSort] ?? -1) || a.model.localeCompare(b.model));
  const logs = (data?.recentLogs ?? []).filter((row) => !errorsOnly || row.statusCode >= 400);
  const endpointWindows = data?.endpointWindows ?? [];
  const tenants = [...new Set(endpointWindows.map((row) => row.tenant))];
  const tenant = tenants.includes(endpointSelection.tenant) ? endpointSelection.tenant : tenants[0];
  const tenantWindows = endpointWindows.filter((row) => row.tenant === tenant);
  const ranking = tenantWindows.find((row) => row.model === endpointSelection.model) ?? tenantWindows[0];
  const status = refreshing || (!data && !error) ? "Fetching data…"
    : error ? (data ? "Showing last available data" : "Data unavailable")
    : "Fetch successful";

  return (
    <>
      <header className="site-header">
        <div className="container">
          <Link href="/" className="brand">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="3 12 8 12 11 5 14 19 17 12 21 12" />
            </svg>
            AI Gateway Observability
          </Link>
          <nav className="main-nav" aria-label="Main">
            <Link href="/" style={{ alignSelf: "center" }}>
              Landing
            </Link>
            <span className="mono account-label">
              {email}
            </span>
            <button type="button" className="btn" onClick={logout}>
              Log out
            </button>
          </nav>
        </div>
      </header>

      <main className="container dash-main">
        <div className="dash-head">
          <div>
            <h1>Dashboard</h1>
            <p className="dash-sub">
              MongoDB Atlas metrics and request logs · Auto-refresh every 30 seconds
            </p>
          </div>
          <div className="dash-actions">
            <span role="status" className="live-dot" data-state={error ? "error" : refreshing || !data ? "pending" : "ready"}>{status}</span>
            <button
              type="button"
              className="btn"
              disabled={refreshing}
              onClick={load}
            >
              {refreshing ? "Refreshing…" : error ? "Retry refresh" : "Refresh now"}
            </button>
          </div>
        </div>

        <dl className="dash-freshness">
          <div><dt>Time range</dt><dd>Last 60 minutes</dd></div>
          <div><dt>Latest Spark window (start)</dt><dd>{data?.latestWindow ? `${fmtTime(data.latestWindow.start)} UTC` : "—"}</dd></div>
          <div><dt>Last successful fetch</dt><dd>{fetchedAt ? `${fmtTime(fetchedAt)} UTC` : "—"}</dd></div>
        </dl>

        {error && (
          <div className="error-banner" role="alert">
            <p>{error}{data && " The values below are from the last successful refresh."}</p>
          </div>
        )}

        {!data && !error && (
          <div aria-busy="true" aria-label="Loading dashboard data">
            <div className="stat-grid">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 96 }} />
              ))}
            </div>
            <div className="skeleton" style={{ height: 240, marginTop: 20 }} />
            <div className="skeleton" style={{ height: 200, marginTop: 20 }} />
          </div>
        )}

        {data && (
          <>
            <nav className="dash-jumps" aria-label="Dashboard sections">
              <a href="#series-title">Traffic</a>
              <a href="#models-title">Model usage</a>
              <a href="#endpoints-title">Top endpoints</a>
              <a href="#logs-title">Request logs</a>
            </nav>
            {!data.hasData && <p className="empty-note">No data in this range. Recent logs and older results may still be available below.</p>}
            <div className="stat-grid">
              <div className="stat-card">
                <div className="stat-label">Requests · last 60 min</div>
                <div className="stat-value">{fmtNumber(data.totals?.requests)}</div>
                <div className="stat-sub">all tenants &amp; models</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Tokens · last 60 min</div>
                <div className="stat-value">{fmtNumber(data.totals?.tokens)}</div>
                <div className="stat-sub">input + output</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Est. cost · last 60 min</div>
                <div className="stat-value">{fmtCost(data.totals?.cost)}</div>
                <div className="stat-sub">at list token prices</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Error rate · last 60 min</div>
                <div className="stat-value">
                  {data.totals?.errorRate == null ? "—" : `${(data.totals.errorRate * 100).toFixed(1)}%`}
                </div>
                <div className="stat-sub">4xx + 5xx share</div>
              </div>
            </div>

            <section className="panel" aria-labelledby="series-title">
              <div className="dash-panel-head">
                <h2 id="series-title">{metrics[metric]} per minute{metric === "cost" ? " (USD)" : ""}</h2>
                <div className="dash-controls" role="group" aria-label="Chart metric">
                  {Object.entries(metrics).map(([key, label]) => (
                    <button key={key} type="button" className="btn" aria-pressed={metric === key} onClick={() => setMetric(key)}>{label}</button>
                  ))}
                </div>
              </div>
              {peak ? (
                <>
                  <p className="panel-sub">Peak {fmtMetric(metric, peak[metric])} at {peak.label} UTC · Gaps indicate missing data</p>
                  <div className="dash-chart" role="img" aria-label={`${metrics[metric]} per minute for the last 60 minutes. Peak ${fmtMetric(metric, peak[metric])} at ${peak.label} UTC. Gaps indicate missing data.`}>
                    <div className="dash-chart-scale" aria-hidden="true"><span>{fmtMetric(metric, ceiling)}</span><span>{fmtMetric(metric, 0)}</span></div>
                    <div className="chart">
                      {data.series.map((point) => (
                        <div key={point.label} className="dash-chart-slot" title={`${point.label} UTC — ${point[metric] == null ? "No data" : fmtMetric(metric, point[metric])}`}>
                          {point[metric] != null && <div className="bar" style={{ height: `${point[metric] / ceiling * 100}%` }} />}
                        </div>
                      ))}
                    </div>
                    <div className="chart-axis" aria-hidden="true"><span>{data.series[0]?.label} UTC</span><span>{data.series.at(-1)?.label} UTC</span></div>
                  </div>
                </>
              ) : (
                <p className="empty-note">{data.hasData ? "No values for this metric in this range." : "No data in this range."}</p>
              )}
            </section>

            <section className="panel" aria-labelledby="models-title">
              <h2 id="models-title">Models</h2>
              <p className="panel-sub">Last 24 hours, from minute_usage_metrics</p>
              {data.models.length === 0 ? (
                <p className="empty-note">No model usage in the last 24 hours yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th scope="col">Model</th>
                        {Object.entries({ requests: "Requests", tokens: "Tokens", cost: "Est. cost" }).map(([key, label]) => (
                          <th key={key} scope="col" className="num" aria-sort={modelSort === key ? "descending" : undefined}>
                            <button type="button" className="dash-sort" onClick={() => setModelSort(key)}>{label}{modelSort === key && <span aria-hidden="true"> ↓</span>}</button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {models.map((m) => (
                        <tr key={m.model}>
                          <td className="mono">{m.model}</td>
                          <td className="num">{nf.format(m.requests)}</td>
                          <td className="num">{nf.format(m.tokens)}</td>
                          <td className="num">{fmtCost(m.cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="panel" aria-labelledby="endpoints-title">
              <h2 id="endpoints-title">Top endpoints <span className="dash-estimated">Estimated</span></h2>
              <p className="panel-sub">Count-Min Sketch estimates from the latest available window for the selected tenant and model.</p>
              {ranking ? (
                <>
                  <div className="dash-controls">
                    <label>Tenant <select value={tenant} onChange={(e) => setEndpointSelection({ tenant: e.target.value })}>
                      {tenants.map((name) => <option key={name}>{name}</option>)}
                    </select></label>
                    <label>Model <select value={ranking.model} onChange={(e) => setEndpointSelection({ tenant, model: e.target.value })}>
                      {tenantWindows.map(({ model }) => <option key={model}>{model}</option>)}
                    </select></label>
                  </div>
                  <p className="panel-sub">Spark window starts {fmtTime(ranking.start)} UTC</p>
                  <div className="table-wrap">
                    <table className="data">
                      <thead><tr><th scope="col">Endpoint</th><th scope="col" className="num">Estimated requests</th></tr></thead>
                      <tbody>{ranking.endpoints.map((row) => (
                        <tr key={row.endpoint}><td className="mono">{row.endpoint}</td><td className="num">{fmtNumber(row.requests)}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                </>
              ) : <p className="empty-note">No endpoint estimates have been stored yet.</p>}
            </section>

            <section className="panel" aria-labelledby="logs-title">
              <div className="dash-panel-head">
                <h2 id="logs-title">Recent raw requests</h2>
                {data.recentLogs.length > 0 && <div className="dash-controls" role="group" aria-label="Filter loaded logs">
                  <button type="button" className="btn" aria-pressed={!errorsOnly} onClick={() => setErrorsOnly(false)}>All</button>
                  <button type="button" className="btn" aria-pressed={errorsOnly} onClick={() => setErrorsOnly(true)}>Errors</button>
                </div>}
              </div>
              <p className="panel-sub">Latest {data.recentLogs.length} sanitized logs (up to 15, regardless of chart range). Filters apply only to these rows.</p>
              {data.recentLogs.length === 0 ? (
                <p className="empty-note">No raw logs yet.</p>
              ) : logs.length === 0 ? (
                <p className="empty-note">No errors in the loaded logs.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th scope="col">Timestamp (UTC)</th>
                        <th scope="col">Model</th>
                        <th scope="col">Status</th>
                        <th scope="col" className="num">Latency</th>
                        <th scope="col" className="num">Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((r) => {
                        const open = expandedLog === r._id;
                        return <Fragment key={r._id}>
                          <tr>
                            <td className="time"><button type="button" className="dash-sort" aria-expanded={open}
                              aria-label={`${open ? "Hide" : "Show"} request details for ${r.model} at ${fmtTime(r.timestamp)} UTC`}
                              onClick={() => setExpandedLog(open ? null : r._id)}>
                              <span aria-hidden="true">{open ? "−" : "+"} </span>{fmtTime(r.timestamp)}
                            </button></td>
                            <td className="mono">{r.model}</td>
                            <td>{r.statusCode == null ? "—" : <span className={chipClass(r.statusCode)}>{r.statusCode}</span>}</td>
                            <td className="num">{r.latencyMs == null ? "—" : `${fmtNumber(r.latencyMs)} ms`}</td>
                            <td className="num">{fmtCost(r.estimated_cost_usd, 4)}</td>
                          </tr>
                          {open && <tr className="dash-log-detail"><td colSpan={5}>
                            <dl className="dash-freshness">
                              <div><dt>Tenant</dt><dd>{r.tenantId ?? "—"}</dd></div>
                              <div><dt>Endpoint</dt><dd>{r.endpoint ?? "—"}</dd></div>
                              <div><dt>Input tokens</dt><dd>{fmtNumber(r.inputTokens)}</dd></div>
                              <div><dt>Output tokens</dt><dd>{fmtNumber(r.outputTokens)}</dd></div>
                            </dl>
                          </td></tr>}
                        </Fragment>;
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
