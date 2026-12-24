"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/states";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { PasswordChangeCard } from "@/components/ui/password-change-card";

export default function SuperAdminSettingsPage() {
  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Platform Admin Settings"
        description="Manage your appearance preference and Super Admin account security."
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Choose Light, Dark, or follow your operating system theme. Saved locally for your browser.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ThemeToggle />
        </CardContent>
      </Card>

      <PasswordChangeCard />
    </div>
  );
}
