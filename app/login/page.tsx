"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { backend, createCloudShop } from "@/lib/cloud";
import { Brand } from "@/components/Brand";
import { Footer } from "@/components/Footer";

export default function Login() {
  const { loginDemo, enterCloud, cloudConfigured } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shopName, setShopName] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    try {
      const auth = backend().auth;
      if (tab === "up") {
        const { data, error } = await auth.signUp.email({ email, password, name: shopName || email, callbackURL: `${window.location.origin}/login` });
        if (error) throw new Error(error.message);
        if (!data?.session) { setMsg("Check your email to verify your address, then sign in."); return; }
        await createCloudShop(shopName || "My Shop");
      } else {
        const { error } = await auth.signIn.email({ email, password });
        if (error) throw new Error(error.message);
      }
      if (!(await enterCloud())) { await createCloudShop(shopName || "My Shop"); await enterCloud(); }
      router.push("/dashboard");
    } catch (err) {
      setMsg((err as Error).message || "Something went wrong");
    } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
        <Brand />
        <div className="card space-y-4 p-6">
          <h1 className="text-2xl font-semibold">Owner sign-in</h1>
          <button className="btn-primary w-full py-3" onClick={() => { loginDemo(); router.push("/dashboard"); }}>1-click Demo Login</button>
          <div className="flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or use your shop account<span className="h-px flex-1 bg-line" /></div>
          {cloudConfigured ? (
            <form onSubmit={submit} className="space-y-3">
              <div className="grid grid-cols-2 gap-1 rounded-full bg-cream p-1 text-sm font-semibold">
                <button type="button" onClick={() => setTab("in")} className={`rounded-full py-1.5 ${tab === "in" ? "bg-navy text-cream" : ""}`}>Sign in</button>
                <button type="button" onClick={() => setTab("up")} className={`rounded-full py-1.5 ${tab === "up" ? "bg-navy text-cream" : ""}`}>Create shop</button>
              </div>
              {tab === "up" && <div><label className="label" htmlFor="shop">Shop name</label><input id="shop" className="input" value={shopName} onChange={(e) => setShopName(e.target.value)} required /></div>}
              <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              <div><label className="label" htmlFor="pw">Password</label><input id="pw" type="password" minLength={8} className="input" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
              <button className="btn-navy w-full py-2.5" disabled={busy}>{busy ? "Working…" : tab === "in" ? "Sign in" : "Create my shop"}</button>
              {msg && <p className="text-sm text-brick">{msg}</p>}
            </form>
          ) : (
            <p className="rounded-xl bg-cream p-3 text-sm text-muted">Shop accounts (Better Auth on the Amplify backend) switch on automatically once this app is deployed with <code>aws amplifygen3 deploy</code>. Until then, use the demo.</p>
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
}
