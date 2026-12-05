import { query } from "@/lib/db";

export type EventPayload = {
  userId?: string | null;
  roomId?: string | null;
  conversationId?: string | null;
  type: string;
  payload?: Record<string, unknown>;
};

export async function emitEvent({ userId = null, roomId = null, conversationId = null, type, payload = {} }: EventPayload) {
  await query(
    `INSERT INTO events (user_id, room_id, conversation_id, type, payload)
     VALUES ($1,$2,$3,$4,$5)`,
    [userId, roomId, conversationId, type, JSON.stringify(payload)]
  );
}

export async function emitRoomEvent(roomId: string, type: string, payload: Record<string, unknown> = {}) {
  await emitEvent({ roomId, type, payload });
}

export async function emitConversationEvent(conversationId: string, type: string, payload: Record<string, unknown> = {}) {
  await emitEvent({ conversationId, type, payload });
}
