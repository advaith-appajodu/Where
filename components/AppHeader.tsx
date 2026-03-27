"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";

interface AppHeaderProps {
  onResetHome?: () => void;
  showTagline?: boolean;
}

export function AppHeader({ onResetHome, showTagline = true }: AppHeaderProps) {
  const { authUser, setAuthUser } = useAuth();
  const pathname = usePathname();

  const handleBrandClick = (e: React.MouseEvent) => {
    if (pathname === "/" && onResetHome) {
      e.preventDefault();
      onResetHome();
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    setAuthUser(null);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/90 via-white/90 to-sky-50/90 backdrop-blur-md">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3.5">
        <div className="flex items-start justify-between gap-4 flex-wrap rounded-2xl border border-indigo-100/80 bg-white/75 px-4 py-2.5 shadow-sm shadow-indigo-900/5">
          <Link href="/" onClick={handleBrandClick} className="group no-underline">
            <span className="block text-2xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-600 via-sky-500 to-indigo-500 bg-clip-text text-transparent leading-tight">
              Where?
            </span>
            {showTagline && (
              <p className="mt-0.5 text-sm text-gray-500 font-medium max-w-xs leading-snug">
                Decide in under 10 seconds — ranked picks + map.
              </p>
            )}
          </Link>
          <div className="flex items-center gap-2.5 text-sm flex-wrap justify-end">
            <Link
              href="/schedule"
              className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:border-gray-400 no-underline transition-colors"
            >
              Schedule
            </Link>
            {authUser ? (
              <>
                <Link
                  href="/friends"
                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:border-gray-400 no-underline transition-colors"
                >
                  Friends
                </Link>
                <span className="text-slate-700 font-bold">@{authUser.username}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:border-gray-400 transition-colors cursor-pointer"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/sign-in"
                className="rounded-lg border border-gray-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-gray-700 hover:border-gray-400 no-underline transition-colors"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
