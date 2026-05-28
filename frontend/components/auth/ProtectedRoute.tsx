"use client";

/**
 * ProtectedRoute — wraps a child component; if not authenticated, redirects
 * to /login?next=<current_path>.
 *
 * Usage:
 *   <ProtectedRoute role="customer">
 *     <MyPage />
 *   </ProtectedRoute>
 *
 * role="admin" also enforces that the authenticated user has the admin role.
 */

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";

interface ProtectedRouteProps {
  children: React.ReactNode;
  role?: "customer" | "admin";
}

export default function ProtectedRoute({
  children,
  role = "customer",
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, customer } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      const next = encodeURIComponent(pathname);
      router.replace(`/login?next=${next}`);
      return;
    }

    if (role === "admin" && customer?.role !== "admin") {
      router.replace("/");
    }
  }, [isAuthenticated, isLoading, customer, role, router, pathname]);

  if (isLoading) {
    return (
      <div
        className="flex items-center justify-center min-h-screen bg-surface"
        data-testid="protected-route-loading"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">
            Authenticating...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (role === "admin" && customer?.role !== "admin") {
    return null;
  }

  return <>{children}</>;
}
