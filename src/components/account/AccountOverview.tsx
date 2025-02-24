"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, Circle, KeyRound, LifeBuoy, MessageSquare, Plus, Target, UploadCloud } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { api } from "@/lib/api/client";
import { activityLabel } from "@/lib/activity";
import { LIMIT_LABEL, LimitKey } from "@/lib/plans";
import { Card, Meter, formatDateTime } from "@/components/ui/kit";

interface Overview {
  plan: { key: string; name: string; limits: Record<LimitKey, number | null> };
  usage: Record<LimitKey, number>;
  checklist: Array<{ key: string; title: string; description: string; done: boolean; href: string }>;
  unreadNotifications: number;
  openConversations: number;
  activity: Array<{ id: string; action: string; detail: string | null; createdAt: string }>;
}

const ACTIONS = [
  { href: "/settings#accounts", label: "Add an account", icon: Plus },
  { href: "/imports", label: "Import a CSV", icon: UploadCloud },
  { href: "/budgets", label: "Create a budget", icon: Target },
  { href: "/security#api-keys", label: "Create an API key", icon: KeyRound },
  { href: "/help", label: "Get help", icon: LifeBuoy },
];

/** Dashboard additions from the account flow: quick actions, launch checklist, plan usage and recent activity. */
export function AccountOverview() {
  const { user } = useAuth();
  const [data, setData] = useState<Overview | null>(null);
  useEffect(() => { api<Overview>("/api/v1/account/overview").then(setData).catch(() => undefined); }, []);
  if (!data) return null;

  const remaining = data.checklist.filter((i) => !i.done);
  return (
    <div className="space-y-6" data-testid="account-overview">
      {user?.householdName && <p className="text-sm text-slate-500">{user.householdName}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/notifications" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300"><Bell className="h-4 w-4 text-slate-400" /><p className="mt-2 text-2xl font-bold text-slate-900">{data.unreadNotifications}</p><p className="text-xs text-slate-500">Unread notifications</p></Link>
        <Link href="/messages" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300"><MessageSquare className="h-4 w-4 text-slate-400" /><p className="mt-2 text-2xl font-bold text-slate-900">{data.openConversations}</p><p className="text-xs text-slate-500">Open conversations</p></Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Accounts</p><p className="mt-2 text-2xl font-bold text-slate-900">{data.usage.accounts}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Budgets</p><p className="mt-2 text-2xl font-bold text-slate-900">{data.usage.budgets}</p></div>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Quick actions">
        {ACTIONS.map(({ href, label, icon: Icon }) => (
          <Link key={label} href={href} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"><Icon className="h-3.5 w-3.5 text-indigo-600" />{label}</Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {remaining.length > 0 && (
          <Card title="Get started" description={`${data.checklist.length - remaining.length} of ${data.checklist.length} done`}>
            <ul className="space-y-3">
              {data.checklist.map((i) => (
                <li key={i.key} className="flex items-start gap-2.5 text-sm">
                  {i.done ? <Check className="mt-0.5 h-4 w-4 text-emerald-600" /> : <Circle className="mt-0.5 h-4 w-4 text-slate-300" />}
                  {i.done ? <span className="text-slate-400 line-through">{i.title}</span> : <Link href={i.href} className="font-medium text-slate-900 hover:text-indigo-600">{i.title}</Link>}
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card title={`${data.plan.name} plan usage`} description="Limits reset monthly where noted.">
          <div className="space-y-3">
            {(Object.keys(LIMIT_LABEL) as LimitKey[]).map((k) => <Meter key={k} label={LIMIT_LABEL[k]} used={data.usage[k]} max={data.plan.limits[k]} />)}
          </div>
          <Link href="/billing" className="mt-4 inline-block text-xs font-semibold text-indigo-600 hover:underline">Manage plan</Link>
        </Card>
        <Card title="Recent activity">
          {data.activity.length === 0 ? <p className="text-sm text-slate-500">Nothing yet.</p> : (
            <ul className="space-y-2.5">
              {data.activity.map((a) => <li key={a.id} className="text-sm text-slate-700">{activityLabel(a.action)}<span className="block text-xs text-slate-400">{formatDateTime(a.createdAt)}</span></li>)}
            </ul>
          )}
          <Link href="/profile" className="mt-3 inline-block text-xs font-semibold text-indigo-600 hover:underline">All activity</Link>
        </Card>
      </div>
    </div>
  );
}
