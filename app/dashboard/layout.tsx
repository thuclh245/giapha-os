import Khung from "@/components/khung/Khung";

import DashboardHeader from "@/components/DashboardHeader";
import Footer from "@/components/Footer";

import { UserProvider } from "@/components/UserProvider";
import { getProfile, getUser } from "@/utils/supabase/queries";

import React from "react";

export const metadata = { robots: { index: false, follow: false } };
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getUser();

  const profile = await getProfile();
  return (
    <UserProvider user={user} profile={profile}>
      <Khung
        dau={<DashboardHeader />}
        cuoi={<Footer className="cuoi mt-auto" showDisclaimer />}
      >
        {children}
      </Khung>
    </UserProvider>
  );
}
