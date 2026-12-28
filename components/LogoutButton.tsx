"use client";

import { createClient } from "@/utils/supabase/client";
import { LogOut } from "lucide-react";
import { useState } from "react";

export default function LogoutButton() {
  const [failed, setFailed] = useState(false);
  const supabase = createClient();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setFailed(false);
    setIsLoggingOut(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      window.location.replace("/login");
    } catch {
      setFailed(true);
      setIsLoggingOut(false);
    }
  };

  return (
    <>
      <button onClick={handleLogout} disabled={isLoggingOut} className="nut">
        <LogOut className="size-4" />
        {isLoggingOut ? "Đang đăng xuất…" : "Đăng xuất"}
      </button>
      {failed && <p className="loi" role="alert">Đăng xuất thất bại. Hãy thử lại.</p>}
    </>
  );
}
