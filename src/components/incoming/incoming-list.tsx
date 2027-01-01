"use client";

import { Inbox, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { IncomingStatusBadge } from "@/components/ui/badges";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Options, Select } from "@/components/ui/field";
import { FilterBar, PageHeader, SearchInput } from "@/components/ui/page";
import { DataTable, type Column } from "@/components/ui/table";
import { useUrlFilters } from "@/lib/client/hooks";
import { INCOMING_STATUS_LABELS, INCOMING_STATUSES, REQUEST_SOURCES, SOURCE_LABELS } from "@/lib/domain/constants";
import { formatRelative, plural } from "@/lib/domain/format";
import { canReviewIncoming, canSubmitIncoming } from "@/lib/domain/permissions";
import type { IncomingRequest } from "@/lib/domain/types";

export function IncomingList() {
  const actor = useActor();
  const router = useRouter();
  const { incoming, loading } = useData();
  const { values, set, clear, active } = useUrlFilters(["q", "status", "source"]);
  const reviewer = canReviewIncoming(actor);

  // Reviewers start with what needs them. Everyone else sees all they submitted.
  const status = values.status || (reviewer ? "PENDING" : "ALL");
  const term = values.q.trim().toLowerCase();
  const shown = incoming.filter(
    (i) =>
      (status === "ALL" || i.status === status) &&
      (!values.source || i.source === values.source) &&
      (!term || [i.requesterName, i.projectName, i.notes, ...i.items.map((x) => x.title)].join(" ").toLowerCase().includes(term)),
  );
  const create = canSubmitIncoming(actor) && (
    <ButtonLink href="/incoming/new" variant="primary">
      <Plus /> {reviewer ? "Record a request" : "Submit a request"}
    </ButtonLink>
  );
  const columns: Column<IncomingRequest>[] = [
    {
      key: "title",
      header: "Request",
      cell: (i) => (
        <Link href={`/incoming/${i.id}`} className="block min-w-48 font-medium hover:underline">
          {i.email?.subject ?? i.meeting?.name ?? i.items[0]?.title}
          {i.items.length > 1 && <span className="ml-2 text-xs font-normal text-muted">{plural(i.items.length, "change")}</span>}
        </Link>
      ),
    },
    { key: "source", header: "Source", cell: (i) => <span className="text-muted">{SOURCE_LABELS[i.source]}</span> },
    { key: "requester", header: "Requester", className: "max-md:hidden", cell: (i) => <span className="block max-w-40 truncate">{i.requesterName}</span> },
    {
      key: "project",
      header: "Project",
      className: "max-md:hidden",
      cell: (i) => <span className="block max-w-44 truncate text-muted">{i.projectName || "Not set"}</span>,
    },
    { key: "status", header: "Status", cell: (i) => <IncomingStatusBadge status={i.status} /> },
    {
      key: "received",
      header: "Received",
      align: "right",
      className: "max-sm:hidden whitespace-nowrap",
      cell: (i) => <span className="text-muted">{formatRelative(i.email?.receivedAt ?? i.createdAt)}</span>,
    },
  ];
  return (
    <>
      <PageHeader
        title="Incoming requests"
        meta={reviewer ? "Review what came in, then turn it into change requests." : "What you’ve submitted, and what happened to it."}
        actions={create}
      />
      <FilterBar>
        <SearchInput label="Search incoming" value={values.q} onChange={(v) => set("q", v)} />
        <Select aria-label="Status" value={status} onChange={(e) => set("status", e.target.value)} className="w-36">
          <option value="ALL">Any status</option>
          <Options values={INCOMING_STATUSES} labels={INCOMING_STATUS_LABELS} />
        </Select>
        <Select aria-label="Source" value={values.source} onChange={(e) => set("source", e.target.value)} className="w-32">
          <option value="">Any source</option>
          <Options values={REQUEST_SOURCES} labels={SOURCE_LABELS} />
        </Select>
        {active && (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        )}
      </FilterBar>
      <DataTable
        key={JSON.stringify(values)}
        caption="Incoming requests"
        columns={columns}
        rows={shown}
        rowKey={(i) => i.id}
        loading={loading}
        pageSize={25}
        onRowClick={(i) => router.push(`/incoming/${i.id}`)}
        empty={
          <EmptyState
            icon={Inbox}
            title={term || values.source ? "Nothing matches these filters" : status === "PENDING" ? "Nothing to review" : "No incoming requests"}
            description={
              reviewer
                ? "Emails, calls, meetings and messages land here before they become change requests."
                : "Tell the team what should change on a website."
            }
            action={create}
          />
        }
      />
    </>
  );
}
