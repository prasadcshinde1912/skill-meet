"use client";

import * as React from "react";
import { useActionState } from "react";
import { Save } from "lucide-react";
import {
  updateProfileAction,
  type ProfileActionState,
} from "@/app/auth/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel, Input } from "@/components/ui/input";

const INITIAL_STATE: ProfileActionState = {
  status: "idle",
  message: "",
};

export function AccountProfileForm({
  initialDisplayName,
}: {
  initialDisplayName: string;
}) {
  const [state, formAction, pending] = useActionState<
    ProfileActionState,
    FormData
  >(updateProfileAction, INITIAL_STATE);

  return (
    <form action={formAction} className="mt-4 space-y-4">
      <div>
        <FieldLabel htmlFor="account-display-name">Display name</FieldLabel>
        <Input
          id="account-display-name"
          name="displayName"
          defaultValue={initialDisplayName}
          placeholder="How others should see you"
          autoComplete="name"
          maxLength={40}
          disabled={pending}
        />
        <FieldHint>
          Used to prefill your name when you create or join a meeting. You can
          still change it per meeting.
        </FieldHint>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" loading={pending} disabled={pending}>
          <Save className="size-4" aria-hidden="true" />
          {pending ? "Saving" : "Save changes"}
        </Button>
      </div>

      {state.status !== "idle" ? (
        <Alert tone={state.status === "success" ? "success" : "error"}>
          {state.message}
        </Alert>
      ) : null}
    </form>
  );
}
