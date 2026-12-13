import Link from "next/link";
import LoginForm from "./LoginForm";

export const metadata = { title: "Sign in — AI Gateway Observability" };

export default function LoginPage() {
  const demoEmail = process.env.DEMO_EMAIL || "demo@ai-gateway.local";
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
        </div>
      </header>

      <main className="login-wrap">
        <Link href="/" replace className="login-backdrop" tabIndex={-1} aria-hidden="true" />
        <div className="login-card">
          <div className="login-card-heading">
            <h1>Sign in</h1>
            <Link href="/" replace className="btn" aria-label="Close sign-in and return home">Close</Link>
          </div>
          <p className="login-sub">
            Demo access to the live observability dashboard.
          </p>
          <LoginForm />
          <p className="login-hint">
            Demo account: <code>{demoEmail}</code>
            <br />
            Password is the local <code>DEMO_PASSWORD</code> value in{" "}
            <code>.env.local</code> — demo only, never reuse in production.
          </p>
        </div>
      </main>
    </>
  );
}
