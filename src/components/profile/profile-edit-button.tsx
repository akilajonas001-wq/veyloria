"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { ProfileEditModal } from "@/components/profile/profile-edit-modal";

export function ProfileEditButton({
  profile,
}: {
  profile: React.ComponentProps<typeof ProfileEditModal>["profile"];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl border border-violet-300/25 bg-violet-500/10 px-4 py-2.5 text-sm font-semibold text-violet-100 transition hover:-translate-y-0.5 hover:bg-violet-500/20"
      >
        <Pencil size={15} /> Editar perfil
      </button>
      <ProfileEditModal open={open} onClose={() => setOpen(false)} profile={profile} />
    </>
  );
}
