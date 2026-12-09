"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { displayNameSchema } from "@/lib/validation/meeting";

export type ProfileActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function updateProfileAction(
  _previous: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const user = await getCurrentUser();
  if (!user.id) {
    redirect("/login?next=/account");
  }

  const parsed = displayNameSchema.safeParse(formData.get("displayName"));
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Enter a valid display name.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      status: "error",
      message: "Authentication is not configured on this server.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    data: { full_name: parsed.data },
  });

  if (error) {
    console.error("[account] Profile update failed:", error.code);
    return {
      status: "error",
      message: "We couldn't save your details. Please try again.",
    };
  }

  revalidatePath("/account");
  revalidatePath("/");

  return {
    status: "success",
    message: "Display name updated.",
  };
}

export async function logoutAction() {
  const supabase = await createServerSupabaseClient();

  if (supabase) {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error("[auth] Sign out failed:", error.code);
        // Best effort: clear the local session even if the Auth server is
        // unreachable, so the browser does not keep a stale cookie.
        try {
          await supabase.auth.signOut({ scope: "local" });
        } catch {
          // Redirect anyway; the proxy will re-check the session.
        }
      }
    } catch (error) {
      console.error(
        "[auth] Sign out failed:",
        error instanceof Error ? error.name : "unknown",
      );
    }
  }

  redirect("/");
}
