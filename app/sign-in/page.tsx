"use client";

import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { AuthForm } from "@/components/AuthForm";
import { useAuth } from "@/components/AuthProvider";

export default function SignInPage() {
  const router = useRouter();
  const { refreshAuth } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <AppHeader showTagline={false} />
      <main className="flex-1 flex items-start justify-center px-4 pt-10 pb-16">
        <AuthForm
          onSuccess={async () => {
            await refreshAuth();
            router.push("/");
          }}
        />
      </main>
    </div>
  );
}
