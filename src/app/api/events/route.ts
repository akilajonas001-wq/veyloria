import { isStaff, requireApiUser } from "@/lib/api";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function GET(request: Request) {
  let user;
  try {
    user = await requireApiUser();
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }

  const staff = isStaff(user.global_role);
  const encoder = new TextEncoder();
  let closed = false;
  const lastIdParam = new URL(request.url).searchParams.get("lastEventId");
  let lastId = lastIdParam ? Number(lastIdParam) : 0;
  if (!Number.isFinite(lastId) || lastId < 0) lastId = 0;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown, id?: string) => {
        if (closed) return;
        let chunk = `event: ${event}\n`;
        if (id) chunk += `id: ${id}\n`;
        chunk += `data: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(chunk));
      };

      request.signal.addEventListener("abort", () => {
        closed = true;
        try { controller.close(); } catch {}
      });

      try {
        if (lastId === 0) {
          const latest = await query<{ id: string }>("SELECT COALESCE(max(id),0)::text AS id FROM events");
          lastId = Number(latest[0]?.id ?? 0);
        }
        send("ready", { ok: true });
        let heartbeat = 0;

        while (!closed) {
          const events = await query<{ id: string; type: string; payload: Record<string, unknown>; room_id: string | null; conversation_id: string | null; created_at: string }>(
            `SELECT e.id, e.type, e.payload, e.room_id, e.conversation_id, e.created_at
               FROM events e
              WHERE e.id > $1
                AND (
                  e.user_id = $2
                  OR (e.room_id IS NOT NULL AND ($3::boolean OR EXISTS (
                    SELECT 1 FROM room_members rm WHERE rm.room_id = e.room_id AND rm.user_id = $2
                  )))
                  OR (e.conversation_id IS NOT NULL AND EXISTS (
                    SELECT 1 FROM conversation_members cm
                     WHERE cm.conversation_id = e.conversation_id AND cm.user_id = $2 AND cm.left_at IS NULL
                  ))
                )
              ORDER BY e.id ASC
              LIMIT 80`,
            [lastId, user.id, staff]
          );

          for (const event of events) {
            lastId = Number(event.id);
            send("veyloria", { ...event }, event.id);
          }

          heartbeat += 1;
          if (heartbeat >= 10) {
            heartbeat = 0;
            send("ping", { t: Date.now() });
          }
          await sleep(events.length ? 250 : 1500);
        }
      } catch {
        if (!closed) {
          try { send("error", { message: "stream" }); } catch {}
        }
      } finally {
        closed = true;
        try { controller.close(); } catch {}
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
