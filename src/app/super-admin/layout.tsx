import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/tenant";
import { SuperAdminShell } from "@/components/layout/super-admin-shell";

export const dynamic = "force-dynamic";

export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "SUPER_ADMIN") {
    redirect("/workspace");
  }

  return <SuperAdminShell user={user}>{children}</SuperAdminShell>;
}
