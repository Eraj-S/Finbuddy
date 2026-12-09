"use client";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";

/** The link in the confirmation email lands here; finish signing in, then go to the dashboard. */
export default function AuthCallback() {
  const [msg, setMsg] = useState("Signing you in…");
  useEffect(() => {
    const db = supabase();
    const code = new URLSearchParams(location.search).get("code");
    if (!db || !code) return void location.replace("/login");
    db.auth.exchangeCodeForSession(code).then(({ error }) => (error ? setMsg("That link has expired. Please sign in again.") : location.replace("/app")));
  }, []);
  return <main style={{ marginTop: 40 }}><div className="wrap"><section className="card auth"><p>{msg} <a href="/login">Sign in</a></p></section></div></main>;
}
