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
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3.5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <Link href="/" onClick={handleBrandClick} className="group no-underline">
            <span className="block text-2xl font-extrabold tracking-tight bg-gradient-to-r from-rose-500 via-pink-500 to-rose-600 bg-clip-text text-transparent leading-tight">
              Where?
            </span>
            {showTagline && (
              <p className="mt-0.5 text-sm text-gray-500 font-medium max-w-xs leading-snug">
                Decide in under 10 seconds — ranked picks + map.
              </p>
            )}
          </Link>
          <div className="flex items-center gap-2.5 text-sm flex-wrap justify-end">
            {authUser ? (
              <>
                <Link
                  href="/friends"
                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:border-gray-400 no-underline transition-colors"
                >
                  Friends
                </Link>
                <span className="text-gray-500 font-medium">@{authUser.username}</span>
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
