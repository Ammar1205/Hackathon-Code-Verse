"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Inbox, Search } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import {
  BUSINESS_TYPE_LABELS,
  type AccessRequestStatus,
  type BusinessType,
} from "@/types";
import { formatDate } from "@/lib/utils";

interface AccessRequestRow {
  id: string;
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  businessType: BusinessType;
  branchCount: number;
  interestedModules: string[];
  notes: string;
  status: AccessRequestStatus;
  createdAt: string;
}

export default function SuperAdminAccessRequestsPage() {
  const [requests, setRequests] = useState<AccessRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/access-requests?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load access requests");
      setRequests(json.requests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load requests");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadRequests, 180);
    return () => clearTimeout(t);
  }, [loadRequests]);

  async function updateStatus(id: string, nextStatus: AccessRequestStatus) {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/access-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update request");
      toast.success(`Request marked as ${nextStatus.toLowerCase()}.`);
      loadRequests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Access Requests"
        description="Review onboarding inquiries submitted from the public Ozorko landing page and provision approved organizations."
      />

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by business name, contact name, or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <div className="sm:col-span-4">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by request status"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              >
                <option value="ALL">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="CONTACTED">Contacted</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadRequests} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-5 w-5" />}
          title="No access requests found"
          description="When prospective businesses request access from the landing page, their inquiries will appear here."
        />
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const provisionParams = new URLSearchParams({
              businessName: req.businessName,
              contactName: req.contactName,
              email: req.email,
              phone: req.phone,
              businessType: req.businessType,
            });
            return (
              <Card key={req.id}>
                <CardContent className="p-5">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="text-base font-bold text-[var(--text-primary)]">
                          {req.businessName}
                        </h3>
                        <StatusBadge status={req.status} />
                        <Badge>
                          {BUSINESS_TYPE_LABELS[req.businessType] || req.businessType}
                        </Badge>
                        <Badge variant="outline">
                          {req.branchCount}{" "}
                          {req.branchCount === 1 ? "branch" : "branches"}
                        </Badge>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Contact:{" "}
                        <span className="font-semibold text-[var(--text-primary)]">
                          {req.contactName}
                        </span>{" "}
                        • {req.email} • {req.phone} • Submitted{" "}
                        {formatDate(req.createdAt, true)}
                      </p>
                      {req.interestedModules.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {req.interestedModules.map((m) => (
                            <Badge key={m} variant="brand">
                              {m.replace(/_/g, " ")}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {req.notes && (
                        <p className="text-xs text-[var(--text-muted)] bg-[var(--bg-canvas)] rounded-xl p-3 border border-[var(--border-subtle)] mt-2">
                          {req.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={req.status}
                        disabled={updatingId === req.id}
                        aria-label={`Change status for ${req.businessName}`}
                        onChange={(e) =>
                          updateStatus(
                            req.id,
                            e.target.value as AccessRequestStatus
                          )
                        }
                        className="h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <option value="PENDING">Pending</option>
                        <option value="CONTACTED">Contacted</option>
                        <option value="APPROVED">Approved</option>
                        <option value="REJECTED">Rejected</option>
                      </select>

                      <Link
                        href={`/super-admin/organizations/new?${provisionParams.toString()}`}
                      >
                        <Button size="sm">
                          Provision Org
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
