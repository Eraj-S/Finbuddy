"use client";
import { useState, type FormEvent } from "react";
import { accountsEnabled, supabase } from "../../lib/supabase";

export default function Login() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const db = supabase();
    if (!db) return;
    setErr(""); setOk(""); setBusy(true);
    try {
      if (mode === "up") {
        const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
        if (error) return setErr(error.message);
        if (data.session) location.assign("/app");
        else setOk("Check your email for a link to confirm your account.");
      } else {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) return setErr(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
        location.assign("/app");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="top"><div className="wrap"><a className="brand" href="/" style={{ color: "inherit", textDecoration: "none" }}><b>finbuddy</b><span>all your expenses, one calm picture</span></a></div></header>
      <main><div className="wrap">
        <section className="card auth">
          <h2>{mode === "up" ? "Create your account" : "Sign in"}</h2>
          <p className="muted">{mode === "up" ? "Keep your statements in one place and compare your spending month after month." : "Welcome back."} Only you can see your statements.</p>
          {!accountsEnabled ? <p className="err">Accounts are not set up on this server yet.</p> : (
            <form onSubmit={submit}>
              <label>Email<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <label>Password<input type="password" autoComplete={mode === "up" ? "new-password" : "current-password"} required minLength={mode === "up" ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
              {err && <p className="err" role="alert">{err}</p>}
              {ok && <p className="ok" role="status">{ok}</p>}
              <button className="btn primary" type="submit" disabled={busy}>{busy ? "One moment…" : mode === "up" ? "Create account" : "Sign in"}</button>
            </form>
          )}
          <p className="small muted" style={{ marginTop: 16 }}>
            {mode === "up" ? "Already have an account? " : "New to finbuddy? "}
            <button className="linkbtn" type="button" onClick={() => { setMode(mode === "up" ? "in" : "up"); setErr(""); setOk(""); }}>{mode === "up" ? "Sign in" : "Create an account"}</button>
          </p>
        </section>
      </div></main>
    </>
  );
}
