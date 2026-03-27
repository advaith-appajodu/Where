"use client";

import Link from "next/link";

export default function ScheduleError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 bg-gray-50">
      <p className="text-sm text-gray-700 font-medium">Something went wrong loading Schedule.</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 cursor-pointer"
        >
          Try again
        </button>
        <Link href="/" className="rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-4 py-2 text-sm font-bold text-white no-underline">
          Home
        </Link>
      </div>
    </div>
  );
}
