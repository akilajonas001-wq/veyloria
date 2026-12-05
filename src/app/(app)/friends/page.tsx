import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { presenceExpr } from "@/lib/permissions";
import { FriendsView, type FriendEntry, type FriendRequest } from "@/components/friends/friends-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Aliados" };

type UserBase = {
  id: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: string;
};

export default async function FriendsPage() {
  const user = await requireUser();

  const [friends, incoming, outgoing, blocked] = await Promise.all([
    query<UserBase & { friendship_id: string; since: string }>(
      `SELECT u.id, u.username, p.rpg_name, p.avatar_url, p.avatar_framing,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              ${presenceExpr("u", "us")} AS presence,
              fr.id AS friendship_id, COALESCE(fr.responded_at, fr.created_at) AS since
         FROM friendships fr
         JOIN users u ON u.id = CASE WHEN fr.requester_id = $1 THEN fr.addressee_id ELSE fr.requester_id END
         JOIN profiles p ON p.user_id = u.id
         JOIN user_settings us ON us.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE fr.status = 'accepted' AND (fr.requester_id = $1 OR fr.addressee_id = $1)
          AND u.status = 'active'
        ORDER BY u.username ASC`,
      [user.id]
    ),
    query<UserBase & { friendship_id: string; created_at: string }>(
      `SELECT u.id, u.username, p.rpg_name, p.avatar_url, p.avatar_framing,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              ${presenceExpr("u", "us")} AS presence,
              fr.id AS friendship_id, fr.created_at
         FROM friendships fr
         JOIN users u ON u.id = fr.requester_id
         JOIN profiles p ON p.user_id = u.id
         JOIN user_settings us ON us.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE fr.addressee_id = $1 AND fr.status = 'pending' AND u.status = 'active'
        ORDER BY fr.created_at DESC`,
      [user.id]
    ),
    query<UserBase & { friendship_id: string; created_at: string }>(
      `SELECT u.id, u.username, p.rpg_name, p.avatar_url, p.avatar_framing,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              ${presenceExpr("u", "us")} AS presence,
              fr.id AS friendship_id, fr.created_at
         FROM friendships fr
         JOIN users u ON u.id = fr.addressee_id
         JOIN profiles p ON p.user_id = u.id
         JOIN user_settings us ON us.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE fr.requester_id = $1 AND fr.status = 'pending' AND u.status = 'active'
        ORDER BY fr.created_at DESC`,
      [user.id]
    ),
    query<UserBase & { blocked_at: string }>(
      `SELECT u.id, u.username, p.rpg_name, p.avatar_url, p.avatar_framing,
              f.css_class AS frame_css_class, f.image_url AS frame_image_url,
              ${presenceExpr("u", "us")} AS presence, b.created_at AS blocked_at
         FROM user_blocks b
         JOIN users u ON u.id = b.blocked_id
         JOIN profiles p ON p.user_id = u.id
         JOIN user_settings us ON us.user_id = u.id
         LEFT JOIN frames f ON f.id = p.equipped_frame_id
        WHERE b.blocker_id = $1
        ORDER BY b.created_at DESC`,
      [user.id]
    ),
  ]);

  const friendEntries: FriendEntry[] = friends.map((friend) => ({
    ...friend,
    since: new Date(friend.since).toISOString(),
  }));
  const incomingRequests: FriendRequest[] = incoming.map((request) => ({
    ...request,
    created_at: new Date(request.created_at).toISOString(),
  }));
  const outgoingRequests: FriendRequest[] = outgoing.map((request) => ({
    ...request,
    created_at: new Date(request.created_at).toISOString(),
  }));
  const blockedEntries: FriendEntry[] = blocked.map((entry) => ({
    ...entry,
    since: new Date(entry.blocked_at).toISOString(),
  }));

  return (
    <FriendsView
      friends={friendEntries}
      incoming={incomingRequests}
      outgoing={outgoingRequests}
      blocked={blockedEntries}
    />
  );
}
