"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Circle, Sparkles } from "lucide-react";
import { AuthProvider, useAuth } from "@/components/auth/AuthContext";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api/client";
import { Button, Field, Notice, inputClass, useAsync } from "@/components/ui/kit";

const CURRENCIES = ["USD", "EUR", "GBP", "INR", "CAD", "AUD", "JPY"];
const REGIONS = ["United States", "Canada", "United Kingdom", "European Union", "India", "Australia", "Japan", "Other"];
const STEPS = ["Profile", "Preferences", "Initial setup", "Launch checklist"];

interface Item { key: string; title: string; description: string; done: boolean }

function OnboardingContent() {
  const toast = useToast();
  const { user, isLoading, updateProfile } = useAuth();
  const { busy, error, run } = useAsync();

  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [occupation, setOccupation] = useState("");
  const [theme, setTheme] = useState<"system" | "light" | "dark">("system");
  const [alerts, setAlerts] = useState({ budgetAlerts: true, recurringBillsAlerts: true, largeExpenseAlerts: true });
  const [household, setHousehold] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [region, setRegion] = useState("United States");
  const [items, setItems] = useState<Item[]>([]);
  const [resent, setResent] = useState(false);

  // Resume where the user left off; the server is the source of truth for how far they got.
  useEffect(() => {
    if (!user || ready) return;
    setName(user.name);
    setOccupation(user.occupation ?? "");
    setTheme((user.theme as typeof theme) || "system");
    setHousehold(user.householdName ?? "");
    setCurrency(user.defaultCurrency || "USD");
    setRegion(user.region ?? "United States");
    setStep(Math.min(user.onboardingStep ?? 0, 3));
    setReady(true);
  }, [user, ready]);

  useEffect(() => {
    if (step === 3 && ready) api<{ checklist: Item[] }>("/api/v1/account/overview?only=checklist").then((d) => setItems(d.checklist)).catch(() => undefined);
  }, [step, ready]);

  if (isLoading || !user || !ready) return <div className="flex h-screen items-center justify-center text-slate-400">Loading...</div>;

  const advance = (done: number, save: () => Promise<unknown>) =>
    run(async () => {
      await save();
      await updateProfile({ onboardingStep: Math.max(done, user.onboardingStep ?? 0) });
      setStep(done);
    });

  const saveProfile = () => advance(1, () => updateProfile({ name: name.trim() || user.name, occupation: occupation.trim() }));
  const savePrefs = () =>
    advance(2, async () => {
      await updateProfile({ theme });
      await api("/api/v1/account/preferences", { method: "PATCH", body: alerts });
    });
  const saveSetup = () => advance(3, () => updateProfile({ householdName: household.trim(), defaultCurrency: currency, region }));

  const finish = () =>
    run(async () => {
      await updateProfile({ onboarded: true });
      toast.success("Your workspace is ready.");
      window.location.assign("/dashboard");
    });

  const resend = async () => {
    await run(() => api("/api/v1/auth/resend-verification", { body: {} }));
    setResent(true);
  };

  const Next = ({ onClick, label }: { onClick: () => void; label: string }) => (
    <Button onClick={onClick} busy={busy}>{label} <ArrowRight className="h-3.5 w-3.5" /></Button>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-lg space-y-6">
        <ol className="flex flex-wrap items-center justify-center gap-2" aria-label="Setup progress">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-2 text-xs font-semibold" aria-current={i === step ? "step" : undefined}>
              <span className={`flex h-6 w-6 items-center justify-center rounded-full border ${i < step ? "border-slate-900 bg-slate-900 text-white" : i === step ? "border-slate-900 text-slate-900" : "border-slate-300 text-slate-400"}`}>
                {i < step ? <Check className="h-3 w-3" /> : i + 1}
              </span>
              <span className={i === step ? "text-slate-900" : "text-slate-400"}>{label}</span>
              {i < STEPS.length - 1 && <span className="hidden h-px w-4 bg-slate-300 sm:block" />}
            </li>
          ))}
        </ol>

        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          {error && <Notice kind="error">{error}</Notice>}

          {step === 0 && (
            <>
              <div className="space-y-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white"><Sparkles className="h-5 w-5" /></div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome to Penny</h1>
                <p className="text-sm text-slate-500">Tell us who you are. This only shapes your own workspace.</p>
              </div>
              <Field label="Your name"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={inputClass} /></Field>
              <Field label="What do you do? (optional)" hint="For example: designer, nurse, freelancer."><input value={occupation} onChange={(e) => setOccupation(e.target.value)} maxLength={100} className={inputClass} /></Field>
              <div className="flex justify-end"><Next onClick={saveProfile} label="Continue" /></div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Preferences</h1>
                <p className="text-sm text-slate-500">Pick a theme and which alerts you want. Change them any time in Settings.</p>
              </div>
              <Field label="Theme">
                <select value={theme} onChange={(e) => setTheme(e.target.value as typeof theme)} className={inputClass}>
                  <option value="system">Match my device</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </Field>
              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-slate-700">Email me about</legend>
                {([["budgetAlerts", "Budgets close to their limit"], ["recurringBillsAlerts", "Upcoming recurring bills"], ["largeExpenseAlerts", "Unusually large expenses"]] as const).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={alerts[k]} onChange={(e) => setAlerts({ ...alerts, [k]: e.target.checked })} className="h-4 w-4 rounded border-slate-300" /> {label}
                  </label>
                ))}
              </fieldset>
              <div className="flex items-center justify-between">
                <Button variant="secondary" onClick={() => setStep(0)}><ArrowLeft className="h-3.5 w-3.5" /> Back</Button>
                <Next onClick={savePrefs} label="Continue" />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Initial setup</h1>
                <p className="text-sm text-slate-500">Your household, base currency and region. Reports convert everything to the base currency.</p>
              </div>
              <Field label="Household name" hint="Shown on your dashboard, for example: The Rivera household."><input value={household} onChange={(e) => setHousehold(e.target.value)} maxLength={100} placeholder={`${user.name.split(" ")[0]}'s household`} className={inputClass} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Base currency"><select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
                <Field label="Region"><select value={region} onChange={(e) => setRegion(e.target.value)} className={inputClass}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
              </div>
              <div className="flex items-center justify-between">
                <Button variant="secondary" onClick={() => setStep(1)}><ArrowLeft className="h-3.5 w-3.5" /> Back</Button>
                <Next onClick={saveSetup} label="Continue" />
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Launch checklist</h1>
                <p className="text-sm text-slate-500">Your first steps in Penny. They stay on your dashboard until they are done.</p>
              </div>
              <ul className="space-y-3">
                {items.map((it) => (
                  <li key={it.key} className="flex items-start gap-3">
                    {it.done ? <Check className="mt-0.5 h-4 w-4 text-emerald-600" /> : <Circle className="mt-0.5 h-4 w-4 text-slate-300" />}
                    <div className="flex-1">
                      <p className={`text-sm font-medium ${it.done ? "text-slate-400 line-through" : "text-slate-900"}`}>{it.title}</p>
                      <p className="text-xs text-slate-500">{it.description}</p>
                      {it.key === "verify" && !it.done && (
                        <button type="button" onClick={resend} disabled={resent} className="mt-1 text-xs font-semibold text-indigo-600 hover:underline disabled:text-slate-400">{resent ? "Link sent" : "Resend verification email"}</button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between">
                <Button variant="secondary" onClick={() => setStep(2)}><ArrowLeft className="h-3.5 w-3.5" /> Back</Button>
                <Button onClick={finish} busy={busy}>Finish onboarding <ArrowRight className="h-3.5 w-3.5" /></Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <AuthProvider>
      <OnboardingContent />
    </AuthProvider>
  );
}
