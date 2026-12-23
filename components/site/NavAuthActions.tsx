"use client";

import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { MobileMenu } from "@/components/site/MobileMenu";

/**
 * PF-11: the only session-dependent part of the marketing header, as a
 * client island. Reading the session on the server made every marketing
 * page dynamic; with this island they prerender as static HTML.
 *
 * While the session check is in flight the signed-out actions render —
 * most marketing visitors are signed out, so they never see a swap.
 */
export function NavAuthActions() {
  const { data: session } = authClient.useSession();
  const signedIn = Boolean(session);

  return (
    <div className="flex items-center gap-2">
      {signedIn ? (
        <Button asChild size="sm">
          <Link href="/dashboard">
            <LayoutDashboard className="h-4 w-4" aria-hidden />
            Dashboard
          </Link>
        </Button>
      ) : (
        <>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/login">Log In</Link>
          </Button>
          <Button asChild size="sm">
            {/* Below 360px the full label pushes the menu button off-screen
                (6px sideways scroll at 320px), so "Your" drops out there. */}
            <Link href="/signup">
              Get<span className="max-[359px]:hidden"> Your</span> Free QR
            </Link>
          </Button>
        </>
      )}

      <MobileMenu signedIn={signedIn} />
    </div>
  );
}
