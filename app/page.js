import Link from "next/link";
import { getLandingStats } from "../lib/queries";

export const dynamic = "force-dynamic";

const nf = new Intl.NumberFormat("en-US");

function fmtCost(v) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: v >= 1000 ? 0 : 2,
  }).format(v);
}

function Logo() {
  return (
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
  );
}

function Arrow() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="4" y1="12" x2="20" y2="12" />
      <polyline points="13 5 20 12 13 19" />
    </svg>
  );
}

const STAGES = [
  {
    title: "Producer",
    text: "A Scala generator simulates AI gateway traffic: tenants, models, tokens, latency, and status codes — 100 events per second.",
  },
  {
    title: "Kafka",
    text: "Events land on the gateway-events topic (3 partitions), keyed by tenant, decoupling ingestion from processing.",
  },
  {
    title: "Spark Streaming",
    text: "Structured Streaming validates and sanitizes each event, hashes emails, estimates cost, then computes exact windows plus HLL++ and Count-Min Sketch analytics.",
  },
  {
    title: "MongoDB Atlas",
    text: "Raw request logs and per-minute usage metrics persist with deterministic IDs, so retries rewrite instead of duplicating.",
  },
];

const PROOFS = [
  {
    title: "Live totals",
    desc: "Request, token, and cost counters on this page are read from the same Atlas collections the pipeline writes — refresh and they move.",
  },
  {
    title: "Last-hour traffic",
    desc: "The dashboard charts requests per minute from the minute_usage_metrics windows Spark emits every minute.",
  },
  {
    title: "Per-model cost",
    desc: "Aggregated tokens and estimated USD cost per model, with HLL++ unique-client estimates beside the exact counts.",
  },
  {
    title: "Raw request logs",
    desc: "The most recent sanitized events — emails hashed, cost attached — straight from raw_request_logs.",
  },
];

export default async function LandingPage() {
  let stats = null;
  try {
    stats = await getLandingStats();
  } catch {
    stats = null;
  }

  return (
    <>
      <header className="site-header">
        <div className="container">
          <Link href="/" className="brand">
            <Logo />
            AI Gateway Observability
          </Link>
          <nav className="main-nav" aria-label="Main">
            <a href="#pipeline">Pipeline</a>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/login" className="btn btn-primary">
              Log in
            </Link>
          </nav>
        </div>
      </header>

      <main className="container">
        <section className="hero">
          <h1>Every AI request, counted as it happens.</h1>
          <p className="lede">
            A distributed observability pipeline for AI gateway traffic:
            synthetic events stream through Kafka and Spark Structured
            Streaming into MongoDB Atlas — and this site shows you the
            real numbers, live.
          </p>
          <div className="cta-row">
            <Link href="/dashboard" className="btn btn-primary">
              Open live dashboard
            </Link>
            <a href="#pipeline" className="btn">
              How the pipeline works
            </a>
          </div>

          <dl className="stat-strip" aria-label="Live pipeline totals">
            <div>
              <dt>Requests processed</dt>
              <dd>{stats ? nf.format(stats.requests) : "—"}</dd>
            </div>
            <div>
              <dt>Tokens consumed</dt>
              <dd>{stats ? nf.format(stats.tokens) : "—"}</dd>
            </div>
            <div>
              <dt>Estimated cost</dt>
              <dd>{stats ? fmtCost(stats.cost) : "—"}</dd>
            </div>
            <div>
              <dt>Models tracked</dt>
              <dd>{stats ? nf.format(stats.models) : "—"}</dd>
            </div>
          </dl>
          <p className="stat-note">
            {stats
              ? "Live from MongoDB Atlas (minute_usage_metrics). Refresh the page and the counters move."
              : "Live counters unavailable right now — they are read from MongoDB Atlas; log in to see the dashboard state."}
          </p>
        </section>

        <section className="section" id="pipeline">
          <h2>How the pipeline works</h2>
          <p className="section-lede">
            Four stages, one direction. Each stage is a real component of
            the Scala/Spark project behind this demo — nothing here is a
            screenshot.
          </p>
          <div className="pipeline">
            {STAGES.map((s, i) => (
              <span
                key={s.title}
                style={{ display: "contents" }}
              >
                {i > 0 && (
                  <span className="stage-arrow" aria-hidden="true">
                    <Arrow />
                  </span>
                )}
                <div className="stage">
                  <div className="stage-num">0{i + 1}</div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </span>
            ))}
          </div>
        </section>

        <section className="section">
          <h2>What the dashboard proves</h2>
          <ul className="rows">
            {PROOFS.map((p) => (
              <li key={p.title}>
                <span className="row-title">{p.title}</span>
                <span className="row-desc">{p.desc}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="cta-band">
          <div>
            <h2>See it with your own eyes</h2>
            <p>The dashboard reads the same database this page does.</p>
          </div>
          <Link href="/dashboard" className="btn btn-primary">
            Open live dashboard
          </Link>
        </div>
      </main>

      <footer className="site-footer">
        <div className="container">
          AI Gateway Observability — Scala · Apache Kafka · Spark
          Structured Streaming · MongoDB Atlas. Demo login only; no real
          user accounts.
        </div>
      </footer>
    </>
  );
}
