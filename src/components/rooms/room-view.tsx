"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  BookOpenText,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  DoorOpen,
  Flag,
  Globe2,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  LockKeyhole,
  LogIn,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Save,
  Search,
  SearchX,
  Send,
  Settings2,
  Shield,
  ShieldOff,
  Sparkles,
  Star,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { StyledTitle } from "@/components/styled-title";
import { Modal } from "@/components/ui/modal";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ReportDialog } from "@/components/report-dialog";
import { UserPicker, type PickUser } from "@/components/messages/user-picker";
import { SheetDocument } from "@/components/sheets/sheet-document";
import { SheetEditor } from "@/components/sheets/sheet-editor";
import { SheetPortrait } from "@/components/sheets/sheet-portrait";
import { apiFetch, deleteJson, patchJson, postJson, uploadImage } from "@/lib/client";
import { legacySheetContent, sheetFirstLine, stripSheetMarkup } from "@/lib/sheet-markup";
import { cn, formatDateTime, formatTime, getPresenceLabel, timeAgo } from "@/lib/utils";
import type { RoomRole, StyledTitle as TitleType } from "@/types";

export type RoomDetail = {
  id: string;
  public_id: string;
  invite_code: string;
  name: string;
  description: string;
  cover_url: string | null;
  background_url: string | null;
  background_overlay: number;
  background_position: string;
  is_private: boolean;
  join_policy: string;
  owner_id: string;
  max_members: number;
  member_count: number;
  created_at: string;
  owner_username: string;
  owner_avatar: string | null;
};

export type RoomMemberInfo = {
  id: string;
  username: string;
  rpg_name: string | null;
  role: RoomRole;
  avatar_url: string | null;
  avatar_framing: { x: number; y: number; zoom: number };
  frame_css_class: string | null;
  frame_image_url: string | null;
  presence: string;
  joined_at: string;
  muted_until: string | null;
};

export type RoomMessageInfo = {
  id: string;
  seq: string;
  room_id: string;
  subroom_id: string | null;
  author_id: string;
  content: string;
  kind: "text" | "ic" | "ooc" | "system";
  image_url: string | null;
  is_highlighted: boolean;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  username: string;
  rpg_name: string | null;
  avatar_url: string | null;
  frame_css_class: string | null;
  frame_image_url: string | null;
  role: RoomRole;
  titles?: TitleType[];
};

export type RoomModerationData = {
  warnings: {
    id: string;
    reason: string;
    created_at: string;
    revoked_at: string | null;
    revoked_reason: string | null;
    admin_username: string;
    target_username: string;
    admin_id: string;
    target_id: string;
  }[];
  mutes: {
    id: string;
    user_id: string;
    expires_at: string;
    created_at: string;
    reason: string | null;
    target_username: string;
    muted_by_username: string;
  }[];
  bans: {
    id: string;
    reason: string;
    created_at: string;
    expires_at: string | null;
    lifted_at: string | null;
    target_username: string;
    banned_by_username: string;
    user_id: string;
  }[];
  logs: {
    id: string;
    action: string;
    created_at: string;
    details: Record<string, unknown>;
    actor_username: string | null;
    target_username: string | null;
  }[];
  joinRequests: {
    id: string;
    created_at: string;
    status: string;
    username: string;
    user_id: string;
    avatar_url: string | null;
  }[];
};

export type RoomSheetInfo = {
  id: string;
  user_id: string;
  room_id: string | null;
  name: string;
  is_default: boolean;
  data: Record<string, string>;
  content: string;
  image_url: string | null;
  background_url: string | null;
  updated_at: string;
  username: string;
  avatar_url: string | null;
  rpg_name: string | null;
};

export type RoomSubroomInfo = {
  id: string;
  room_id: string;
  name: string;
  description: string;
  image_url: string | null;
  cover_url: string | null;
  status: "active" | "pending" | "rejected";
  created_by: string;
  created_by_username: string;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
};

type PanelTab = "members" | "sheets" | "moderation";

type ConfirmState =
  | { kind: "leave" }
  | { kind: "deleteRoom" }
  | { kind: "kick"; member: RoomMemberInfo }
  | { kind: "transfer"; member: RoomMemberInfo }
  | null;

function mergeMessages(current: RoomMessageInfo[], incoming: RoomMessageInfo[]) {
  const map = new Map<string, RoomMessageInfo>();
  for (const message of current) map.set(message.id, message);
  for (const message of incoming) map.set(message.id, message);
  return Array.from(map.values()).sort((a, b) => Number(a.seq) - Number(b.seq));
}

function dayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Hoje";
  if (date.toDateString() === yesterday.toDateString()) return "Ontem";
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function sheetCharacterName(sheet: Pick<RoomSheetInfo, "data" | "name" | "rpg_name" | "username" | "content">) {
  return sheetFirstLine(sheet.content) || sheet.data?.character_name?.trim() || sheet.name || sheet.rpg_name || sheet.username;
}

function matchRange(text: string, term: string): [number, number] | null {
  if (!term) return null;
  const normalized = normalizeSearch(text);
  const start = normalized.indexOf(term);
  if (start < 0) return null;
  const end = start + term.length;
  let count = 0;
  let from = -1;
  let to = text.length;
  for (let index = 0; index < text.length; index += 1) {
    const length = normalizeSearch(text[index]).length;
    if (from < 0 && count + length > start) from = index;
    count += length;
    if (count >= end) {
      to = index + 1;
      break;
    }
  }
  return from >= 0 ? [from, to] : null;
}

function HighlightMatch({ text, term }: { text: string; term: string }) {
  const range = matchRange(text, term);
  if (!range) return <>{text}</>;
  return (
    <>
      {text.slice(0, range[0])}
      <mark className="rounded-[2px] bg-violet-400/25 px-[1px] text-violet-100">{text.slice(range[0], range[1])}</mark>
      {text.slice(range[1])}
    </>
  );
}

function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

function roleLabel(role: string) {
  if (role === "owner") return "Proprietário";
  if (role === "admin") return "Administração";
  return "Membro";
}

function kindLabel(kind: string) {
  if (kind === "ic") return "IC";
  if (kind === "ooc") return "OOC";
  return "Fala";
}

export function RoomView({
  room,
  role,
  isStaff,
  isObserver,
  currentUserId,
  initialMembers,
  initialMessages,
  initialHasMore,
  initialFavorite,
  mutedUntil: initialMutedUntil,
  initialModeration,
  initialSheets,
  initialSubrooms,
  initialSubroomId,
}: {
  room: RoomDetail;
  role: RoomRole;
  isStaff: boolean;
  /** Equipe acompanhando sem membership: leitura silenciosa e sem composer. */
  isObserver: boolean;
  currentUserId: string;
  initialMembers: RoomMemberInfo[];
  initialMessages: RoomMessageInfo[];
  initialHasMore: boolean;
  initialFavorite: boolean;
  mutedUntil: string | null;
  initialModeration: RoomModerationData | null;
  initialSheets: RoomSheetInfo[];
  initialSubrooms: RoomSubroomInfo[];
  initialSubroomId: string | null;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [members, setMembers] = useState(initialMembers);
  const [moderation, setModeration] = useState<RoomModerationData | null>(initialModeration);
  const [sheets, setSheets] = useState(initialSheets);
  const [favorite, setFavorite] = useState(initialFavorite);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [mutedUntil, setMutedUntil] = useState(initialMutedUntil);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [nearBottom, setNearBottom] = useState(true);

  const [text, setText] = useState("");
  const [kind, setKind] = useState<"text" | "ic" | "ooc">("text");
  const [image, setImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoomMessageInfo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reportMessage, setReportMessage] = useState<RoomMessageInfo | null>(null);
  const [reportMember, setReportMember] = useState<RoomMemberInfo | null>(null);
  const [reportRoomOpen, setReportRoomOpen] = useState(false);

  const [panelTab, setPanelTab] = useState<PanelTab>("members");
  const [panelOpen, setPanelOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);
  const [deleteReasonOpen, setDeleteReasonOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteRoomBusy, setDeleteRoomBusy] = useState(false);

  const [warnTarget, setWarnTarget] = useState<RoomMemberInfo | null>(null);
  const [warnReason, setWarnReason] = useState("");
  const [warnBusy, setWarnBusy] = useState(false);
  const [muteTarget, setMuteTarget] = useState<RoomMemberInfo | null>(null);
  const [muteMinutes, setMuteMinutes] = useState(60);
  const [muteReason, setMuteReason] = useState("");
  const [muteBusy, setMuteBusy] = useState(false);
  const [banTarget, setBanTarget] = useState<RoomMemberInfo | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banHours, setBanHours] = useState(0);
  const [banBusy, setBanBusy] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sName, setSName] = useState(room.name);
  const [sDescription, setSDescription] = useState(room.description);
  const [sCover, setSCover] = useState(room.cover_url);
  const [sBackground, setSBackground] = useState(room.background_url);
  const [sOverlay, setSOverlay] = useState(room.background_overlay);
  const [sPosition, setSPosition] = useState(room.background_position);
  const [sPrivate, setSPrivate] = useState(room.is_private);
  const [sPolicy, setSPolicy] = useState(room.join_policy === "invite_only" ? "invite_only" : room.join_policy);
  const [sMax, setSMax] = useState(room.max_members);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [uploadingSetting, setUploadingSetting] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSelected, setInviteSelected] = useState<PickUser[]>([]);
  const [inviting, setInviting] = useState(false);

  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [editingSheet, setEditingSheet] = useState<RoomSheetInfo | null>(null);
  const [sheetName, setSheetName] = useState("");
  const [sheetContent, setSheetContent] = useState("");
  const [sheetImage, setSheetImage] = useState<string | null>(null);
  const [sheetBackground, setSheetBackground] = useState<string | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetPublic, setSheetPublic] = useState(false);
  const [sheetSearch, setSheetSearch] = useState("");
  const [expandedSheetMembers, setExpandedSheetMembers] = useState<Set<string>>(new Set());
  const [collapsedSearchMembers, setCollapsedSearchMembers] = useState<Set<string>>(new Set());
  const [sheetDetail, setSheetDetail] = useState<RoomSheetInfo | null>(null);
  const [sheetDeleteTarget, setSheetDeleteTarget] = useState<RoomSheetInfo | null>(null);

  const [subrooms, setSubrooms] = useState<RoomSubroomInfo[]>(initialSubrooms);
  const [activeSubroomId, setActiveSubroomId] = useState<string | null>(initialSubroomId);
  const [loadingSubroom, setLoadingSubroom] = useState(Boolean(initialSubroomId));
  const [subroomsOpen, setSubroomsOpen] = useState(false);
  const [subroomModalOpen, setSubroomModalOpen] = useState(false);
  const [subroomName, setSubroomName] = useState("");
  const [subroomDescription, setSubroomDescription] = useState("");
  const [subroomImage, setSubroomImage] = useState<string | null>(null);
  const [subroomCover, setSubroomCover] = useState<string | null>(null);
  const [subroomBusy, setSubroomBusy] = useState(false);
  const [uploadingSubroom, setUploadingSubroom] = useState<"image" | "cover" | null>(null);
  const [subroomDeleteTarget, setSubroomDeleteTarget] = useState<RoomSubroomInfo | null>(null);
  const [subroomRejectTarget, setSubroomRejectTarget] = useState<RoomSubroomInfo | null>(null);
  const [subroomRejectReason, setSubroomRejectReason] = useState("");
  const [subroomGuide, setSubroomGuide] = useState<RoomSubroomInfo | null>(null);
  const [subroomActionBusy, setSubroomActionBusy] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const backgroundInput = useRef<HTMLInputElement>(null);
  const subroomImageInput = useRef<HTMLInputElement>(null);
  const subroomCoverInput = useRef<HTMLInputElement>(null);
  const switchedSubroomRef = useRef(false);

  const isRoomOwner = role === "owner";
  // A equipe exerce os mesmos poderes do proprietário, com ou sem membership.
  const isOwner = isRoomOwner || isStaff;
  const canManage = isRoomOwner || role === "admin" || isStaff;
  const canModerate = canManage;
  const muted = Boolean(mutedUntil && new Date(mutedUntil).getTime() > Date.now());
  const onlineMembers = members.filter((member) => member.presence === "online").length;
  const selfMember = members.find((member) => member.id === currentUserId);

  const sheetSearchTerm = normalizeSearch(sheetSearch.trim());
  const sheetGroups = useMemo(() => {
    const byMember = new Map<string, { member: RoomMemberInfo | null; sheets: RoomSheetInfo[] }>();
    for (const sheet of sheets) {
      const character = sheetCharacterName(sheet);
      const haystack = normalizeSearch(
        [
          sheet.username,
          sheet.rpg_name ?? "",
          sheet.name,
          character,
          sheet.data?.race ?? "",
          sheet.data?.class ?? "",
          stripSheetMarkup(sheet.content),
        ].join(" ")
      );
      if (sheetSearchTerm && !haystack.includes(sheetSearchTerm)) continue;
      const group = byMember.get(sheet.user_id) ?? {
        member: members.find((member) => member.id === sheet.user_id) ?? null,
        sheets: [],
      };
      group.sheets.push(sheet);
      byMember.set(sheet.user_id, group);
    }
    const groups = [...byMember.values()];
    for (const group of groups) {
      group.sheets.sort((a, b) => Number(b.is_default) - Number(a.is_default) || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
    }
    groups.sort((a, b) => {
      const aSelf = a.sheets[0].user_id === currentUserId;
      const bSelf = b.sheets[0].user_id === currentUserId;
      if (aSelf !== bSelf) return aSelf ? -1 : 1;
      return a.sheets[0].username.localeCompare(b.sheets[0].username, "pt-BR");
    });
    return groups;
  }, [sheets, members, sheetSearchTerm, currentUserId]);
  const visibleSheetCount = sheetGroups.reduce((total, group) => total + group.sheets.length, 0);
  const sheetDetailMember = sheetDetail ? members.find((member) => member.id === sheetDetail.user_id) ?? null : null;

  const activeSubrooms = useMemo(() => subrooms.filter((item) => item.status === "active"), [subrooms]);
  const pendingSubrooms = useMemo(() => subrooms.filter((item) => item.status === "pending"), [subrooms]);
  const ownSubroomRequests = useMemo(
    () => subrooms.filter((item) => item.status !== "active" && item.created_by === currentUserId),
    [subrooms, currentUserId]
  );
  const myPendingSubrooms = useMemo(
    () => ownSubroomRequests.filter((item) => item.status === "pending"),
    [ownSubroomRequests]
  );
  const activeSubroom = activeSubroomId ? subrooms.find((item) => item.id === activeSubroomId) ?? null : null;
  const canCreateSubroomDirect = canManage || isStaff;

  useEffect(() => {
    setCollapsedSearchMembers(new Set());
  }, [sheetSearchTerm]);

  function isSheetMemberOpen(userId: string) {
    return (expandedSheetMembers.has(userId) || Boolean(sheetSearchTerm)) && !collapsedSearchMembers.has(userId);
  }

  function toggleSheetMember(userId: string) {
    if (isSheetMemberOpen(userId)) {
      setExpandedSheetMembers((current) => {
        const next = new Set(current);
        next.delete(userId);
        return next;
      });
      if (sheetSearchTerm) {
        setCollapsedSearchMembers((current) => new Set(current).add(userId));
      }
    } else {
      setExpandedSheetMembers((current) => new Set(current).add(userId));
      setCollapsedSearchMembers((current) => {
        const next = new Set(current);
        next.delete(userId);
        return next;
      });
    }
  }

  const activeWarnings = useMemo(() => {
    const map = new Map<string, number>();
    for (const warning of moderation?.warnings ?? []) {
      if (warning.revoked_at) continue;
      map.set(warning.target_id, (map.get(warning.target_id) ?? 0) + 1);
    }
    return map;
  }, [moderation]);

  const loadLatest = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: "40" });
      if (activeSubroomId) params.set("subroomId", activeSubroomId);
      const data = await apiFetch<{ messages: RoomMessageInfo[] }>(`/api/rooms/${room.id}/messages?${params.toString()}`);
      setMessages((current) => mergeMessages(current, data.messages));
    } catch {
      // A próxima atualização ou reconexão resolve.
    }
  }, [activeSubroomId, room.id]);

  const loadDetails = useCallback(async () => {
    try {
      const data = await apiFetch<{ members: RoomMemberInfo[] }>(`/api/rooms/${room.id}`);
      const normalized = data.members.map((member) => ({
        ...member,
        muted_until: member.muted_until ? new Date(member.muted_until).toISOString() : null,
      }));
      setMembers(normalized);
      const self = normalized.find((member) => member.id === currentUserId);
      if (self) setMutedUntil(self.muted_until);
      if (canModerate) {
        const mod = await apiFetch<RoomModerationData>(`/api/rooms/${room.id}/moderation`);
        setModeration(mod);
      }
    } catch {
      // Silencioso: a interface continua com os últimos dados conhecidos.
    }
  }, [canModerate, currentUserId, room.id]);

  const loadSubrooms = useCallback(async () => {
    try {
      const data = await apiFetch<{ subrooms: RoomSubroomInfo[] }>(`/api/rooms/${room.id}/subrooms`);
      setSubrooms(data.subrooms);
      setActiveSubroomId((current) => {
        if (!current) return current;
        const stillActive = data.subrooms.some((item) => item.id === current && item.status === "active");
        if (!stillActive) switchedSubroomRef.current = true;
        return stillActive ? current : null;
      });
    } catch {
      // Silencioso: mantém a última lista conhecida.
    }
  }, [room.id]);

  function switchSubroom(subroomId: string | null) {
    if (subroomId === activeSubroomId) {
      setSubroomsOpen(false);
      return;
    }
    switchedSubroomRef.current = true;
    setLoadingSubroom(true);
    setActiveSubroomId(subroomId);
    setMessages([]);
    setHasMore(false);
    setSubroomsOpen(false);
  }

  const markRead = useCallback(() => {
    if (isObserver) return;
    postJson(`/api/rooms/${room.id}/read`, {}).catch(() => {});
  }, [isObserver, room.id]);

  const scrollToBottom = useCallback((smooth = false) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" });
  }, []);

  useEffect(() => {
    if (!activeSubroomId && !switchedSubroomRef.current) return;
    let cancelled = false;
    setLoadingSubroom(true);
    const params = new URLSearchParams({ limit: "40" });
    if (activeSubroomId) params.set("subroomId", activeSubroomId);
    apiFetch<{ messages: RoomMessageInfo[]; hasMore: boolean }>(`/api/rooms/${room.id}/messages?${params.toString()}`)
      .then((data) => {
        if (cancelled) return;
        setMessages(data.messages);
        setHasMore(data.hasMore);
        requestAnimationFrame(() => scrollToBottom());
      })
      .catch((error) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Não foi possível carregar as mensagens.");
      })
      .finally(() => {
        if (!cancelled) setLoadingSubroom(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSubroomId, room.id, scrollToBottom]);

  useEffect(() => {
    markRead();
    const frame = requestAnimationFrame(() => scrollToBottom());
    return () => cancelAnimationFrame(frame);
  }, [markRead, scrollToBottom]);

  useEffect(() => {
    function onEvent(event: Event) {
      const detail = (event as CustomEvent).detail as
        | { type?: string; room_id?: string | null }
        | undefined;
      if (!detail?.type || detail.room_id !== room.id) return;

      if (detail.type === "room:deleted") {
        toast.error("Esta sala foi encerrada.");
        router.push("/explore");
        return;
      }
      if (
        detail.type === "room:message" ||
        detail.type === "room:message_updated" ||
        detail.type === "room:message_deleted"
      ) {
        loadLatest();
      }
      if (
        detail.type === "moderation" ||
        detail.type === "room:member_joined" ||
        detail.type === "room:member_left"
      ) {
        loadDetails();
      }
      if (detail.type === "room:subrooms") {
        loadSubrooms();
      }
      if (detail.type === "room:updated") {
        router.refresh();
      }
    }
    window.addEventListener("veyloria:event", onEvent);
    return () => window.removeEventListener("veyloria:event", onEvent);
  }, [loadDetails, loadLatest, loadSubrooms, room.id, router]);

  useEffect(() => {
    if (nearBottom && document.visibilityState === "visible") {
      markRead();
      scrollToBottom();
    }
  }, [messages.length, markRead, nearBottom, scrollToBottom]);

  async function loadOlder() {
    if (!messages.length || loadingOlder) return;
    setLoadingOlder(true);
    const previousHeight = scrollRef.current?.scrollHeight ?? 0;
    try {
      const params = new URLSearchParams({ before: messages[0].seq, limit: "40" });
      if (activeSubroomId) params.set("subroomId", activeSubroomId);
      const data = await apiFetch<{ messages: RoomMessageInfo[]; hasMore: boolean }>(
        `/api/rooms/${room.id}/messages?${params.toString()}`
      );
      setMessages((current) => mergeMessages(data.messages, current));
      setHasMore(data.hasMore);
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight - previousHeight;
        }
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível carregar o histórico.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function toggleFavorite() {
    setFavoriteBusy(true);
    try {
      const data = await postJson<{ favorite: boolean }>("/api/favorites", {
        targetType: "room",
        targetId: room.id,
      });
      setFavorite(data.favorite);
      toast.success(data.favorite ? "Sala adicionada aos favoritos." : "Sala removida dos favoritos.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar os favoritos.");
    } finally {
      setFavoriteBusy(false);
    }
  }

  async function copyInvite() {
    const link = `${window.location.origin}/invite/${room.invite_code}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link de convite copiado.");
    } catch {
      toast.info(link);
    }
  }

  async function joinAsFounder() {
    if (joinBusy) return;
    setJoinBusy(true);
    try {
      await postJson(`/api/rooms/${room.id}/oversight`, { action: "join" });
      toast.success("Você agora participa da sala como membro.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível entrar na sala.");
    } finally {
      setJoinBusy(false);
    }
  }

  async function deleteRoomAsFounder() {
    if (deleteReason.trim().length < 10 || deleteRoomBusy) return;
    setDeleteRoomBusy(true);
    try {
      await apiFetch(`/api/rooms/${room.id}`, {
        method: "DELETE",
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });
      toast.success("Sala excluída. O proprietário recebeu o motivo.");
      router.push("/explore");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir a sala.");
    } finally {
      setDeleteRoomBusy(false);
    }
  }

  async function uploadMessageImage(file?: File | null) {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 6 MB.");
      return;
    }
    setUploading(true);
    try {
      const { url } = await uploadImage(file, "messages");
      setImage(url);
      composerRef.current?.focus();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
    }
  }

  async function send() {
    if (sending || uploading || muted) return;
    const content = text.trim();
    const imageUrl = image;
    if (!content && !imageUrl) return;

    const self = members.find((member) => member.id === currentUserId);
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nextSeq = messages.reduce((max, item) => Math.max(max, Number(item.seq) || 0), 0) + 1;
    const optimistic: RoomMessageInfo = {
      id: tempId,
      seq: String(nextSeq),
      room_id: room.id,
      subroom_id: activeSubroomId,
      author_id: currentUserId,
      content,
      kind,
      image_url: imageUrl,
      is_highlighted: false,
      edited_at: null,
      deleted_at: null,
      created_at: new Date().toISOString(),
      username: self?.username ?? "você",
      rpg_name: self?.rpg_name ?? null,
      avatar_url: self?.avatar_url ?? null,
      frame_css_class: self?.frame_css_class ?? null,
      frame_image_url: self?.frame_image_url ?? null,
      role: self?.role ?? role,
    };

    // A mensagem aparece na hora, do lado direito; o servidor confirma depois.
    setMessages((current) => [...current, optimistic]);
    setText("");
    setImage(null);
    if (composerRef.current) composerRef.current.style.height = "";
    setSending(true);
    markRead();
    requestAnimationFrame(() => scrollToBottom(true));

    try {
      const data = await postJson<{ message: { id: string; seq: string; created_at: string } }>(
        `/api/rooms/${room.id}/messages`,
        { content, kind, imageUrl, subroomId: activeSubroomId }
      );
      setMessages((current) => {
        const existing = current.find((item) => item.id === tempId);
        const next = current.filter((item) => item.id !== tempId && item.id !== data.message.id);
        if (existing) next.push({ ...existing, ...data.message });
        return next.sort((a, b) => Number(a.seq) - Number(b.seq));
      });
      composerRef.current?.focus();
    } catch (error) {
      // Se falhar, desfaz a mensagem otimista e devolve o texto ao campo.
      setMessages((current) => current.filter((item) => item.id !== tempId));
      setText((current) => (current.trim() ? current : content));
      setImage((current) => current ?? imageUrl);
      composerRef.current?.focus();
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a mensagem.");
    } finally {
      setSending(false);
    }
  }

  async function saveEdit(message: RoomMessageInfo) {
    const content = editText.trim();
    if (!content) {
      toast.error("A mensagem não pode ficar vazia.");
      return;
    }
    setSavingEdit(true);
    try {
      await patchJson(`/api/rooms/${room.id}/messages/${message.id}`, { content });
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id ? { ...item, content, edited_at: new Date().toISOString() } : item
        )
      );
      setEditingId(null);
      toast.success("Mensagem atualizada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível editar a mensagem.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function removeMessage() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteJson(`/api/rooms/${room.id}/messages/${deleteTarget.id}`);
      setMessages((current) =>
        current.map((item) =>
          item.id === deleteTarget.id
            ? { ...item, content: "", image_url: null, deleted_at: new Date().toISOString() }
            : item
        )
      );
      setDeleteTarget(null);
      toast.success("Mensagem removida.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover a mensagem.");
    } finally {
      setDeleting(false);
    }
  }

  async function toggleHighlight(message: RoomMessageInfo) {
    setActionBusy(`highlight:${message.id}`);
    try {
      await patchJson(`/api/rooms/${room.id}/messages/${message.id}`, { highlight: !message.is_highlighted });
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id ? { ...item, is_highlighted: !item.is_highlighted } : item
        )
      );
      toast.success(message.is_highlighted ? "Destaque removido." : "Mensagem destacada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível destacar a mensagem.");
    } finally {
      setActionBusy(null);
    }
  }

  async function runModeration(body: Record<string, unknown>, key: string, success: string) {
    setActionBusy(key);
    try {
      await postJson(`/api/rooms/${room.id}/moderation`, body);
      toast.success(success);
      await loadDetails();
      await loadLatest();
      router.refresh();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
      return false;
    } finally {
      setActionBusy(null);
    }
  }

  async function confirmAction() {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      if (confirm.kind === "leave") {
        await postJson(`/api/rooms/${room.id}/leave`, {});
        toast.success("Você saiu da sala.");
        router.push("/explore");
        router.refresh();
      } else if (confirm.kind === "deleteRoom") {
        await deleteJson(`/api/rooms/${room.id}`);
        toast.success("Sala excluída.");
        router.push("/explore");
        router.refresh();
      } else if (confirm.kind === "kick") {
        await runModeration({ action: "kick", targetId: confirm.member.id }, `kick:${confirm.member.id}`, `#${confirm.member.username} foi removido(a).`);
      } else if (confirm.kind === "transfer") {
        await runModeration({ action: "transfer", targetId: confirm.member.id }, `transfer:${confirm.member.id}`, `#${confirm.member.username} agora é proprietário(a).`);
      }
      setConfirm(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
    } finally {
      setConfirmBusy(false);
    }
  }

  async function submitWarn() {
    if (!warnTarget || warnReason.trim().length < 3) return;
    setWarnBusy(true);
    const ok = await runModeration(
      { action: "warn", targetId: warnTarget.id, reason: warnReason.trim() },
      `warn:${warnTarget.id}`,
      `Advertência aplicada a #${warnTarget.username}.`
    );
    setWarnBusy(false);
    if (ok) {
      setWarnTarget(null);
      setWarnReason("");
    }
  }

  async function submitMute() {
    if (!muteTarget) return;
    setMuteBusy(true);
    const ok = await runModeration(
      {
        action: "mute",
        targetId: muteTarget.id,
        durationMinutes: muteMinutes,
        reason: muteReason.trim() || undefined,
      },
      `mute:${muteTarget.id}`,
      `#${muteTarget.username} foi silenciado(a).`
    );
    setMuteBusy(false);
    if (ok) {
      setMuteTarget(null);
      setMuteReason("");
      setMuteMinutes(60);
    }
  }

  async function submitBan() {
    if (!banTarget || banReason.trim().length < 3) return;
    setBanBusy(true);
    const ok = await runModeration(
      {
        action: "ban",
        targetId: banTarget.id,
        reason: banReason.trim(),
        durationHours: banHours > 0 ? banHours : null,
      },
      `ban:${banTarget.id}`,
      `#${banTarget.username} foi banido(a).`
    );
    setBanBusy(false);
    if (ok) {
      setBanTarget(null);
      setBanReason("");
      setBanHours(0);
    }
  }

  function openSettings() {
    setSName(room.name);
    setSDescription(room.description);
    setSCover(room.cover_url);
    setSBackground(room.background_url);
    setSOverlay(room.background_overlay);
    setSPosition(room.background_position);
    setSPrivate(room.is_private);
    setSPolicy(room.join_policy === "invite_only" ? "invite_only" : room.join_policy);
    setSMax(room.max_members);
    setSettingsOpen(true);
  }

  async function uploadSetting(kindOfImage: "cover" | "background", file?: File | null) {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 6 MB.");
      return;
    }
    setUploadingSetting(kindOfImage);
    try {
      const { url } = await uploadImage(
        file,
        kindOfImage === "cover" ? "room-covers" : "room-backgrounds",
        { roomId: room.id }
      );
      if (kindOfImage === "cover") setSCover(url);
      else setSBackground(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploadingSetting(null);
    }
  }

  async function saveSettings() {
    if (sName.trim().length < 3) {
      toast.error("O nome da sala precisa ter pelo menos 3 caracteres.");
      return;
    }
    setSettingsBusy(true);
    try {
      await patchJson(`/api/rooms/${room.id}`, {
        name: sName.trim(),
        description: sDescription,
        coverUrl: sCover,
        backgroundUrl: sBackground,
        backgroundOverlay: sOverlay,
        backgroundPosition: sPosition,
        isPrivate: sPrivate,
        joinPolicy: sPrivate ? "invite_only" : sPolicy,
        maxMembers: sMax,
      });
      toast.success("Sala atualizada.");
      setSettingsOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a sala.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function sendInvites() {
    if (!inviteSelected.length) return;
    setInviting(true);
    const results = await Promise.allSettled(
      inviteSelected.map((pick) =>
        postJson("/api/rooms/invitations", { action: "invite", roomId: room.id, inviteeId: pick.id })
      )
    );
    const ok = results.filter((result) => result.status === "fulfilled").length;
    const failed = results.length - ok;
    if (ok) toast.success(`${ok} convite${ok === 1 ? "" : "s"} enviado${ok === 1 ? "" : "s"}.`);
    if (failed) toast.error(`${failed} convite${failed === 1 ? "" : "s"} não pôde ser enviado.`);
    setInviting(false);
    if (ok) {
      setInviteOpen(false);
      setInviteSelected([]);
    }
  }

  function openCreateSheet() {
    setEditingSheet(null);
    const character = selfMember?.rpg_name?.trim() || selfMember?.username || "";
    setSheetName(selfMember?.rpg_name ? `Ficha de ${selfMember.rpg_name}` : "Minha ficha");
    setSheetContent(character ? `[c]${character}` : "");
    setSheetImage(null);
    setSheetBackground(null);
    setSheetPublic(false);
    setSheetModalOpen(true);
  }

  function openEditSheet(sheet: RoomSheetInfo) {
    setSheetDetail(null);
    setEditingSheet(sheet);
    setSheetName(sheet.name);
    setSheetContent(sheet.content?.trim() ? sheet.content : legacySheetContent(sheet.data));
    setSheetImage(sheet.image_url);
    setSheetBackground(sheet.background_url);
    setSheetPublic(!sheet.room_id);
    setSheetModalOpen(true);
  }

  async function saveSheet() {
    if (!sheetName.trim()) {
      toast.error("Dê um nome à ficha.");
      return;
    }
    setSheetBusy(true);
    try {
      const targetRoomId = sheetPublic ? null : room.id;
      if (editingSheet) {
        await postJson("/api/sheets", {
          action: "update",
          sheetId: editingSheet.id,
          name: sheetName.trim(),
          roomId: targetRoomId,
          content: sheetContent,
          imageUrl: sheetImage,
          backgroundUrl: sheetBackground,
        });
        toast.success(sheetPublic ? "Ficha pública atualizada." : "Ficha da sala atualizada.");
      } else {
        await postJson("/api/sheets", {
          action: "create",
          name: sheetName.trim(),
          roomId: targetRoomId,
          content: sheetContent,
          imageUrl: sheetImage,
          backgroundUrl: sheetBackground,
          isDefault: false,
        });
        toast.success(sheetPublic ? "Ficha pública criada." : "Ficha criada nesta sala.");
      }
      setSheetModalOpen(false);
      await loadSheetList();
      setExpandedSheetMembers((current) => new Set(current).add(currentUserId));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a ficha.");
    } finally {
      setSheetBusy(false);
    }
  }

  async function loadSheetList() {
    try {
      const data = await apiFetch<{ sheets: RoomSheetInfo[] }>(`/api/rooms/${room.id}/sheets`);
      setSheets(data.sheets);
    } catch {
      router.refresh();
    }
  }

  async function deleteSheet(sheet: RoomSheetInfo) {
    setActionBusy(`sheet:${sheet.id}`);
    try {
      await postJson("/api/sheets", { action: "delete", sheetId: sheet.id });
      setSheets((current) => current.filter((item) => item.id !== sheet.id));
      setSheetDetail((current) => (current?.id === sheet.id ? null : current));
      setSheetDeleteTarget(null);
      await loadSheetList();
      toast.success("Ficha excluída.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir a ficha.");
    } finally {
      setActionBusy(null);
    }
  }

  function openSubroomModal() {
    setSubroomName("");
    setSubroomDescription("");
    setSubroomImage(null);
    setSubroomCover(null);
    setSubroomModalOpen(true);
  }

  async function uploadSubroomFile(kind: "image" | "cover", file?: File | null) {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 6 MB.");
      return;
    }
    setUploadingSubroom(kind);
    try {
      const { url } = await uploadImage(file, "subrooms");
      if (kind === "image") setSubroomImage(url);
      else setSubroomCover(url);
      toast.success(kind === "image" ? "Foto enviada." : "Capa do chat enviada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploadingSubroom(null);
    }
  }

  async function saveSubroom() {
    if (subroomName.trim().length < 3) {
      toast.error("O nome da sub-sala deve ter pelo menos 3 caracteres.");
      return;
    }
    setSubroomBusy(true);
    try {
      const data = await postJson<{ subroom: RoomSubroomInfo; pending: boolean }>(
        `/api/rooms/${room.id}/subrooms`,
        {
          action: "create",
          name: subroomName.trim(),
          description: subroomDescription.trim(),
          imageUrl: subroomImage,
          coverUrl: subroomCover,
        }
      );
      setSubroomModalOpen(false);
      await loadSubrooms();
      if (data.pending) {
        toast.success("Pedido enviado. O proprietário da sala irá analisar.");
      } else {
        toast.success("Sub-sala criada.");
        switchSubroom(data.subroom.id);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar a sub-sala.");
    } finally {
      setSubroomBusy(false);
    }
  }

  async function runSubroomAction(
    action: "approve" | "reject" | "delete" | "cancel",
    subroom: RoomSubroomInfo,
    reason?: string
  ) {
    setSubroomActionBusy(`${action}:${subroom.id}`);
    try {
      await postJson(`/api/rooms/${room.id}/subrooms`, {
        action,
        subroomId: subroom.id,
        ...(reason !== undefined ? { reason } : {}),
      });
      if ((action === "delete" || action === "cancel") && activeSubroomId === subroom.id) {
        switchSubroom(null);
      }
      await loadSubrooms();
      toast.success(
        action === "approve"
          ? "Sub-sala aprovada."
          : action === "reject"
            ? "Pedido recusado."
            : action === "cancel"
              ? "Pedido removido."
              : "Sub-sala excluída."
      );
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
      return false;
    } finally {
      setSubroomActionBusy(null);
    }
  }

  async function submitRejectSubroom() {
    if (!subroomRejectTarget) return;
    const ok = await runSubroomAction("reject", subroomRejectTarget, subroomRejectReason.trim());
    if (ok) {
      setSubroomRejectTarget(null);
      setSubroomRejectReason("");
    }
  }

  async function deleteSubroom() {
    if (!subroomDeleteTarget) return;
    const ok = await runSubroomAction("delete", subroomDeleteTarget);
    if (ok) setSubroomDeleteTarget(null);
  }

  const renderedMessages = useMemo(() => {
    return messages.map((message, index) => {
      const previous = messages[index - 1];
      const isNewDay = !previous || !sameDay(previous.created_at, message.created_at);
      const grouped =
        !isNewDay &&
        Boolean(previous) &&
        previous.kind !== "system" &&
        message.kind !== "system" &&
        previous.author_id === message.author_id &&
        previous.kind === message.kind &&
        new Date(message.created_at).getTime() - new Date(previous.created_at).getTime() < 5 * 60_000;
      return { message, isNewDay, grouped };
    });
  }, [messages]);

  const memberRow = (member: RoomMemberInfo) => {
    const isSelf = member.id === currentUserId;
    const isMemberOwner = member.role === "owner";
    const targetWarnings = activeWarnings.get(member.id) ?? 0;
    const mutedMember = Boolean(member.muted_until && new Date(member.muted_until).getTime() > Date.now());
    const canActOn = !isSelf && !isMemberOwner && (isOwner || member.role !== "admin");
    const busy = (key: string) => actionBusy === `${key}:${member.id}`;

    return (
      <div key={member.id} className="group flex items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-white/[0.035]">
        <Link href={`/profile/${member.username}`} className="shrink-0">
          <Avatar
            reserve="right"
            username={member.username}
            src={member.avatar_url}
            frameClass={member.frame_css_class}
            frameImage={member.frame_image_url}
            position={member.avatar_framing}
            presence={member.presence}
            size="sm"
          />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/profile/${member.username}`} className="block truncate text-[11px] font-semibold text-silver/90 hover:text-violet-200">
            #{member.username}
          </Link>
          <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-mist/60">
            <span className={cn(member.role === "owner" ? "text-gold/90" : member.role === "admin" ? "text-violet-200/85" : "")}>
              {roleLabel(member.role)}
            </span>
            <span>· {getPresenceLabel(member.presence)}</span>
            {mutedMember && <span className="text-amber-200/80">· silenciado</span>}
            {canModerate && targetWarnings > 0 && <span className="text-rose-300/80">· {targetWarnings} aviso{targetWarnings === 1 ? "" : "s"}</span>}
          </span>
        </div>
        {isSelf ? (
          <span className="chip !px-1.5 !py-0.5 !text-[11px] text-violet-100/80">Você</span>
        ) : (
          <div className="flex max-w-[45%] shrink-0 flex-wrap items-center justify-end gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
            {canModerate && canActOn && (
              <>
                <button
                  onClick={() => { setWarnTarget(member); setWarnReason(""); }}
                  title="Advertir"
                  className="grid h-6 w-6 place-items-center rounded-md text-mist/65 hover:bg-amber-500/10 hover:text-amber-200"
                >
                  <AlertTriangle size={11} />
                </button>
                {mutedMember ? (
                  <button
                    onClick={() => runModeration({ action: "unmute", targetId: member.id }, `unmute:${member.id}`, `#${member.username} pode falar novamente.`)}
                    disabled={busy("unmute")}
                    title="Remover silenciamento"
                    className="grid h-6 w-6 place-items-center rounded-md text-mist/65 hover:bg-white/[0.06] hover:text-emerald-200"
                  >
                    <Volume2 size={11} />
                  </button>
                ) : (
                  <button
                    onClick={() => { setMuteTarget(member); setMuteMinutes(60); setMuteReason(""); }}
                    title="Silenciar"
                    className="grid h-6 w-6 place-items-center rounded-md text-mist/65 hover:bg-white/[0.06] hover:text-amber-200"
                  >
                    <VolumeX size={11} />
                  </button>
                )}
                {isOwner && (
                  <>
                    {member.role === "member" ? (
                      <button
                        onClick={() => runModeration({ action: "promote", targetId: member.id }, `promote:${member.id}`, `#${member.username} agora é administração.`)}
                        disabled={busy("promote")}
                        title="Promover a administrador"
                        className="grid h-6 w-6 place-items-center rounded-md text-mist/75 hover:bg-white/[0.06] hover:text-violet-200"
                      >
                        <Shield size={11} />
                      </button>
                    ) : (
                      <button
                        onClick={() => runModeration({ action: "demote", targetId: member.id }, `demote:${member.id}`, `#${member.username} não é mais administração.`)}
                        disabled={busy("demote")}
                        title="Remover administração"
                        className="grid h-6 w-6 place-items-center rounded-md text-mist/65 hover:bg-white/[0.06] hover:text-amber-200"
                      >
                        <ShieldOff size={11} />
                      </button>
                    )}
                    <button
                      onClick={() => setConfirm({ kind: "transfer", member })}
                      title="Transferir sala"
                      className="grid h-6 w-6 place-items-center rounded-md text-mist/75 hover:bg-white/[0.06] hover:text-gold"
                    >
                      <Crown size={11} />
                    </button>
                    <button
                      onClick={() => setConfirm({ kind: "kick", member })}
                      title="Remover da sala"
                      className="grid h-6 w-6 place-items-center rounded-md text-mist/75 hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <UserMinus size={11} />
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    if (!isOwner && targetWarnings < 3) {
                      toast.error(`São necessárias 3 advertências válidas para banir. Este membro possui ${targetWarnings}.`);
                      return;
                    }
                    setBanTarget(member);
                    setBanReason("");
                    setBanHours(0);
                  }}
                  title="Banir da sala"
                  className={cn(
                    "grid h-6 w-6 place-items-center rounded-md text-mist/75 hover:bg-rose-500/10 hover:text-rose-300",
                    !isOwner && targetWarnings < 3 && "opacity-40"
                  )}
                >
                  <Ban size={11} />
                </button>
              </>
            )}
            <button
              onClick={() => setReportMember(member)}
              title="Denunciar membro"
              className="grid h-6 w-6 place-items-center rounded-md text-mist/65 hover:bg-amber-500/10 hover:text-amber-200"
            >
              <Flag size={11} />
            </button>
          </div>
        )}
      </div>
    );
  };

  const moderationPanel = moderation ? (
    <div className="space-y-5">
      {isOwner && moderation.joinRequests.length > 0 && (
        <section>
          <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/65">
            <UserPlus size={11} /> Pedidos de entrada ({moderation.joinRequests.length})
          </h4>
          <div className="space-y-2">
            {moderation.joinRequests.map((request) => (
              <div key={request.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
                <div className="flex items-center gap-2">
                  <Avatar reserve="right" username={request.username} src={request.avatar_url} size="xs" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/profile/${request.username}`} className="block truncate text-[11px] font-semibold text-silver/85 hover:text-violet-200">
                      #{request.username}
                    </Link>
                    <p className="text-[11px] text-mist/60">{timeAgo(request.created_at)}</p>
                  </div>
                </div>
                <div className="mt-2 flex gap-1.5">
                  <button
                    onClick={() => runModeration({ action: "respondJoin", requestId: request.id, accept: true }, `join:${request.id}`, "Entrada aprovada.")}
                    disabled={actionBusy === `join:${request.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-500/15 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    <Check size={9} /> Aceitar
                  </button>
                  <button
                    onClick={() => runModeration({ action: "respondJoin", requestId: request.id, accept: false }, `join:${request.id}`, "Pedido recusado.")}
                    disabled={actionBusy === `join:${request.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-white/[0.04] py-1 text-[11px] text-mist hover:text-rose-300 disabled:opacity-50"
                  >
                    <X size={9} /> Recusar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/65">
          <AlertTriangle size={11} /> Advertências
        </h4>
        {moderation.warnings.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/[0.07] px-3 py-4 text-center text-[11px] text-mist/70">Nenhuma advertência registrada.</p>
        ) : (
          <div className="space-y-1.5">
            {moderation.warnings.slice(0, 10).map((warning) => (
              <div key={warning.id} className={cn("rounded-xl border p-2.5", warning.revoked_at ? "border-white/[0.04] bg-white/[0.01] opacity-60" : "border-amber-300/10 bg-amber-400/[0.03]")}>
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 text-[11px] leading-4 text-mist/65">
                    <Link href={`/profile/${warning.target_username}`} className="font-semibold text-silver/85">#{warning.target_username}</Link>
                    {" — "}{warning.reason}
                  </p>
                  {isOwner && !warning.revoked_at && (
                    <button
                      onClick={() => runModeration({ action: "revokeWarning", warningId: warning.id, reason: "Removida pelo proprietário." }, `revoke:${warning.id}`, "Advertência removida.")}
                      disabled={actionBusy === `revoke:${warning.id}`}
                      title="Remover advertência"
                      className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-rose-300/60 hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      Revogar
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-mist/70">
                  por #{warning.admin_username} · {formatDateTime(warning.created_at)}
                  {warning.revoked_at ? " · revogada" : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/65">
          <VolumeX size={11} /> Silenciados
        </h4>
        {moderation.mutes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/[0.07] px-3 py-4 text-center text-[11px] text-mist/70">Ninguém está silenciado.</p>
        ) : (
          <div className="space-y-1.5">
            {moderation.mutes.map((mute) => (
              <div key={mute.id} className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.015] p-2.5">
                <div className="min-w-0 flex-1">
                  <Link href={`/profile/${mute.target_username}`} className="block truncate text-[11px] font-semibold text-silver/90">#{mute.target_username}</Link>
                  <p className="text-[11px] text-mist/60">até {formatDateTime(mute.expires_at)} · por #{mute.muted_by_username}</p>
                </div>
                <button
                  onClick={() => runModeration({ action: "unmute", targetId: mute.user_id }, `unmute:${mute.user_id}`, "Silenciamento removido.")}
                  className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-emerald-300/80 hover:bg-emerald-500/10 hover:text-emerald-200"
                >
                  Remover
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/65">
          <Ban size={11} /> Banidos
        </h4>
        {moderation.bans.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/[0.07] px-3 py-4 text-center text-[11px] text-mist/70">Nenhum banimento ativo.</p>
        ) : (
          <div className="space-y-1.5">
            {moderation.bans.map((ban) => (
              <div key={ban.id} className="flex items-center gap-2 rounded-xl border border-rose-300/10 bg-rose-500/[0.03] p-2.5">
                <div className="min-w-0 flex-1">
                  <Link href={`/profile/${ban.target_username}`} className="block truncate text-[11px] font-semibold text-silver/90">#{ban.target_username}</Link>
                  <p className="truncate text-[11px] text-mist/70">{ban.reason} · {ban.expires_at ? `até ${formatDateTime(ban.expires_at)}` : "permanente"}</p>
                </div>
                {isOwner && (
                  <button
                    onClick={() => runModeration({ action: "unban", targetId: ban.user_id }, `unban:${ban.user_id}`, "Banimento removido.")}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-emerald-300/80 hover:bg-emerald-500/10 hover:text-emerald-200"
                  >
                    Desbanir
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/65">
          <Clock size={11} /> Histórico
        </h4>
        <div className="space-y-1">
          {moderation.logs.slice(0, 12).map((log) => (
            <p key={log.id} className="flex items-baseline gap-1.5 text-[11px] text-mist/60">
              <span className="shrink-0 font-mono text-[11px] text-violet-200/75">{log.action}</span>
              <span className="min-w-0 flex-1 truncate">
                {log.target_username ? `#${log.target_username}` : "—"} · #{log.actor_username ?? "sistema"}
              </span>
              <span className="shrink-0 text-mist/65">{timeAgo(log.created_at)}</span>
            </p>
          ))}
          {moderation.logs.length === 0 && <p className="text-[11px] text-mist/65">Nenhuma ação registrada.</p>}
        </div>
      </section>
    </div>
  ) : null;

  const renderPanelContent = (overlay = false) => (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/[0.06] px-3 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-mist/85">A sala</h3>
            <p className="mt-0.5 text-[12px] text-mist/75">
              {members.length} membro{members.length === 1 ? "" : "s"} · {onlineMembers} online
            </p>
          </div>
          {canManage && (
            <IconButton label="Convidar viajantes" onClick={() => setInviteOpen(true)} className="!h-7 !w-7">
              <UserPlus size={12} />
            </IconButton>
          )}
        </div>
        <div className="flex gap-1 rounded-lg border border-white/[0.05] bg-white/[0.02] p-0.5">
          {([
            { key: "members" as const, label: "Membros", icon: Users },
            { key: "sheets" as const, label: "Fichas", icon: BookOpenText },
            ...(canModerate ? [{ key: "moderation" as const, label: "Moderação", icon: Shield }] : []),
          ]).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => { setPanelTab(key); if (overlay) setPanelOpen(true); }}
              className={cn(
                "flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[12px] font-medium transition",
                panelTab === key ? "bg-violet-500/15 text-violet-100" : "text-mist/65 hover:text-silver"
              )}
            >
              <Icon size={10} /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {panelTab === "members" && <div className="space-y-0.5">{members.map(memberRow)}</div>}
        {panelTab === "sheets" && (
          <div className="space-y-2">
            {!isObserver && (
              <button
                onClick={openCreateSheet}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-violet-300/25 bg-violet-500/[0.06] px-3 py-2.5 text-[11px] font-medium text-violet-100/90 transition hover:bg-violet-500/[0.11]"
              >
                <Plus size={11} /> Criar minha ficha
              </button>
            )}

            <div className="relative">
              <Search size={11} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-mist/70" />
              <input
                value={sheetSearch}
                onChange={(event) => setSheetSearch(event.target.value)}
                placeholder="Buscar membro ou personagem..."
                aria-label="Buscar fichas da sala"
                className="w-full rounded-lg border border-white/[0.09] bg-white/[0.05] py-1.5 pl-7 pr-7 text-[11px] text-silver placeholder:text-mist/70 transition focus:border-violet-300/25 focus:bg-white/[0.07] focus:outline-none"
              />
              {sheetSearch && (
                <button
                  onClick={() => setSheetSearch("")}
                  aria-label="Limpar busca de fichas"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-mist/60 transition hover:text-silver"
                >
                  <X size={10} />
                </button>
              )}
            </div>

            {sheets.length > 0 && (
              <p className="px-0.5 text-[11px] uppercase tracking-[0.14em] text-mist/70">
                {sheetGroups.length} {sheetGroups.length === 1 ? "membro" : "membros"} · {visibleSheetCount} {visibleSheetCount === 1 ? "ficha" : "fichas"}
              </p>
            )}

            {sheets.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.09] px-3 py-6 text-center text-[11px] leading-relaxed text-mist/70">
                Nenhuma ficha visível ainda. Crie a sua para registrar seu personagem.
              </p>
            ) : sheetGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/[0.07] px-3 py-6 text-center">
                <SearchX size={16} className="mx-auto text-mist/70" />
                <p className="mt-1.5 text-[11px] leading-relaxed text-mist/65">Nenhuma ficha encontrada para “{sheetSearch.trim()}”.</p>
                <button onClick={() => setSheetSearch("")} className="mt-2 text-[11px] font-medium text-violet-300/80 transition hover:text-violet-200">
                  Limpar busca
                </button>
              </div>
            ) : (
              sheetGroups.map(({ member, sheets: memberSheets }) => {
                const head = memberSheets[0];
                const isSelf = head.user_id === currentUserId;
                const isOpen = isSheetMemberOpen(head.user_id);
                return (
                  <div key={head.user_id} className="overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.018]">
                    <button
                      type="button"
                      onClick={() => toggleSheetMember(head.user_id)}
                      aria-expanded={isOpen}
                      aria-controls={`sheet-group-${head.user_id}`}
                      title={isOpen ? "Recolher fichas" : "Mostrar fichas"}
                      className="flex w-full items-center gap-2 px-2.5 py-2 text-left transition hover:bg-white/[0.03]"
                    >
                      <Avatar
                        reserve="right"
                        username={head.username}
                        src={member?.avatar_url ?? head.avatar_url}
                        frameClass={member?.frame_css_class}
                        frameImage={member?.frame_image_url}
                        position={member?.avatar_framing}
                        size="xs"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-semibold text-silver/90">
                          <HighlightMatch text={head.username} term={sheetSearchTerm} />
                          {isSelf && <span className="ml-1 text-[11px] font-normal text-violet-200/70">você</span>}
                        </span>
                        {head.rpg_name && (
                          <span className="block truncate text-[11px] text-mist/60">
                            <HighlightMatch text={head.rpg_name} term={sheetSearchTerm} />
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[11px] text-mist/60" title={`${memberSheets.length} ficha(s)`}>
                        {memberSheets.length}
                      </span>
                      <ChevronDown size={13} className={cn("shrink-0 text-mist/65 transition-transform", isOpen && "rotate-180")} />
                    </button>
                    {isOpen && (
                      <div id={`sheet-group-${head.user_id}`} className="space-y-0.5 border-t border-white/[0.04] p-1.5">
                        {memberSheets.map((sheet) => {
                          const character = sheetCharacterName(sheet);
                          return (
                            <button
                              key={sheet.id}
                              onClick={() => setSheetDetail(sheet)}
                              className="flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-left transition hover:bg-white/[0.04]"
                            >
                              {sheet.image_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={sheet.image_url} alt="" loading="lazy" className="h-8 w-6 shrink-0 rounded object-cover" />
                              ) : (
                                <BookOpenText size={10} className="shrink-0 text-ice/45" />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[11px] text-silver/90">
                                  <HighlightMatch text={character} term={sheetSearchTerm} />
                                </span>
                                <span className="block truncate text-[11px] text-mist/70">
                                  {sheet.name !== character ? `${sheet.name} · ` : ""}
                                  {sheet.room_id ? "nesta sala" : "todas as salas"} · {timeAgo(sheet.updated_at)}
                                </span>
                              </span>
                              {sheet.is_default && <Star size={9} className="shrink-0 text-gold/60" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
        {panelTab === "moderation" && moderationPanel}
      </div>

      <div className="space-y-1 border-t border-white/[0.06] p-2">
        {isOwner && (
          <>
            <Button variant="ghost" className="w-full !justify-start !text-[11px]" onClick={openSettings}>
              <Settings2 size={12} /> Configurações da sala
            </Button>
            <Button variant="ghost" className="w-full !justify-start !text-[11px]" onClick={copyInvite}>
              <Link2 size={12} /> Copiar link de convite
            </Button>
          </>
        )}
        {!isObserver && (
          <Button variant="ghost" className="w-full !justify-start !text-[11px]" onClick={() => setReportRoomOpen(true)}>
            <Flag size={12} /> Denunciar sala
          </Button>
        )}
        {isObserver && (
          <Button variant="secondary" className="w-full !justify-start !text-[11px]" onClick={joinAsFounder} disabled={joinBusy}>
            {joinBusy ? <Loader2 size={12} className="animate-spin" /> : <LogIn size={12} />} Participar da sala
          </Button>
        )}
        {isOwner && (
          <Button
            variant="ghost"
            className="w-full !justify-start !text-[11px] !text-rose-300/70"
            onClick={() => {
              if (isRoomOwner) setConfirm({ kind: "deleteRoom" });
              else setDeleteReasonOpen(true);
            }}
          >
            <Trash2 size={12} /> Excluir sala
          </Button>
        )}
        {!isRoomOwner && !isObserver && (
          <Button variant="ghost" className="w-full !justify-start !text-[11px] !text-rose-300/70" onClick={() => setConfirm({ kind: "leave" })}>
            <LogOut size={12} /> Sair da sala
          </Button>
        )}
      </div>
    </div>
  );

  const headerStyle = room.background_url
    ? { backgroundImage: `url(${room.background_url})`, backgroundPosition: room.background_position, backgroundSize: "cover" }
    : room.cover_url
      ? { backgroundImage: `url(${room.cover_url})`, backgroundPosition: room.background_position, backgroundSize: "cover" }
      : undefined;

  return (
    <div className="flex h-[calc(100dvh-112px)] flex-col overflow-hidden lg:h-[calc(100dvh-62px)]">
      <header className="relative shrink-0 overflow-hidden border-b border-white/[0.07]">
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#1a1436] via-[#101528] to-[#080c17]"
          style={headerStyle}
        />
        <div
          className="absolute inset-0 bg-[#070a14]"
          style={{ opacity: room.background_url ? room.background_overlay / 110 : 0.55 }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070a14]/90 via-[#070a14]/55 to-[#070a14]/20" />
        <div className="relative flex flex-wrap items-center gap-3 px-3 py-2.5 sm:px-5">
          <Link
            href="/explore"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-mist transition hover:bg-white/[0.07] hover:text-silver"
            aria-label="Voltar para exploração"
          >
            <ArrowLeft size={17} />
          </Link>

          {room.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={room.cover_url} alt="" className="hidden h-10 w-10 shrink-0 rounded-xl border border-white/15 object-cover sm:block" />
          ) : (
            <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.06] font-display text-base text-violet-200/70 sm:grid">
              {room.name.slice(0, 1).toUpperCase()}
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h1 className="break-words font-display text-[17px] font-semibold leading-snug tracking-wide text-white sm:truncate sm:text-lg">{room.name}</h1>
              <span className={cn("chip !gap-1 !px-2 !py-0.5 !text-[10px]", room.is_private ? "text-amber-200/90" : "text-emerald-200/90")}>
                {room.is_private ? <LockKeyhole size={8} /> : <Globe2 size={8} />}
                {room.is_private ? "Privada" : room.join_policy === "request" ? "Aprovação" : "Aberta"}
              </span>
              {selfMember?.role && <span className="chip !px-2 !py-0.5 !text-[10px] text-violet-200/85">{roleLabel(selfMember.role)}</span>}
              {isObserver && (
                <span className="chip !gap-1 !border-gold/20 !bg-gold/[0.08] !px-2 !py-0.5 !text-[10px] text-gold/90">
                  <Shield size={8} /> Modo fundador
                </span>
              )}
            </div>
            <p className="line-clamp-2 break-words text-[13px] text-mist/90 sm:truncate sm:text-[13px]">
              {members.length} viajante{members.length === 1 ? "" : "s"} · {onlineMembers} online · por #{room.owner_username}
              {room.description ? ` · ${room.description}` : ""}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {!isObserver && (
              <IconButton label={favorite ? "Remover dos favoritos" : "Favoritar sala"} onClick={toggleFavorite} disabled={favoriteBusy} className="hidden sm:inline-grid">
                <Star size={15} className={favorite ? "fill-gold text-gold" : ""} />
              </IconButton>
            )}
            <IconButton label="Sub-salas" onClick={() => setSubroomsOpen(true)} className="hidden sm:inline-grid">
              <Layers size={15} />
            </IconButton>
            {canManage && (
              <>
                <IconButton label="Copiar link de convite" onClick={copyInvite} className="hidden sm:inline-grid">
                  <Link2 size={15} />
                </IconButton>
                <IconButton label="Convidar viajantes" onClick={() => setInviteOpen(true)}>
                  <UserPlus size={15} />
                </IconButton>
              </>
            )}
            {isOwner && (
              <IconButton label="Configurações da sala" onClick={openSettings} className="hidden sm:inline-grid">
                <Settings2 size={15} />
              </IconButton>
            )}
            <button
              onClick={() => setPanelOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-3 py-1.5 text-[11px] text-mist transition hover:text-silver xl:hidden"
            >
              <Users size={13} /> {members.length}
            </button>
            <IconButton label="Painel da sala" className="hidden xl:inline-grid" onClick={() => setPanelOpen(true)}>
              <Users size={15} />
            </IconButton>
          </div>
        </div>
      </header>

      {isObserver && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-gold/15 bg-gold/[0.05] px-3 py-2 sm:px-5">
          <Shield size={13} className="shrink-0 text-gold/80" />
          <p className="min-w-0 flex-1 text-[11px] leading-4 text-gold/80">
            <span className="font-semibold text-gold">Modo fundador.</span> Você pode ler, silenciar, banir, apagar mensagens,
            gerenciar sub-salas e excluir a sala. Ninguém é avisado da sua presença.
          </p>
          <button
            type="button"
            onClick={joinAsFounder}
            disabled={joinBusy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gold/25 bg-gold/[0.10] px-3 py-1 text-[11px] font-semibold text-gold transition hover:bg-gold/[0.16] disabled:opacity-50"
          >
            {joinBusy ? <Loader2 size={11} className="animate-spin" /> : <LogIn size={11} />} Participar da sala
          </button>
        </div>
      )}

      <div className="shrink-0 border-b border-white/[0.06] bg-[#070a14]/75">
        <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2 sm:px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => switchSubroom(null)}
            aria-pressed={!activeSubroomId}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition",
              !activeSubroomId
                ? "border-violet-300/25 bg-violet-500/15 text-violet-100"
                : "border-white/[0.07] bg-white/[0.04] text-mist/70 hover:text-silver"
            )}
          >
            <MessageCircle size={11} /> Sala principal
          </button>
          {activeSubrooms.map((subroom) => (
            <button
              key={subroom.id}
              type="button"
              onClick={() => switchSubroom(subroom.id)}
              aria-pressed={activeSubroomId === subroom.id}
              title={subroom.description || subroom.name}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition",
                activeSubroomId === subroom.id
                  ? "border-violet-300/25 bg-violet-500/15 text-violet-100"
                  : "border-white/[0.07] bg-white/[0.02] text-mist/75 hover:text-silver"
              )}
            >
              {subroom.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={subroom.image_url} alt="" className="h-4 w-4 rounded-full object-cover" />
              ) : (
                <DoorOpen size={11} />
              )}
              <span className="max-w-36 truncate">{subroom.name}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={openSubroomModal}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-violet-300/25 bg-violet-500/[0.04] px-2.5 py-1 text-[11px] text-violet-200/70 transition hover:bg-violet-500/[0.1]"
          >
            <Plus size={11} /> <span className="hidden sm:inline">Nova sub-sala</span>
            <span className="sm:hidden">Sub-sala</span>
          </button>
          {isOwner && pendingSubrooms.length > 0 && (
            <button
              type="button"
              onClick={() => setSubroomsOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/20 bg-amber-400/[0.06] px-2.5 py-1 text-[11px] text-amber-200/75 transition hover:bg-amber-400/[0.12]"
            >
              <Clock size={11} /> {pendingSubrooms.length} pendente{pendingSubrooms.length === 1 ? "" : "s"}
            </button>
          )}
          {!isOwner && myPendingSubrooms.length > 0 && (
            <button
              type="button"
              onClick={() => setSubroomsOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/20 bg-amber-400/[0.06] px-2.5 py-1 text-[11px] text-amber-200/75 transition hover:bg-amber-400/[0.12]"
            >
              <Clock size={11} /> {myPendingSubrooms.length} aguardando
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubroomsOpen(true)}
            aria-label="Gerenciar sub-salas"
            title="Gerenciar sub-salas"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/[0.07] bg-white/[0.02] text-mist/70 transition hover:text-silver sm:hidden"
          >
            <Layers size={12} />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col pb-[57px] md:pb-0">
          {activeSubroom && (
            <div className="shrink-0 border-b border-violet-300/10 bg-violet-500/[0.04] px-3 py-2 sm:px-6">
              <div className="mx-auto flex max-w-3xl items-center gap-2.5">
                {activeSubroom.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={activeSubroom.image_url} alt="" className="h-8 w-8 shrink-0 rounded-lg border border-white/10 object-cover" />
                ) : (
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-violet-300/15 bg-violet-500/10 text-violet-200/70">
                    <DoorOpen size={14} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-silver">
                    {activeSubroom.name}
                    <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-violet-200/85">sub-sala</span>
                  </p>
                  {activeSubroom.description && (
                    <p className="line-clamp-1 text-[11px] leading-4 text-mist/70">{activeSubroom.description}</p>
                  )}
                </div>
                {activeSubroom.description && (
                  <button
                    type="button"
                    onClick={() => setSubroomGuide(activeSubroom)}
                    title="Ler o guia da sub-sala"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-mist/70 transition hover:text-silver"
                  >
                    <BookOpenText size={10} /> Guia
                  </button>
                )}
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setSubroomDeleteTarget(activeSubroom)}
                    title="Excluir sub-sala"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-mist/65 transition hover:bg-rose-500/10 hover:text-rose-300"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => switchSubroom(null)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-mist/70 transition hover:text-silver"
                >
                  <ArrowLeft size={10} /> Principal
                </button>
              </div>
            </div>
          )}
          <div
            ref={scrollRef}
            onScroll={(event) => {
              const element = event.currentTarget;
              setNearBottom(element.scrollHeight - element.scrollTop - element.clientHeight < 160);
            }}
            className="chat-scroll chat-bg flex-1 overflow-y-auto px-3 py-4 sm:px-6"
            style={
              activeSubroom?.cover_url
                ? {
                    backgroundImage: `linear-gradient(rgba(7,10,20,.9), rgba(7,10,20,.94)), url(${activeSubroom.cover_url})`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }
                : undefined
            }
          >
            <div className="mx-auto max-w-3xl space-y-1">
              {hasMore && (
                <div className="flex justify-center pb-3">
                  <button
                    onClick={loadOlder}
                    disabled={loadingOlder}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-[#070a14]/70 px-3 py-1.5 text-[11px] text-mist/75 transition hover:text-silver disabled:opacity-50"
                  >
                    {loadingOlder ? <Loader2 size={11} className="animate-spin" /> : null}
                    {loadingOlder ? "Carregando..." : "Carregar mensagens anteriores"}
                  </button>
                </div>
              )}

              {loadingSubroom && (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Loader2 size={22} className="animate-spin text-violet-300/60" />
                  <p className="mt-3 text-[12px] text-mist/65">Abrindo {activeSubroom ? `“${activeSubroom.name}”` : "a sala principal"}...</p>
                </div>
              )}

              {!loadingSubroom && messages.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <span className="grid h-14 w-14 place-items-center rounded-2xl border border-violet-300/15 bg-violet-500/[0.07] text-violet-300/70">
                    {activeSubroom ? <DoorOpen size={22} /> : <Sparkles size={22} />}
                  </span>
                  <h2 className="mt-4 font-display text-lg text-silver">
                    {activeSubroom ? "Uma nova câmara" : "O primeiro capítulo"}
                  </h2>
                  <p className="mt-1 max-w-sm text-sm text-mist/70">
                    {activeSubroom
                      ? `Nenhuma palavra foi dita em “${activeSubroom.name}” ainda. Comece a conversa deste espaço.`
                      : `Nenhuma palavra foi dita em “${room.name}” ainda. Apresente seu personagem e comece a crônica.`}
                  </p>
                  <button
                    onClick={() => composerRef.current?.focus()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-violet-300/25 bg-violet-500/[0.10] px-3.5 py-1.5 text-[12px] text-violet-100 transition hover:bg-violet-500/15"
                  >
                    <MessageCircle size={12} /> Escrever a primeira mensagem
                  </button>
                </div>
              )}

              {!loadingSubroom && renderedMessages.map(({ message, isNewDay, grouped }) => {
                const own = message.author_id === currentUserId;
                const deleted = Boolean(message.deleted_at);
                const pending = message.id.startsWith("temp-");

                if (message.kind === "system") {
                  return (
                    <div key={message.id}>
                      {isNewDay && (
                        <div className="flex items-center gap-3 py-5">
                          <span className="h-px flex-1 bg-white/[0.10]" />
                          <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-mist/85">{dayLabel(message.created_at)}</span>
                          <span className="h-px flex-1 bg-white/[0.10]" />
                        </div>
                      )}
                      <p className="py-1 text-center text-[13px] italic text-mist">{message.content}</p>
                    </div>
                  );
                }

                const canDelete = !deleted && !pending && (own || role === "owner" || isStaff);
                const member = members.find((item) => item.id === message.author_id);
                return (
                  <div key={message.id}>
                    {isNewDay && (
                      <div className="flex items-center gap-3 py-5">
                        <span className="h-px flex-1 bg-white/[0.10]" />
                        <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-mist/85">{dayLabel(message.created_at)}</span>
                        <span className="h-px flex-1 bg-white/[0.10]" />
                      </div>
                    )}
                    <div className={cn("group/message flex gap-2.5", own ? "flex-row-reverse" : "flex-row", isNewDay ? "mt-1" : "")}>
                      <div className="w-9 shrink-0">
                        {!grouped && (
                          <Avatar
                            reserve="right"
                            username={message.username}
                            src={message.avatar_url}
                            frameClass={message.frame_css_class}
                            frameImage={message.frame_image_url}
                            size="sm"
                          />
                        )}
                      </div>
                      <div className={cn("flex min-w-0 max-w-[88%] flex-col sm:max-w-[76%]", own ? "items-end text-right" : "items-start text-left")}>
                        {!grouped && (
                          <div className={cn("mb-1 flex flex-wrap items-baseline gap-2", own ? "justify-end" : "justify-start")}>
                            <Link href={`/profile/${message.username}`} className="text-[14px] font-bold text-white hover:text-violet-200">
                              #{message.username}
                            </Link>
                            {member && (
                              <span className={cn(
                                "text-[12px] uppercase tracking-wider",
                                member.role === "owner" ? "text-gold" : member.role === "admin" ? "text-violet-100" : "text-mist/80"
                              )}>
                                {roleLabel(member.role)}
                              </span>
                            )}
                            <span className="text-[12px] text-mist/80">{formatTime(message.created_at)}</span>
                            {message.kind !== "text" && (
                              <span className={cn(
                                "rounded px-1.5 text-[12px] font-bold uppercase tracking-wider",
                                message.kind === "ic" ? "bg-violet-500/25 text-violet-50" : "bg-white/[0.12] text-mist/85"
                              )}>
                                {kindLabel(message.kind)}
                              </span>
                            )}
                          </div>
                        )}
                        {message.titles && message.titles.length > 0 && !deleted && (
                          <div className={cn("mb-1 flex flex-wrap gap-x-2 gap-y-0.5", own ? "justify-end" : "justify-start")}>
                            {message.titles.map((title) => (
                              <StyledTitle key={title.user_title_id ?? title.id} title={title} className="!text-[11px]" />
                            ))}
                          </div>
                        )}

                        {deleted ? (
                          <div className="inline-block rounded-2xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2 text-[14px] italic text-mist/80">
                            Mensagem removida
                          </div>
                        ) : editingId === message.id ? (
                          <div className="w-full min-w-[240px] rounded-2xl border border-violet-300/20 bg-[#0b0f1d] p-2">
                            <textarea
                              value={editText}
                              onChange={(event) => setEditText(event.target.value)}
                              className="field min-h-20 resize-y !text-[13px]"
                              maxLength={10000}
                              autoFocus
                            />
                            <div className="mt-2 flex justify-end gap-1.5">
                              <button onClick={() => setEditingId(null)} className="rounded-lg px-2.5 py-1 text-[11px] text-mist/65 hover:text-silver">
                                Cancelar
                              </button>
                              <button
                                onClick={() => saveEdit(message)}
                                disabled={savingEdit}
                                className="inline-flex items-center gap-1 rounded-lg bg-violet-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-400 disabled:opacity-50"
                              >
                                {savingEdit ? <Loader2 size={10} className="animate-spin" /> : <Save size={10} />} Salvar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={cn(
                              "rounded-2xl border px-4 py-2.5 text-[17px] leading-relaxed shadow-[0_2px_12px_-6px_rgba(0,0,0,.8)]",
                              message.kind === "ic"
                                ? "border-violet-300/55 bg-[#33245c] font-accent text-[20px] font-semibold italic text-white"
                                : message.kind === "ooc"
                                  ? "border-white/[0.22] bg-[#242e49] font-mono text-[16px] font-semibold text-white"
                                  : "border-white/[0.20] bg-[#27314f] font-semibold text-white",
                              grouped ? (own ? "rounded-tr-md" : "rounded-tl-md") : "",
                              own && "border-violet-300/45",
                              pending && "opacity-85",
                              message.is_highlighted && "ring-1 ring-gold/30 shadow-[0_0_24px_-12px_rgba(212,175,55,.5)]"
                            )}
                          >
                            {message.is_highlighted && (
                              <span className="mb-1 flex items-center gap-1 text-[11px] uppercase tracking-wider text-gold/60">
                                <Star size={8} className="fill-gold/40" /> Destacada
                              </span>
                            )}
                            {message.content && <p className="message-body whitespace-pre-wrap break-words">{message.content}</p>}
                            {message.image_url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={message.image_url}
                                alt="Imagem enviada na sala"
                                className="mt-1 max-h-72 w-full max-w-xs rounded-xl border border-white/10 object-cover"
                                loading="lazy"
                              />
                            )}
                          </div>
                        )}

                        {pending && <span className="mt-0.5 text-[10px] text-mist/60">Enviando...</span>}

                        {!deleted && !pending && editingId !== message.id && (
                          <div className={cn("mt-0.5 flex items-center gap-1 text-[11px] text-mist/70 opacity-0 transition group-hover/message:opacity-100 group-focus-within/message:opacity-100", own ? "justify-end" : "justify-start")}>
                            {message.edited_at && <span className="mr-0.5">editada</span>}
                            {own && (
                              <button
                                onClick={() => { setEditingId(message.id); setEditText(message.content); }}
                                title="Editar mensagem"
                                className="grid h-5 w-5 place-items-center rounded hover:bg-white/[0.06] hover:text-silver"
                              >
                                <Pencil size={9} />
                              </button>
                            )}
                            {canModerate && (
                              <button
                                onClick={() => toggleHighlight(message)}
                                disabled={actionBusy === `highlight:${message.id}`}
                                title={message.is_highlighted ? "Remover destaque" : "Destacar mensagem"}
                                className={cn("grid h-5 w-5 place-items-center rounded hover:bg-gold/10 hover:text-gold", message.is_highlighted && "text-gold/60")}
                              >
                                <Star size={9} />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => setDeleteTarget(message)}
                                title="Excluir mensagem"
                                className="grid h-5 w-5 place-items-center rounded hover:bg-rose-500/10 hover:text-rose-300"
                              >
                                <Trash2 size={9} />
                              </button>
                            )}
                            {!own && (
                              <button
                                onClick={() => setReportMessage(message)}
                                title="Denunciar mensagem"
                                className="grid h-5 w-5 place-items-center rounded hover:bg-amber-500/10 hover:text-amber-200"
                              >
                                <Flag size={9} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          </div>

          {muted && (
            <div className="flex items-center gap-2 border-t border-amber-300/10 bg-amber-500/[0.05] px-4 py-2 text-[11px] text-amber-200/70">
              <VolumeX size={11} /> Você está silenciado nesta sala
              {mutedUntil ? ` até ${formatDateTime(mutedUntil)}` : ""}. Ainda pode ler o que acontece.
            </div>
          )}

          {isObserver ? (
            <div className="border-t border-white/[0.07] bg-[#080b16]/80 px-3 py-2.5 backdrop-blur sm:px-5">
              <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-xl border border-gold/15 bg-gold/[0.04] px-3 py-2.5">
                <Shield size={13} className="shrink-0 text-gold/75" />
                <p className="min-w-0 flex-1 text-[11px] leading-4 text-mist/70">
                  Você está observando em silêncio. Para conversar, entre como membro.
                </p>
                <button
                  type="button"
                  onClick={joinAsFounder}
                  disabled={joinBusy}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gold/25 bg-gold/[0.10] px-3 py-1 text-[11px] font-semibold text-gold transition hover:bg-gold/[0.16] disabled:opacity-50"
                >
                  {joinBusy ? <Loader2 size={11} className="animate-spin" /> : <LogIn size={11} />} Participar
                </button>
              </div>
            </div>
          ) : (
          <div className="border-t border-white/[0.07] bg-[#080b16]/80 px-3 py-2.5 backdrop-blur sm:px-5">
            <div className="mx-auto max-w-3xl">
              {image && (
                <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt="Prévia da imagem" className="h-14 w-14 rounded-lg object-cover" />
                  <span className="flex-1 text-[11px] text-mist/70">Imagem pronta para envio</span>
                  <button onClick={() => setImage(null)} className="grid h-7 w-7 place-items-center rounded-full text-mist/70 hover:bg-white/[0.06] hover:text-silver" aria-label="Remover imagem">
                    <X size={13} />
                  </button>
                </div>
              )}

              <div className="mb-1.5 flex items-center gap-1">
                {([
                  { key: "text" as const, label: "Fala" },
                  { key: "ic" as const, label: "IC" },
                  { key: "ooc" as const, label: "OOC" },
                ]).map((option) => (
                  <button
                    key={option.key}
                    onClick={() => setKind(option.key)}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-semibold uppercase tracking-wider transition",
                      kind === option.key
                        ? option.key === "ic"
                          ? "bg-violet-500/20 text-violet-100"
                          : option.key === "ooc"
                            ? "bg-white/[0.10] text-silver"
                            : "bg-gold/15 text-gold/90"
                        : "text-mist/60 hover:text-silver"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
                <span className="ml-1 text-[11px] text-mist/70">
                  {kind === "ic" ? "Ações e falas no personagem" : kind === "ooc" ? "Conversa fora do personagem" : "Mensagem comum"}
                </span>
              </div>

              <div className="flex items-end gap-2">
                <input
                  ref={imageInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(event) => uploadMessageImage(event.target.files?.[0])}
                />
                <IconButton label="Anexar imagem" onClick={() => imageInput.current?.click()} disabled={uploading || sending || muted}>
                  {uploading ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />}
                </IconButton>
                <textarea
                  ref={composerRef}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    const el = event.currentTarget;
                    el.style.height = "auto";
                    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  maxLength={10000}
                  disabled={muted}
                  placeholder={
                    muted
                      ? "Você não pode falar enquanto estiver silenciado."
                      : activeSubroom
                        ? `Escrever em “${activeSubroom.name}”...`
                        : kind === "ic"
                          ? "Descreva uma ação ou fale no personagem..."
                          : kind === "ooc"
                            ? "Converse fora do personagem..."
                            : "Escreva para a sala..."
                  }
                  className="field max-h-32 min-h-[46px] flex-1 resize-none !py-2.5 !text-[15px] !font-semibold disabled:opacity-50"
                  aria-label="Escreva uma mensagem"
                />
                <button
                  onClick={send}
                  disabled={sending || uploading || muted || (!text.trim() && !image)}
                  className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-[0_10px_30px_-10px_rgba(139,92,246,.8)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Enviar mensagem"
                >
                  {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </div>
              <p className="mt-1 hidden text-right text-[11px] text-mist/65 sm:block">Enter envia · Shift + Enter quebra a linha</p>
            </div>
          </div>
          )}
        </div>

        <aside className="hidden w-80 shrink-0 border-l border-white/[0.07] bg-[#070a14]/55 xl:block">
          {renderPanelContent()}
        </aside>
      </div>

      <Modal open={panelOpen} onClose={() => setPanelOpen(false)} title={room.name} size="sm" description="Membros, fichas, sub-salas e moderação da sala.">
        <div className="max-h-[68vh] -mx-1">{renderPanelContent(true)}</div>
      </Modal>

      <Modal
        open={subroomsOpen}
        onClose={() => setSubroomsOpen(false)}
        title="Sub-salas"
        description={`Espaços internos de “${room.name}” com guia e chat próprios.`}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-mist/65">
              {activeSubrooms.length} ativa{activeSubrooms.length === 1 ? "" : "s"}
              {isOwner && pendingSubrooms.length > 0 ? ` · ${pendingSubrooms.length} pendente${pendingSubrooms.length === 1 ? "" : "s"}` : ""}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setSubroomsOpen(false)}>Fechar</Button>
              <Button onClick={openSubroomModal}>
                <Plus size={14} /> Nova sub-sala
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {activeSubrooms.length === 0 && pendingSubrooms.length === 0 && ownSubroomRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-10 text-center">
              <DoorOpen size={24} className="mx-auto text-violet-300/35" />
              <p className="mt-2 text-[12px] font-medium text-silver/80">Nenhuma sub-sala ainda</p>
              <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-mist/70">
                Crie espaços como “Jardim de trás”, “Cozinha” ou “Quartos”. Cada um tem seu próprio chat e guia.
              </p>
              <Button onClick={openSubroomModal} className="mt-3 !text-xs">
                <Plus size={13} /> Criar a primeira
              </Button>
            </div>
          ) : (
            <>
              <section>
                <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/65">
                  <DoorOpen size={11} /> Ativas
                </h4>
                {activeSubrooms.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-white/[0.07] px-3 py-4 text-center text-[11px] text-mist/70">
                    Nenhuma sub-sala ativa.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeSubrooms.map((subroom) => (
                      <div key={subroom.id} className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.018] p-2.5">
                        {subroom.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={subroom.image_url} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-white/10 object-cover" />
                        ) : (
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-violet-300/12 bg-violet-500/[0.06] text-violet-200/60">
                            <DoorOpen size={16} />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-semibold text-silver/90">{subroom.name}</p>
                          <p className="truncate text-[11px] text-mist/65">
                            por #{subroom.created_by_username}
                            {subroom.description ? ` · ${subroom.description}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSubroomGuide(subroom)}
                          title="Ver guia da sub-sala"
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-mist/65 transition hover:bg-white/[0.06] hover:text-silver"
                        >
                          <BookOpenText size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => switchSubroom(subroom.id)}
                          className={cn(
                            "shrink-0 rounded-full border px-2.5 py-1 text-[11px] transition",
                            activeSubroomId === subroom.id
                              ? "border-violet-300/20 bg-violet-500/10 text-violet-200/70"
                              : "border-white/10 bg-white/[0.03] text-mist/60 hover:text-silver"
                          )}
                        >
                          {activeSubroomId === subroom.id ? "Aberta" : "Entrar"}
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => setSubroomDeleteTarget(subroom)}
                            title="Excluir sub-sala"
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-mist/65 transition hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {isOwner && pendingSubrooms.length > 0 && (
                <section>
                  <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-200/50">
                    <Clock size={11} /> Pedidos aguardando aprovação ({pendingSubrooms.length})
                  </h4>
                  <div className="space-y-2">
                    {pendingSubrooms.map((subroom) => (
                      <div key={subroom.id} className="rounded-xl border border-amber-300/15 bg-amber-400/[0.03] p-3">
                        <div className="flex items-start gap-2.5">
                          {subroom.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={subroom.image_url} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-white/10 object-cover" />
                          ) : (
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-amber-300/15 bg-amber-400/[0.05] text-amber-200/60">
                              <DoorOpen size={16} />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-semibold text-silver/90">{subroom.name}</p>
                            <p className="text-[11px] text-mist/65">
                              pedido de <Link href={`/profile/${subroom.created_by_username}`} className="text-violet-200/60 hover:text-violet-100">#{subroom.created_by_username}</Link> · {timeAgo(subroom.created_at)}
                            </p>
                            {subroom.description && (
                              <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[11px] leading-4 text-mist/65">{subroom.description}</p>
                            )}
                          </div>
                        </div>
                        {subroom.cover_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={subroom.cover_url} alt="" className="mt-2 h-20 w-full rounded-lg border border-white/10 object-cover" />
                        )}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => runSubroomAction("approve", subroom)}
                            disabled={subroomActionBusy === `approve:${subroom.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                          >
                            {subroomActionBusy === `approve:${subroom.id}` ? <Loader2 size={9} className="animate-spin" /> : <Check size={9} />} Aprovar
                          </button>
                          <button
                            type="button"
                            onClick={() => { setSubroomRejectTarget(subroom); setSubroomRejectReason(""); }}
                            className="inline-flex items-center gap-1 rounded-lg bg-white/[0.04] px-2.5 py-1 text-[11px] text-mist transition hover:text-amber-200"
                          >
                            <X size={9} /> Recusar
                          </button>
                          <button
                            type="button"
                            onClick={() => setSubroomDeleteTarget(subroom)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] text-rose-300/60 transition hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            <Trash2 size={9} /> Excluir
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {ownSubroomRequests.length > 0 && (
                <section>
                  <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/65">
                    <Clock size={11} /> Meus pedidos
                  </h4>
                  <div className="space-y-2">
                    {ownSubroomRequests.map((subroom) => (
                      <div key={subroom.id} className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-2.5">
                        <div className="flex items-center gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-semibold text-silver/85">{subroom.name}</p>
                            <p className="text-[11px] text-mist/60">
                              {subroom.status === "pending" ? "Aguardando aprovação do proprietário" : "Pedido recusado"}
                              {subroom.rejection_reason ? ` · ${subroom.rejection_reason}` : ""}
                            </p>
                          </div>
                          <span className={cn("chip shrink-0 !px-2 !py-0.5 !text-[11px]", subroom.status === "pending" ? "text-amber-200/70" : "text-rose-300/60")}>
                            {subroom.status === "pending" ? "Pendente" : "Recusada"}
                          </span>
                          <button
                            type="button"
                            onClick={() => runSubroomAction("cancel", subroom)}
                            disabled={subroomActionBusy === `cancel:${subroom.id}`}
                            title={subroom.status === "pending" ? "Cancelar pedido" : "Remover pedido"}
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-mist/65 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                          >
                            {subroomActionBusy === `cancel:${subroom.id}` ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={subroomModalOpen}
        onClose={() => setSubroomModalOpen(false)}
        title={canCreateSubroomDirect ? "Nova sub-sala" : "Pedir uma sub-sala"}
        description={
          canCreateSubroomDirect
            ? `Crie um espaço interno em “${room.name}”. Ele terá chat e guia próprios.`
            : `Seu pedido será enviado ao proprietário de “${room.name}” para aprovação.`
        }
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSubroomModalOpen(false)} disabled={subroomBusy}>Cancelar</Button>
            <Button onClick={saveSubroom} disabled={subroomBusy || subroomName.trim().length < 3 || Boolean(uploadingSubroom)}>
              {subroomBusy ? <Loader2 size={14} className="animate-spin" /> : canCreateSubroomDirect ? <DoorOpen size={14} /> : <Send size={14} />}
              {subroomBusy ? "Salvando..." : canCreateSubroomDirect ? "Criar sub-sala" : "Enviar pedido"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {!canCreateSubroomDirect && (
            <p className="rounded-xl border border-amber-300/15 bg-amber-400/[0.05] p-3 text-[11px] leading-relaxed text-amber-200/70">
              Membros comuns podem propor sub-salas. O proprietário recebe o pedido e decide se aprova, recusa ou exclui.
            </p>
          )}

          <div>
            <label className="field-label" htmlFor="subroom-name">Nome da sub-sala</label>
            <input
              id="subroom-name"
              value={subroomName}
              onChange={(event) => setSubroomName(event.target.value)}
              maxLength={60}
              minLength={3}
              className="field"
              placeholder="Ex.: Jardim de trás, Cozinha, Quartos..."
            />
            <p className="mt-1.5 text-right text-[11px] text-mist/60">{subroomName.length}/60</p>
          </div>

          <div>
            <label className="field-label" htmlFor="subroom-description">Guia da sub-sala</label>
            <textarea
              id="subroom-description"
              value={subroomDescription}
              onChange={(event) => setSubroomDescription(event.target.value)}
              maxLength={1200}
              className="field min-h-24 resize-y"
              placeholder="Descreva o espaço, o que acontece aqui e como os personagens podem interagir."
            />
            <p className="mt-1.5 text-right text-[11px] text-mist/60">{subroomDescription.length}/1200</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
            <div>
              <span className="field-label">Foto da sub-sala</span>
              <div className="relative h-[86px] w-[86px] overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#1a1436] to-[#0b0f1d]">
                {subroomImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={subroomImage} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="grid h-full w-full place-items-center text-mist/70"><ImagePlus size={20} /></span>
                )}
                {uploadingSubroom === "image" && (
                  <span className="absolute inset-0 grid place-items-center bg-[#070a14]/60"><Loader2 size={16} className="animate-spin text-violet-200" /></span>
                )}
              </div>
              <input
                ref={subroomImageInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => uploadSubroomFile("image", event.target.files?.[0])}
              />
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => subroomImageInput.current?.click()}
                  disabled={Boolean(uploadingSubroom)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-silver hover:bg-white/[0.08] disabled:opacity-50"
                >
                  <ImagePlus size={9} /> Enviar
                </button>
                {subroomImage && (
                  <button type="button" onClick={() => setSubroomImage(null)} className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-mist/65 hover:text-rose-300">
                    Limpar
                  </button>
                )}
              </div>
            </div>

            <div>
              <span className="field-label">Capa do chat</span>
              <div className="relative aspect-[3/1] overflow-hidden rounded-xl border border-white/10 bg-[#0a0e1b]">
                {subroomCover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={subroomCover} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="grid h-full w-full place-items-center text-[11px] text-mist/60">Sem capa</span>
                )}
                {uploadingSubroom === "cover" && (
                  <span className="absolute inset-0 grid place-items-center bg-[#070a14]/60"><Loader2 size={18} className="animate-spin text-violet-200" /></span>
                )}
              </div>
              <input
                ref={subroomCoverInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => uploadSubroomFile("cover", event.target.files?.[0])}
              />
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => subroomCoverInput.current?.click()}
                  disabled={Boolean(uploadingSubroom)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-silver hover:bg-white/[0.08] disabled:opacity-50"
                >
                  <ImagePlus size={9} /> Enviar capa
                </button>
                {subroomCover && (
                  <button type="button" onClick={() => setSubroomCover(null)} className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-mist/65 hover:text-rose-300">
                    Limpar
                  </button>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-mist/60">A capa aparece ao fundo do chat desta sub-sala.</p>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(subroomGuide)}
        onClose={() => setSubroomGuide(null)}
        title={subroomGuide?.name ?? "Guia da sub-sala"}
        description={subroomGuide ? `Guia criado por #${subroomGuide.created_by_username}.` : ""}
        size="md"
        footer={
          <div className="flex justify-end">
            <Button variant="ghost" onClick={() => setSubroomGuide(null)}>Fechar</Button>
          </div>
        }
      >
        {subroomGuide && (
          <div className="space-y-3">
            {subroomGuide.cover_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={subroomGuide.cover_url} alt="" className="h-36 w-full rounded-xl border border-white/10 object-cover" />
            )}
            <div className="flex items-center gap-3">
              {subroomGuide.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={subroomGuide.image_url} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-white/10 object-cover" />
              ) : (
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-violet-300/15 bg-violet-500/[0.07] text-violet-200/70">
                  <DoorOpen size={18} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-silver">{subroomGuide.name}</p>
                <p className="text-[11px] text-mist/65">
                  por #{subroomGuide.created_by_username} · {formatDateTime(subroomGuide.created_at)}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <p className="field-label">Guia</p>
              <p className="whitespace-pre-wrap break-words text-[12px] leading-5 text-mist/70">
                {subroomGuide.description || "Esta sub-sala ainda não tem um guia."}
              </p>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(subroomRejectTarget)}
        onClose={() => setSubroomRejectTarget(null)}
        title="Recusar pedido"
        description={subroomRejectTarget ? `Recusar “${subroomRejectTarget.name}” de #${subroomRejectTarget.created_by_username}.` : ""}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSubroomRejectTarget(null)} disabled={Boolean(subroomActionBusy)}>Cancelar</Button>
            <Button variant="danger" onClick={submitRejectSubroom} disabled={Boolean(subroomActionBusy)}>
              {subroomActionBusy ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />} Recusar pedido
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-[11px] leading-relaxed text-mist/65">O autor receberá uma notificação com o motivo. O motivo é opcional.</p>
          <div>
            <label className="field-label" htmlFor="subroom-reject-reason">Motivo (opcional)</label>
            <textarea
              id="subroom-reject-reason"
              value={subroomRejectReason}
              onChange={(event) => setSubroomRejectReason(event.target.value)}
              maxLength={300}
              className="field min-h-20 resize-y"
              placeholder="Ex.: O espaço ainda não faz parte da história da sala."
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(subroomDeleteTarget)}
        onClose={() => setSubroomDeleteTarget(null)}
        onConfirm={deleteSubroom}
        title="Excluir sub-sala"
        description={subroomDeleteTarget
          ? `“${subroomDeleteTarget.name}” será removida para todos, junto com o guia e as mensagens do chat. Esta ação não pode ser desfeita.`
          : ""}
        confirmLabel="Excluir"
        danger
        loading={Boolean(subroomDeleteTarget) && subroomActionBusy === `delete:${subroomDeleteTarget?.id}`}
      />

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Configurações da sala"
        description="Identidade, aparência, privacidade e limite de participantes."
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSettingsOpen(false)} disabled={settingsBusy}>Cancelar</Button>
            <Button onClick={saveSettings} disabled={settingsBusy || sName.trim().length < 3}>
              {settingsBusy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Salvar
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
            <div className="space-y-2">
              <span className="field-label">Capa</span>
              <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#1a1436] to-[#0b0f1d]">
                {sCover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sCover} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="grid h-full w-full place-items-center text-[11px] text-mist/60">Sem capa</span>
                )}
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => coverInput.current?.click()}
                  disabled={uploadingSetting === "cover"}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[11px] text-silver hover:bg-white/[0.08] disabled:opacity-50"
                >
                  {uploadingSetting === "cover" ? <Loader2 size={10} className="animate-spin" /> : <ImagePlus size={10} />} Enviar
                </button>
                {sCover && (
                  <button onClick={() => setSCover(null)} className="rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-mist/65 hover:text-rose-300">
                    Limpar
                  </button>
                )}
              </div>
              <input
                ref={coverInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => uploadSetting("cover", event.target.files?.[0])}
              />
            </div>

            <div className="space-y-3">
              <div>
                <label className="field-label" htmlFor="room-name">Nome da sala</label>
                <input id="room-name" value={sName} onChange={(event) => setSName(event.target.value)} minLength={3} maxLength={60} className="field" />
              </div>
              <div>
                <label className="field-label" htmlFor="room-description">Descrição</label>
                <textarea id="room-description" value={sDescription} onChange={(event) => setSDescription(event.target.value)} maxLength={1200} className="field min-h-24 resize-y" />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-3">
            <p className="field-label">Fundo da sala</p>
            <div className="relative mt-2 aspect-[3/1] overflow-hidden rounded-lg border border-white/10 bg-[#0a0e1b]">
              {sBackground ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sBackground} alt="" className="h-full w-full object-cover" style={{ objectPosition: sPosition }} />
              ) : (
                <span className="grid h-full w-full place-items-center text-[11px] text-mist/60">Sem imagem de fundo</span>
              )}
              <span className="pointer-events-none absolute inset-0 bg-[#070a14]" style={{ opacity: sOverlay / 110 }} />
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <button
                onClick={() => backgroundInput.current?.click()}
                disabled={uploadingSetting === "background"}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-silver hover:bg-white/[0.08] disabled:opacity-50"
              >
                {uploadingSetting === "background" ? <Loader2 size={10} className="animate-spin" /> : <ImagePlus size={10} />} Enviar fundo
              </button>
              {sBackground && (
                <button onClick={() => setSBackground(null)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-mist/65 hover:text-rose-300">
                  Limpar
                </button>
              )}
              <div className="min-w-40 flex-1">
                <label className="field-label !mb-1" htmlFor="overlay">Escurecimento: {sOverlay}%</label>
                <input id="overlay" type="range" min={0} max={90} step={5} value={sOverlay} onChange={(event) => setSOverlay(Number(event.target.value))} className="w-full accent-violet-500" />
              </div>
              <div>
                <label className="field-label" htmlFor="bg-position">Posição</label>
                <select id="bg-position" value={sPosition} onChange={(event) => setSPosition(event.target.value)} className="field w-28 !py-1.5 !text-[11px]">
                  <option value="center">Centro</option>
                  <option value="top">Topo</option>
                  <option value="bottom">Base</option>
                  <option value="left">Esquerda</option>
                  <option value="right">Direita</option>
                </select>
              </div>
            </div>
            <input
              ref={backgroundInput}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(event) => uploadSetting("background", event.target.files?.[0])}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="join-policy">Política de entrada</label>
              <select id="join-policy" value={sPrivate ? "invite_only" : sPolicy} onChange={(event) => setSPolicy(event.target.value)} disabled={sPrivate} className="field text-xs disabled:opacity-50">
                <option value="open">Aberta</option>
                <option value="request">Requer aprovação</option>
                <option value="invite_only">Somente por convite</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="max-members">Limite de membros</label>
              <input id="max-members" type="number" min={2} max={500} value={sMax} onChange={(event) => setSMax(Number(event.target.value))} className="field text-xs" />
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.015] p-3 text-[11px] text-mist/60">
            <input type="checkbox" checked={sPrivate} onChange={(event) => setSPrivate(event.target.checked)} className="mt-0.5 accent-violet-500" />
            <span>
              <strong className="block text-silver">Sala privada</strong>
              Salas privadas só podem ser acessadas por link de convite. A política de entrada é fixada em “somente por convite”.
            </span>
          </label>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-3">
            <p className="field-label">Identificação e convite</p>
            <div className="mt-1 space-y-1 text-[11px] text-mist/75">
              <p>ID público: <span className="font-mono text-silver/70">{room.public_id}</span></p>
              <p className="truncate">Link de convite: <span className="font-mono text-violet-300/60">{room.invite_code}</span></p>
            </div>
            <button onClick={copyInvite} className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-silver hover:bg-white/[0.08]">
              <Copy size={10} /> Copiar link
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Convidar viajantes"
        description="Busque por nome ou personagem. O convite aparecerá nas notificações do viajante."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setInviteOpen(false)} disabled={inviting}>Cancelar</Button>
            <Button onClick={sendInvites} disabled={inviting || !inviteSelected.length}>
              {inviting ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />} Enviar convites
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <UserPicker
            selected={inviteSelected}
            onToggle={(pick) =>
              setInviteSelected((current) =>
                current.some((item) => item.id === pick.id)
                  ? current.filter((item) => item.id !== pick.id)
                  : [...current, pick]
              )
            }
            excludeIds={members.map((member) => member.id)}
            autoFocus
          />
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-3">
            <p className="text-[11px] text-mist/70">Também pode compartilhar o link direto:</p>
            <button onClick={copyInvite} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-violet-300/20 bg-violet-500/[0.08] px-2.5 py-1.5 text-[11px] text-violet-200 hover:bg-violet-500/15">
              <Link2 size={10} /> Copiar link de convite
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={sheetModalOpen}
        onClose={() => setSheetModalOpen(false)}
        title={editingSheet ? "Editar ficha" : "Nova ficha"}
        description={sheetPublic
          ? "A ficha ficará pública: aparece no seu perfil e em todas as salas que você participa."
          : `A ficha ficará vinculada a “${room.name}” e visível apenas aos membros dela.`}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSheetModalOpen(false)} disabled={sheetBusy}>Cancelar</Button>
            <Button onClick={saveSheet} disabled={sheetBusy || !sheetName.trim()}>
              {sheetBusy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Salvar ficha
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <label
              className={cn(
                "cursor-pointer rounded-xl border px-3 py-2.5 transition",
                !sheetPublic ? "border-violet-300/30 bg-violet-500/[0.07]" : "border-white/[0.07] bg-white/[0.02] hover:border-white/15"
              )}
            >
              <input type="radio" name="sheet-visibility" checked={!sheetPublic} onChange={() => setSheetPublic(false)} className="sr-only" />
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-silver">
                <LockKeyhole size={11} className="text-ice/60" /> Apenas nesta sala
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-mist/70">Visível somente para os membros desta sala.</span>
            </label>
            <label
              className={cn(
                "cursor-pointer rounded-xl border px-3 py-2.5 transition",
                sheetPublic ? "border-violet-300/30 bg-violet-500/[0.07]" : "border-white/[0.07] bg-white/[0.02] hover:border-white/15"
              )}
            >
              <input type="radio" name="sheet-visibility" checked={sheetPublic} onChange={() => setSheetPublic(true)} className="sr-only" />
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-silver">
                <Globe2 size={11} className="text-ice/60" /> Pública para todas as salas
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-mist/70">Aparece no seu perfil e nas fichas de todas as salas.</span>
            </label>
          </div>
          <div>
            <label className="field-label" htmlFor="sheet-name">Nome da ficha</label>
            <input id="sheet-name" value={sheetName} onChange={(event) => setSheetName(event.target.value)} maxLength={60} className="field" />
          </div>
          <SheetEditor
            content={sheetContent}
            onContentChange={setSheetContent}
            imageUrl={sheetImage}
            onImageUrlChange={setSheetImage}
            backgroundUrl={sheetBackground}
            onBackgroundUrlChange={setSheetBackground}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(sheetDetail)}
        onClose={() => setSheetDetail(null)}
        leading={
          sheetDetail ? (
            <SheetPortrait src={sheetDetail.image_url} name={sheetCharacterName(sheetDetail)} />
          ) : null
        }
        title={sheetDetail ? sheetCharacterName(sheetDetail) : "Ficha"}
        description={sheetDetail
          ? `Ficha de #${sheetDetail.username}${sheetDetail.name !== sheetCharacterName(sheetDetail) ? ` · ${sheetDetail.name}` : ""}`
          : ""}
        size="lg"
        footer={
          sheetDetail ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/profile/${sheetDetail.username}`}
                onClick={() => setSheetDetail(null)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-mist transition hover:text-silver"
              >
                <ArrowUpRight size={12} /> Ver perfil
              </Link>
              <div className="ml-auto flex items-center gap-2">
                {sheetDetail.user_id === currentUserId && (
                  <>
                    <Button variant="secondary" onClick={() => openEditSheet(sheetDetail)} className="!text-xs">
                      <Pencil size={12} /> Editar
                    </Button>
                    <Button variant="ghost" onClick={() => setSheetDeleteTarget(sheetDetail)} className="!text-xs !text-rose-300/70">
                      <Trash2 size={12} /> Excluir
                    </Button>
                  </>
                )}
              </div>
            </div>
          ) : null
        }
      >
        {sheetDetail && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <Avatar
                reserve="right"
                username={sheetDetail.username}
                src={sheetDetailMember?.avatar_url ?? sheetDetail.avatar_url}
                frameClass={sheetDetailMember?.frame_css_class}
                frameImage={sheetDetailMember?.frame_image_url}
                position={sheetDetailMember?.avatar_framing}
                presence={sheetDetailMember?.presence}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <Link href={`/profile/${sheetDetail.username}`} onClick={() => setSheetDetail(null)} className="block truncate text-sm font-semibold text-silver transition hover:text-white">
                  #{sheetDetail.username}
                </Link>
                {sheetDetail.rpg_name && <p className="truncate text-[11px] text-mist/75">{sheetDetail.rpg_name}</p>}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="chip !gap-1 !px-2 !py-0.5 !text-[11px]">
                    {sheetDetail.room_id ? <LockKeyhole size={8} /> : <Globe2 size={8} />}
                    {sheetDetail.room_id ? "Nesta sala" : "Todas as salas"}
                  </span>
                  {sheetDetail.is_default && (
                    <span className="chip !gap-1 !px-2 !py-0.5 !text-[11px] text-gold/70"><Star size={8} /> Padrão</span>
                  )}
                  {sheetDetailMember && (
                    <span className={cn("chip !px-2 !py-0.5 !text-[11px]", sheetDetailMember.presence === "online" ? "text-emerald-300/70" : "text-mist/70")}>
                      {getPresenceLabel(sheetDetailMember.presence)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <SheetDocument
              content={sheetDetail.content}
              data={sheetDetail.data}
              backgroundUrl={sheetDetail.background_url}
            />

            <p className="text-[11px] text-mist/75">Atualizada em {formatDateTime(sheetDetail.updated_at)}</p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(sheetDeleteTarget)}
        onClose={() => setSheetDeleteTarget(null)}
        onConfirm={() => sheetDeleteTarget && deleteSheet(sheetDeleteTarget)}
        title="Excluir ficha"
        description={sheetDeleteTarget
          ? `A ficha “${sheetCharacterName(sheetDeleteTarget)}” será removida ${sheetDeleteTarget.room_id ? "desta sala" : "do seu perfil e de todas as salas"}.`
          : ""}
        confirmLabel="Excluir"
        danger
        loading={Boolean(sheetDeleteTarget) && actionBusy === `sheet:${sheetDeleteTarget?.id}`}
      />

      <Modal
        open={Boolean(warnTarget)}
        onClose={() => setWarnTarget(null)}
        title="Aplicar advertência"
        description={warnTarget ? `Advertir #${warnTarget.username} em “${room.name}”.` : ""}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setWarnTarget(null)} disabled={warnBusy}>Cancelar</Button>
            <Button onClick={submitWarn} disabled={warnBusy || warnReason.trim().length < 3}>
              {warnBusy ? <Loader2 size={14} className="animate-spin" /> : <AlertTriangle size={14} />} Advertir
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-[11px] leading-relaxed text-mist/65">
            A advertência é registrada no histórico da sala. {!isOwner && "Administradores podem advertir o mesmo membro apenas uma vez a cada 24 horas."}
            {" "}Três advertências válidas permitem banimento por administradores.
          </p>
          <div>
            <label className="field-label" htmlFor="warn-reason">Motivo</label>
            <textarea id="warn-reason" value={warnReason} onChange={(event) => setWarnReason(event.target.value)} minLength={3} maxLength={500} className="field min-h-24 resize-y" placeholder="Descreva a conduta observada..." />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(muteTarget)}
        onClose={() => setMuteTarget(null)}
        title="Silenciar participante"
        description={muteTarget ? `#${muteTarget.username} não poderá falar até o silenciamento terminar.` : ""}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMuteTarget(null)} disabled={muteBusy}>Cancelar</Button>
            <Button onClick={submitMute} disabled={muteBusy}>
              {muteBusy ? <Loader2 size={14} className="animate-spin" /> : <VolumeX size={14} />} Silenciar
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="field-label" htmlFor="mute-duration">Duração</label>
            <select id="mute-duration" value={muteMinutes} onChange={(event) => setMuteMinutes(Number(event.target.value))} className="field text-xs">
              <option value={5}>5 minutos</option>
              <option value={15}>15 minutos</option>
              <option value={60}>1 hora</option>
              <option value={360}>6 horas</option>
              <option value={1440}>24 horas</option>
              <option value={10080}>7 dias</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="mute-reason">Motivo (opcional)</label>
            <input id="mute-reason" value={muteReason} onChange={(event) => setMuteReason(event.target.value)} maxLength={300} className="field" />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(banTarget)}
        onClose={() => setBanTarget(null)}
        title="Banir da sala"
        description={banTarget ? `#${banTarget.username} será removido(a) e não poderá voltar enquanto o banimento durar.` : ""}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setBanTarget(null)} disabled={banBusy}>Cancelar</Button>
            <Button variant="danger" onClick={submitBan} disabled={banBusy || banReason.trim().length < 3}>
              {banBusy ? <Loader2 size={14} className="animate-spin" /> : <Ban size={14} />} Banir
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {!isOwner && (
            <p className="rounded-xl border border-amber-300/15 bg-amber-400/[0.05] p-3 text-[11px] leading-relaxed text-amber-200/70">
              Como administrador, o banimento exige 3 advertências válidas contra este membro. O proprietário pode banir diretamente.
            </p>
          )}
          <div>
            <label className="field-label" htmlFor="ban-duration">Duração</label>
            <select id="ban-duration" value={banHours} onChange={(event) => setBanHours(Number(event.target.value))} className="field text-xs">
              <option value={0}>Permanente</option>
              <option value={24}>24 horas</option>
              <option value={72}>72 horas</option>
              <option value={168}>7 dias</option>
              <option value={720}>30 dias</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="ban-reason">Motivo</label>
            <textarea id="ban-reason" value={banReason} onChange={(event) => setBanReason(event.target.value)} minLength={3} maxLength={500} className="field min-h-24 resize-y" placeholder="Explique o motivo do banimento..." />
          </div>
        </div>
      </Modal>

      <Modal
        open={deleteReasonOpen}
        onClose={() => {
          if (deleteRoomBusy) return;
          setDeleteReasonOpen(false);
          setDeleteReason("");
        }}
        title="Excluir sala como fundador"
        description={isRoomOwner ? "Esta ação encerra a sala para todos." : `A sala “${room.name}” pertence a #${room.owner_username}.`}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setDeleteReasonOpen(false);
                setDeleteReason("");
              }}
              disabled={deleteRoomBusy}
            >
              Cancelar
            </Button>
            <Button variant="danger" onClick={deleteRoomAsFounder} disabled={deleteRoomBusy || deleteReason.trim().length < 10}>
              {deleteRoomBusy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Excluir sala
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-rose-300/15 bg-rose-500/[0.05] p-3 text-[11px] leading-5 text-rose-100/70">
            A sala será encerrada para todos os membros. O proprietário receberá uma notificação com o motivo informado.
            Sua presença permanece silenciosa para a sala.
          </div>
          <div>
            <label className="field-label" htmlFor="delete-room-reason">Motivo da exclusão</label>
            <textarea
              id="delete-room-reason"
              value={deleteReason}
              onChange={(event) => setDeleteReason(event.target.value)}
              minLength={10}
              maxLength={600}
              className="field min-h-28 resize-y"
              placeholder="Explique o que foi encontrado nesta sala e por que ela está sendo encerrada..."
              autoFocus
            />
            <p className="mt-1 text-right text-[10px] text-mist/45">{deleteReason.trim().length}/600 · mínimo 10</p>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={confirmAction}
        title={
          confirm?.kind === "leave"
            ? "Sair da sala"
            : confirm?.kind === "deleteRoom"
              ? "Excluir sala"
              : confirm?.kind === "kick"
                ? "Remover da sala"
                : "Transferir propriedade"
        }
        description={
          confirm?.kind === "leave"
            ? "Você deixará de ver as mensagens e membros desta sala. Poderá entrar novamente se a política permitir."
            : confirm?.kind === "deleteRoom"
              ? "A sala será encerrada para todos os membros. Esta ação não pode ser desfeita."
              : confirm?.kind === "kick"
                ? `#${confirm.member.username} perderá acesso à sala e poderá entrar novamente se a política permitir.`
                : confirm?.kind === "transfer"
                  ? `#${confirm.member.username} se tornará proprietário(a) e você passará a administração.`
                  : ""
        }
        confirmLabel={confirm?.kind === "transfer" ? "Transferir" : confirm?.kind === "leave" ? "Sair" : "Confirmar"}
        danger={confirm?.kind !== "transfer"}
        loading={confirmBusy}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={removeMessage}
        title="Excluir mensagem"
        description="A mensagem será removida para todos os membros e não poderá ser recuperada."
        confirmLabel="Excluir"
        danger
        loading={deleting}
      />

      {reportMessage && (
        <ReportDialog
          open={Boolean(reportMessage)}
          onClose={() => setReportMessage(null)}
          targetType="room_message"
          targetId={reportMessage.id}
          targetLabel={`mensagem de #${reportMessage.username} em “${room.name}”`}
        />
      )}

      {reportMember && (
        <ReportDialog
          open={Boolean(reportMember)}
          onClose={() => setReportMember(null)}
          targetType="user"
          targetId={reportMember.id}
          targetLabel={`#${reportMember.username}`}
        />
      )}

      {reportRoomOpen && (
        <ReportDialog
          open={reportRoomOpen}
          onClose={() => setReportRoomOpen(false)}
          targetType="room"
          targetId={room.id}
          targetLabel={`a sala “${room.name}”`}
        />
      )}
    </div>
  );
}
