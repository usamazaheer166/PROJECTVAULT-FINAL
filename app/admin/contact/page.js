"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Building2, CheckCircle2, Mail, MailOpen, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { AnalyticsCard, DataTable, PageHeader, StatCard, StatGrid } from "@/components/dashboard/Widgets";
import { FilterDropdown, SearchBar } from "@/components/ui/Controls";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api-client/client";
import { formatDate } from "@/lib/utils";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "new", label: "New" },
  { value: "read", label: "Read" },
  { value: "archived", label: "Archived" },
];

export default function AdminContactInbox() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/contact");
      setMessages(Array.isArray(res.data) ? res.data : []);
      setError(null);
    } catch (e) {
      setError(e?.message || "Could not load contact messages.");
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(() => {
    setLoading(true);
    setError(null);
    load();
  }, [load]);

  useEffect(() => {
    let active = true;
    api.get("/contact")
      .then((res) => { if (active) { setMessages(Array.isArray(res.data) ? res.data : []); setError(null); } })
      .catch((e) => { if (active) setError(e?.message || "Could not load contact messages."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const updateStatus = async (msg, nextStatus) => {
    setBusyId(msg.id);
    try {
      await api.patch(`/contact/${msg.id}`, { status: nextStatus });
      setMessages((list) => list.map((m) => (m.id === msg.id ? { ...m, status: nextStatus } : m)));
      setSelected((cur) => (cur?.id === msg.id ? { ...cur, status: nextStatus } : cur));
      toast.success(`Message marked as ${nextStatus}.`);
    } catch (e) {
      toast.error(e?.message || "Could not update message status.");
    } finally {
      setBusyId(null);
    }
  };

  const openMessage = (msg) => {
    setSelected(msg);
    if (msg.status === "new") {
      updateStatus(msg, "read");
    }
  };

  const counts = useMemo(() => ({
    total: messages.length,
    new: messages.filter((m) => m.status === "new").length,
    read: messages.filter((m) => m.status === "read").length,
    archived: messages.filter((m) => m.status === "archived").length,
  }), [messages]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return messages.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (!q) return true;
      return `${m.full_name} ${m.email} ${m.institution || ""} ${m.subject} ${m.message}`.toLowerCase().includes(q);
    });
  }, [messages, statusFilter, query]);

  if (loading) return <LoadingSkeleton variant="table" />;
  if (error) return <ErrorState title="Could not load contact inbox" description={error} onRetry={refresh} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contact inbox"
        description="Inquiries submitted from the public website contact form. Accessible to administrators only."
        actions={
          <Button variant="secondary" onClick={refresh}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
          </Button>
        }
      />

      <StatGrid>
        <StatCard label="Total inquiries" value={counts.total} icon={Mail} hint="All recorded messages" />
        <StatCard label="New / unread" value={counts.new} icon={MailOpen} hint="Awaiting admin review" />
        <StatCard label="Reviewed" value={counts.read} icon={CheckCircle2} hint="Marked as read" />
        <StatCard label="Archived" value={counts.archived} icon={Archive} hint="Completed inquiries" />
      </StatGrid>

      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchBar value={query} onChange={setQuery} placeholder="Search sender, institution, subject, or body" className="flex-1" label="Search contact messages" />
        <FilterDropdown label="Status" value={statusFilter} onChange={setStatusFilter} options={STATUS_OPTIONS} className="sm:w-52" />
      </div>

      <AnalyticsCard title={`${rows.length} message${rows.length === 1 ? "" : "s"}`}>
        <DataTable
          caption="Contact messages"
          rows={rows}
          empty={<EmptyState icon={Mail} title="No contact messages" description="Messages submitted on the public Contact page will appear here." />}
          columns={[
            {
              key: "sender",
              header: "Sender",
              render: (m) => (
                <button type="button" onClick={() => openMessage(m)} className="text-left hover:text-aqua cursor-pointer">
                  <p className="font-semibold">{m.full_name}</p>
                  <p className="text-xs text-mist">{m.email}</p>
                </button>
              ),
            },
            {
              key: "subject",
              header: "Subject",
              render: (m) => (
                <button type="button" onClick={() => openMessage(m)} className="max-w-sm text-left hover:text-aqua cursor-pointer">
                  <p className="line-clamp-1 font-medium">{m.subject}</p>
                  {m.institution && <p className="mt-0.5 flex items-center gap-1 text-xs text-mist"><Building2 className="h-3 w-3" aria-hidden="true" />{m.institution}</p>}
                </button>
              ),
            },
            { key: "date", header: "Received", hideOnMobile: true, render: (m) => <span className="whitespace-nowrap text-mist">{formatDate(m.created_at)}</span> },
            { key: "status", header: "Status", render: (m) => <StatusBadge status={m.status} /> },
            {
              key: "actions",
              header: "",
              className: "text-right",
              render: (m) => (
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => openMessage(m)}>View</Button>
                  {m.status !== "archived" ? (
                    <Button size="sm" variant="ghost" disabled={busyId === m.id} onClick={() => updateStatus(m, "archived")}>Archive</Button>
                  ) : (
                    <Button size="sm" variant="ghost" disabled={busyId === m.id} onClick={() => updateStatus(m, "read")}>Restore</Button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </AnalyticsCard>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.subject || "Message details"}
        description={selected ? `From ${selected.full_name} · ${formatDate(selected.created_at)}` : undefined}
        size="lg"
        footer={
          selected && (
            <div className="flex flex-wrap gap-2">
              {selected.status !== "new" && (
                <Button variant="ghost" disabled={busyId === selected.id} onClick={() => updateStatus(selected, "new")}>
                  Mark unread
                </Button>
              )}
              {selected.status !== "read" && (
                <Button variant="secondary" disabled={busyId === selected.id} onClick={() => updateStatus(selected, "read")}>
                  Mark read
                </Button>
              )}
              {selected.status !== "archived" && (
                <Button disabled={busyId === selected.id} onClick={() => updateStatus(selected, "archived")}>
                  <Archive className="h-4 w-4" aria-hidden="true" /> Archive
                </Button>
              )}
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-deep/50 p-4">
              <div>
                <p className="text-sm font-semibold">{selected.full_name}</p>
                <p className="text-xs text-glow">{selected.email}</p>
                {selected.institution && <p className="mt-1 text-xs text-mist">{selected.institution}</p>}
              </div>
              <StatusBadge status={selected.status} />
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-mist">Message</p>
              <div className="whitespace-pre-wrap rounded-2xl border border-line bg-deep/40 p-4 text-sm leading-relaxed text-frost/95">
                {selected.message}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
