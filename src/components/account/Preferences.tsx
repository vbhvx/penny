"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api/client";
import { Button, Card, Field, Notice, inputClass, useAsync } from "@/components/ui/kit";

const LANGUAGES = [["en-US", "English (US)"], ["en-GB", "English (UK)"], ["de-DE", "Deutsch"], ["fr-FR", "Francais"], ["es-ES", "Espanol"], ["hi-IN", "Hindi"], ["ja-JP", "Japanese"]];
const REGIONS = ["United States", "Canada", "United Kingdom", "European Union", "India", "Australia", "Japan", "Other"];
const ZONES = ["UTC", "America/New_York", "America/Chicago", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];

interface Prefs { budgetAlerts: boolean; recurringBillsAlerts: boolean; largeExpenseAlerts: boolean; largeExpenseThreshold: number }

/** Language, time zone, theme, household and notification choices. Saved to the account, not the browser. */
export function Preferences() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const { busy, error, run } = useAsync();
  const [locale, setLocale] = useState("en-US");
  const [timezone, setTimezone] = useState("UTC");
  const [theme, setTheme] = useState("system");
  const [household, setHousehold] = useState("");
  const [region, setRegion] = useState("United States");
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  useEffect(() => {
    if (!user) return;
    setLocale(user.locale || "en-US");
    setTimezone(user.timezone || "UTC");
    setTheme(user.theme || "system");
    setHousehold(user.householdName ?? "");
    setRegion(user.region ?? "United States");
  }, [user]);
  useEffect(() => {
    if (user && !user.isDemo) api<{ preferences: Prefs }>("/api/v1/account/preferences").then((d) => setPrefs(d.preferences)).catch(() => undefined);
  }, [user]);

  if (!user) return null;
  const zones = ZONES.includes(timezone) ? ZONES : [timezone, ...ZONES];

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await updateProfile({ locale, timezone, theme: theme as "system" | "light" | "dark", householdName: household.trim(), region });
      if (prefs) await api("/api/v1/account/preferences", { method: "PATCH", body: prefs });
      toast.success("Preferences saved.");
    });
  };

  return (
    <Card title="Preferences" description="Language, time zone, household and which alerts you receive.">
      <form onSubmit={save} className="space-y-4">
        {error && <Notice kind="error">{error}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Language"><select value={locale} onChange={(e) => setLocale(e.target.value)} className={inputClass}>{LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Time zone"><select value={timezone} onChange={(e) => setTimezone(e.target.value)} className={inputClass}>{zones.map((z) => <option key={z}>{z}</option>)}</select></Field>
          <Field label="Theme"><select value={theme} onChange={(e) => setTheme(e.target.value)} className={inputClass}><option value="system">Match my device</option><option value="light">Light</option><option value="dark">Dark</option></select></Field>
          <Field label="Region"><select value={region} onChange={(e) => setRegion(e.target.value)} className={inputClass}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <div className="sm:col-span-2"><Field label="Household name"><input value={household} onChange={(e) => setHousehold(e.target.value)} maxLength={100} className={inputClass} /></Field></div>
        </div>
        {prefs && (
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-700">Notifications</legend>
            {([["budgetAlerts", "Budgets close to their limit"], ["recurringBillsAlerts", "Upcoming recurring bills"], ["largeExpenseAlerts", "Unusually large expenses"]] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={prefs[k]} onChange={(e) => setPrefs({ ...prefs, [k]: e.target.checked })} className="h-4 w-4 rounded border-slate-300" /> {label}</label>
            ))}
          </fieldset>
        )}
        <Button type="submit" busy={busy} disabled={user.isDemo}>Save preferences</Button>
      </form>
    </Card>
  );
}
