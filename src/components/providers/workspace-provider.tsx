"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTheme } from "@/components/providers/theme-provider";
import type {
  BrandingPalette,
  ModuleActionPermissions,
  ModuleId,
  OrderType,
  SessionUser,
} from "@/types";

export interface WorkspaceBranchOption {
  id: string;
  name: string;
  code: string;
  isDefault: boolean;
  status: string;
}

export interface WorkspaceOrgOption {
  id: string;
  name: string;
  slug: string;
  status: string;
  businessType: string;
}

export interface WorkspaceOrganizationInfo {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string | null;
  currency: string;
  timezone: string;
  status: string;
  isDemo: boolean;
  allowedOrderTypes: OrderType[];
}

export interface WorkspaceInitialData {
  user: SessionUser;
  organization: WorkspaceOrganizationInfo;
  branding: BrandingPalette;
  orgEnabledModules: ModuleId[];
  effectiveModules: ModuleId[];
  modulePermissions: Partial<Record<ModuleId, ModuleActionPermissions>>;
  isSuperAdminInspecting: boolean;
  branches: WorkspaceBranchOption[];
  availableOrganizations: WorkspaceOrgOption[];
}

interface WorkspaceContextValue extends WorkspaceInitialData {
  selectedBranchId: string; // "ALL" or branch id
  setSelectedBranchId: (branchId: string) => void;
  selectedBranch: WorkspaceBranchOption | null;
  updateBrandingLocally: (branding: BrandingPalette) => void;
  refreshContext: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  initialData,
  children,
}: {
  initialData: WorkspaceInitialData;
  children: React.ReactNode;
}) {
  const { setBranding } = useTheme();
  const [data, setData] = useState<WorkspaceInitialData>(initialData);
  const [selectedBranchId, setSelectedBranchIdState] = useState<string>(() => {
    if (
      initialData.user.role === "TEAM_MEMBER" &&
      initialData.branches.length > 0
    ) {
      return initialData.branches[0].id;
    }
    return "ALL";
  });

  // Sync when server props change (e.g. Super Admin switches org)
  useEffect(() => {
    setData(initialData);
    if (
      initialData.user.role === "TEAM_MEMBER" &&
      initialData.branches.length > 0
    ) {
      setSelectedBranchIdState(initialData.branches[0].id);
    } else {
      setSelectedBranchIdState("ALL");
    }
  }, [initialData]);

  // Apply organization branding into root CSS variables
  useEffect(() => {
    setBranding(data.branding);
    return () => {
      setBranding(null);
    };
  }, [data.branding, setBranding]);

  const setSelectedBranchId = useCallback((branchId: string) => {
    setSelectedBranchIdState(branchId);
    try {
      window.localStorage.setItem(
        `ozorko_branch_${data.organization.id}`,
        branchId
      );
    } catch {
      // ignore storage errors
    }
  }, [data.organization.id]);

  // Restore saved branch choice for this organization
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(
        `ozorko_branch_${data.organization.id}`
      );
      if (
        saved &&
        (saved === "ALL" || data.branches.some((b) => b.id === saved))
      ) {
        if (data.user.role === "TEAM_MEMBER" && saved === "ALL" && data.branches.length > 0) {
          return;
        }
        setSelectedBranchIdState(saved);
      }
    } catch {
      // ignore
    }
  }, [data.organization.id, data.branches, data.user.role]);

  const updateBrandingLocally = useCallback((branding: BrandingPalette) => {
    setData((prev) => ({
      ...prev,
      branding,
      organization: {
        ...prev.organization,
        logoUrl: branding.logoUrl,
      },
    }));
  }, []);

  const refreshContext = useCallback(async () => {
    const res = await fetch("/api/workspace/context");
    if (!res.ok) return;
    const fresh = await res.json();
    setData(fresh);
  }, []);

  const selectedBranch = useMemo(
    () => data.branches.find((b) => b.id === selectedBranchId) ?? null,
    [data.branches, selectedBranchId]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...data,
      selectedBranchId,
      setSelectedBranchId,
      selectedBranch,
      updateBrandingLocally,
      refreshContext,
    }),
    [
      data,
      selectedBranchId,
      setSelectedBranchId,
      selectedBranch,
      updateBrandingLocally,
      refreshContext,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return ctx;
}
