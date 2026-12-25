"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import {
  AdminBackLink,
  AdminPageHeader,
  adminCls,
} from "@/components/admin/admin-ui";
import {
  AdminDataTable,
  type AdminTableColumn,
} from "@/components/admin/admin-data-table";

type WithdrawRow = {
  id: string;
  userEmail: string;
  amountMcb: string;
  destinationG: string;
  network: string;
  status: string;
  txHash: string | null;
  createdAt: string;
};

export default function AdminMcbUtilityWithdrawalsPage() {
  const { t, locale } = useI18n();
  const [rows, setRows] = useState<WithdrawRow[] | null>(null);
  const [status, setStatus] = useState("pending");
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loc = locale === "fr" ? "fr-FR" : "en-US";

  const load = useCallback(async () => {
    setErr(null);
    const q = status === "all" ? "" : `?status=${status}`;
    const res = await fetch(`/api/admin/mcb-utility-withdrawals${q}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(data.message ?? "Error");
      setRows([]);
      return;
    }
    setRows(data.withdrawals as WithdrawRow[]);
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function complete(id: string) {
    const txHash = window.prompt(t("mcb_utx_admin_tx_prompt"));
    if (!txHash?.trim()) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/mcb-utility-withdrawals/${id}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: txHash.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.message ?? "Error");
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function reject(id: string) {
    const reason = window.prompt(t("mcb_utx_admin_reject_prompt"));
    if (!reason?.trim()) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/mcb-utility-withdrawals/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.message ?? "Error");
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  const columns = useMemo((): AdminTableColumn<WithdrawRow>[] => {
    return [
      {
        id: "created",
        header: t("mcb_admin_col_date"),
        cell: (r) => new Date(r.createdAt).toLocaleString(loc),
      },
      {
        id: "user",
        header: t("mcb_admin_col_user"),
        cell: (r) => (
          <span className="font-medium text-[color:var(--fd-text)]">{r.userEmail}</span>
        ),
      },
      {
        id: "amount",
        header: t("mcb_admin_col_amount"),
        cell: (r) => <span className="tabular-nums">{r.amountMcb} McB</span>,
      },
      {
        id: "wallet",
        header: t("mcb_admin_col_wallet"),
        cell: (r) => (
          <span className="font-mono text-[10px] break-all">{r.destinationG}</span>
        ),
      },
      {
        id: "status",
        header: t("mcb_admin_col_status"),
        cell: (r) => (
          <span className={adminCls.roleBadge}>
            {r.network} · {r.status}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: (r) =>
          r.status === "pending" ? (
            <div className="flex flex-col gap-1">
              <p className="max-w-[14rem] font-mono text-[9px] text-[color:var(--fd-muted)]">
                {t("mcb_utx_admin_cli_hint")} {r.id.slice(0, 8)}…
              </p>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void complete(r.id)}
                  className="rounded-lg border border-[color:var(--fd-border)] px-2 py-1 text-[10px] font-bold text-[color:var(--fd-text)] disabled:opacity-50"
                >
                  {t("mcb_utx_admin_complete_manual")}
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void reject(r.id)}
                  className="rounded-lg border border-rose-300 px-2 py-1 text-[10px] font-bold text-rose-800 disabled:opacity-50"
                >
                  {t("mcb_utx_admin_reject")}
                </button>
              </div>
            </div>
          ) : r.txHash ? (
            <span className="font-mono text-[10px] break-all text-[color:var(--fd-muted)]">
              {r.txHash}
            </span>
          ) : null,
      },
    ];
  }, [busyId, loc, t]);

  return (
    <div>
      <AdminPageHeader
        title={t("mcb_utx_admin_title")}
        subtitle={t("mcb_utx_admin_subtitle")}
        action={<AdminBackLink>{t("admin_back")}</AdminBackLink>}
      />

      <p className="mb-4 rounded-xl border border-[color:var(--fd-border)] bg-[color:var(--fd-card)] px-3 py-2 text-xs text-[color:var(--fd-muted)]">
        {t("mcb_utx_admin_ops_note")}
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        {(["pending", "completed", "rejected", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              status === s
                ? "bg-[color:var(--fd-primary)] text-white"
                : "border border-[color:var(--fd-border)] bg-[color:var(--fd-card)] text-[color:var(--fd-text)]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {err ? (
        <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {err}
        </p>
      ) : null}

      <AdminDataTable
        columns={columns}
        rows={rows ?? []}
        rowKey={(r) => r.id}
        emptyMessage={rows === null ? "…" : t("mcb_utx_admin_empty")}
      />
    </div>
  );
}