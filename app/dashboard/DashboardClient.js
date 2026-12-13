"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const nf = new Intl.NumberFormat("en-US");

function fmtCost(v, digits = 2) {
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

  const peak = data
    ? data.series.reduce(
        (best, p) => (p.requests > best.requests ? p : best),
        data.series[0] || { requests: 0, label: "—" }
      )
    : null;
  const peakValue = peak ? peak.requests : 0;
  const status = error ? (data ? "Showing last available data" : "Data unavailable")
    : refreshing ? (data ? "Refreshing…" : "Connecting…")
    : data ? "Connected to Atlas" : "Connecting…";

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
              {data ? `Last fetched ${new Date(data.generatedAt).toLocaleTimeString("en-GB", { hour12: false, timeZone: "UTC" })} UTC · Auto-refresh every 30 seconds` : "Request metrics and logs from MongoDB Atlas"}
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
              <a href="#logs-title">Request logs</a>
            </nav>
            <div className="stat-grid">
              <div className="stat-card">
                <div className="stat-label">Requests · last 60 min</div>
                <div className="stat-value">{nf.format(data.totals.requests)}</div>
                <div className="stat-sub">all tenants &amp; models</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Tokens · last 60 min</div>
                <div className="stat-value">{nf.format(data.totals.tokens)}</div>
                <div className="stat-sub">input + output</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Est. cost · last 60 min</div>
                <div className="stat-value">{fmtCost(data.totals.cost)}</div>
                <div className="stat-sub">at list token prices</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Error rate · last 60 min</div>
                <div className="stat-value">
                  {(data.totals.errorRate * 100).toFixed(1)}%
                </div>
                <div className="stat-sub">4xx + 5xx share</div>
              </div>
            </div>

            <section className="panel" aria-labelledby="series-title">
              <h2 id="series-title">Requests per minute</h2>
              <p className="panel-sub">
                {peakValue > 0
                  ? `Peak ${nf.format(peakValue)} at ${peak.label} UTC · last 60 minutes`
                  : "Last 60 minutes"}
              </p>
              {peakValue === 0 ? (
                <p className="empty-note">
                  No request metrics for the last hour. If the pipeline just started,
                  give Spark a few minutes to finish its first windows. Recent raw logs
                  may already be available below.
                </p>
              ) : (
                <>
                  <div
                    className="chart"
                    role="img"
                    aria-label={`Bar chart of requests per minute for the last 60 minutes. Peak ${peakValue} requests at ${peak.label} UTC.`}
                  >
                    {data.series.map((p, i) => (
                      <div
                        key={p.label + i}
                        className="bar"
                        title={`${p.label} UTC — ${nf.format(p.requests)} requests`}
                        style={{
                          height: `${peakValue ? (p.requests / peakValue) * 100 : 0}%`,
                          animationDelay: `${i * 8}ms`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="chart-axis" aria-hidden="true">
                    <span>{data.series[0]?.label} UTC</span>
                    <span>now</span>
                  </div>
                </>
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
                        <th scope="col" className="num">Requests</th>
                        <th scope="col" className="num">Tokens</th>
                        <th scope="col" className="num">Est. unique clients</th>
                        <th scope="col" className="num">Est. cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.models.map((m) => (
                        <tr key={m.model}>
                          <td className="mono">{m.model}</td>
                          <td className="num">{nf.format(m.requests)}</td>
                          <td className="num">{nf.format(m.tokens)}</td>
                          <td className="num">{nf.format(m.uniqueClients)}</td>
                          <td className="num">{fmtCost(m.cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="panel" aria-labelledby="logs-title">
              <h2 id="logs-title">Recent raw requests</h2>
              <p className="panel-sub">Latest sanitized logs from raw_request_logs</p>
              {data.recentLogs.length === 0 ? (
                <p className="empty-note">No raw logs yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th scope="col">Time</th>
                        <th scope="col">Tenant</th>
                        <th scope="col">Model</th>
                        <th scope="col">Endpoint</th>
                        <th scope="col" className="num">Tokens</th>
                        <th scope="col" className="num">Latency</th>
                        <th scope="col">Status</th>
                        <th scope="col" className="num">Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentLogs.map((r) => (
                        <tr key={r._id}>
                          <td className="time">{fmtTime(r.timestamp)}</td>
                          <td>{r.tenantId}</td>
                          <td className="mono">{r.model}</td>
                          <td className="mono">{r.endpoint}</td>
                          <td className="num">
                            {nf.format((r.inputTokens || 0) + (r.outputTokens || 0))}
                          </td>
                          <td className="num">
                            {nf.format(r.latencyMs || 0)} ms
                          </td>
                          <td>
                            <span className={chipClass(r.statusCode || 0)}>
                              {r.statusCode}
                            </span>
                          </td>
                          <td className="num">{fmtCost(r.estimated_cost_usd, 4)}</td>
                        </tr>
                      ))}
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
