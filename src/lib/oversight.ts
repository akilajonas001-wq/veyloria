import { query } from "@/lib/db";
import { isStaffRole } from "@/lib/utils";

/**
 * O fundador e a equipe podem acompanhar qualquer sala sem entrar nela.
 * A ausência de membership é o que mantém a visita invisível: nada é
 * publicado no chat, nenhum membro é notificado e a presença não entra no
 * painel da sala.
 */
export function canOverseeRoom(globalRole: string) {
  return isStaffRole(globalRole);
}

/** Registro administrativo separado do histórico público da sala. */
export async function logRoomOversight(
  actorId: string,
  roomId: string,
  action: string,
  details: Record<string, unknown> = {}
) {
  await query(
    `INSERT INTO admin_logs (actor_id, action, target_type, target_id, details)
     VALUES ($1, $2, 'room', $3, $4)`,
    [actorId, action, roomId, JSON.stringify(details)]
  );
}
