import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  ImagePlus,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { ChangeEvent, DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { hasSupabaseConfig, supabase } from "./supabaseClient";

type Status =
  | "Pendiente"
  | "Aprobada"
  | "Pedido de cambios"
  | "Cambios realizados";
type Group = string;

type PhotoRequest = {
  id: string;
  title: string;
  group: Group;
  channels: string[];
  status: Status;
  image?: string;
  sharepointUrl?: string;
  updatedAt: string;
  notes?: string;
  comments?: CommentItem[];
};

type CommentItem = {
  id: number;
  author: string;
  text: string;
  createdAt: string;
  createdAtRaw?: string;
  resolved?: boolean;
};

const channels = [
  "Web Home",
  "Web General",
  "News",
  "Paid Grande",
  "Paid Chica",
  "Videos",
  "Otros",
];

const groups: Group[] = [
  "GENERAL",
  "MOMENTOS",
  "ESPECIALES",
  "CATEGORIAS POR PORCENTAJE",
  "CATEGORIAS POR PUNTO DE PRECIO",
  "CONNECTIF (NEWSLETTERS)",
  "ACCIONES BANCARIAS",
  "ACCIONES EXTRA",
];

const catalog: Record<Group, string[]> = {
  GENERAL: ["Previa", "Hot Sale", "Hot Week"],
  MOMENTOS: [
    "Lanzamiento Hot Sale",
    "Hot Sale Ultimo Dia",
    "Hot Sale Ultimas Horas",
    "Lanzamiento Hot Week",
    "Hot Week Ultimo Dia",
    "Hot Week Ultimas Horas",
    "Hot Days Locales",
  ],
  ESPECIALES: [
    "Megaofertas Hot Sale",
    "Ofertas Bomba Hot Sale",
    "Megaofertas Hot Week",
    "Ofertas Bomba Hot Week",
  ],
  "CATEGORIAS POR PORCENTAJE": [
    "Juegos de sabanas hasta 40%",
    "Acolchados hasta 40",
    "Decoracion hasta 40",
    "Mantas y frazadas hasta 50",
    "Juego de toallas hasta 30",
  ],
  "CATEGORIAS POR PUNTO DE PRECIO": ["Sabanas desde $XX.XXX"],
  "CONNECTIF (NEWSLETTERS)": [
    "Carro abandonado",
    "Carro abandonado comun",
    "Welcome",
    "Remarketing",
    "Retira tu pedido",
    "Envios demorados",
  ],
  "ACCIONES BANCARIAS": ["Modo Hot Sale", "Modo Hot Week"],
  "ACCIONES EXTRA": [
    "10% extra en acolchados o cubrecamas o frazadas o nordicas",
    "2 al 70% off en todo sabanas",
    "2 al 70% off en toallas",
    "20% extra en acolchados por dos horas",
    "10% adicional en productos para kids y linea bebe",
    "10% adicional en sabanas solamente por unas horas",
    "10% adicional en sabanas estampadas por unas horas",
  ],
};

const seedRequests: PhotoRequest[] = groups.flatMap((group, groupIndex) =>
  catalog[group].map((title, itemIndex) => ({
    id: `seed-${groupIndex}-${itemIndex}`,
    title,
    group,
    channels: [],
    status: "Pendiente",
    updatedAt: "Sin actividad",
    comments: [],
  })),
);

type CampaignRow = {
  id: string;
  name: string;
  brand: string | null;
};

type RequestRow = {
  id: string;
  campaign_id: string | null;
  title: string;
  group_name: string;
  status: Status;
  image_url: string | null;
  sharepoint_url: string | null;
  updated_at: string | null;
};

type ChannelRow = {
  request_id: string;
  channel: string;
};

type CommentRow = {
  id: string;
  request_id: string;
  author: string | null;
  body: string;
  resolved: boolean | null;
  created_at: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "Sin actividad";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function mapRowsToRequests(
  requestRows: RequestRow[],
  channelRows: ChannelRow[],
  commentRows: CommentRow[],
): PhotoRequest[] {
  return requestRows.map((row) => ({
    id: row.id,
    title: row.title,
    group: row.group_name,
    channels: channelRows
      .filter((channel) => channel.request_id === row.id)
      .map((channel) => channel.channel),
    status: row.status,
    image: row.image_url ?? undefined,
    sharepointUrl: row.sharepoint_url ?? undefined,
    updatedAt: formatDate(row.updated_at),
    comments: commentRows
      .filter((comment) => comment.request_id === row.id)
      .map((comment) => ({
        id: Number(new Date(comment.created_at ?? Date.now()).getTime()),
        author: comment.author ?? "Admin",
        text: comment.body,
        createdAt: formatDate(comment.created_at),
        createdAtRaw: comment.created_at ?? undefined,
        resolved: Boolean(comment.resolved),
      })),
  }));
}

function App() {
  const [requests, setRequests] = useState(seedRequests);
  const [selectedId, setSelectedId] = useState(seedRequests[0].id);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [groupFilter, setGroupFilter] = useState("Todos");
  const [query, setQuery] = useState("");
  const [panelMode, setPanelMode] = useState<"detail" | "create">("detail");
  const [viewMode, setViewMode] = useState<"board" | "activity">("board");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftGroup, setDraftGroup] = useState<Group>("MOMENTOS");
  const [draftUrl, setDraftUrl] = useState("");
  const [draftChannels, setDraftChannels] = useState<string[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentFocus, setCommentFocus] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(hasSupabaseConfig);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [uploadingIds, setUploadingIds] = useState<string[]>([]);
  const [activeUser, setActiveUser] = useState(() => {
    try {
      return window.localStorage.getItem("ok-foto-active-user") || "Admin";
    } catch {
      return "Admin";
    }
  });
  const [groupOrder, setGroupOrder] = useState<Group[]>(() => {
    try {
      const stored = window.localStorage.getItem("ok-foto-group-order");
      return stored ? JSON.parse(stored) : groups;
    } catch {
      return groups;
    }
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Group[]>([]);
  const [newGroupName, setNewGroupName] = useState("");
  const [lastActivitySeenAt, setLastActivitySeenAt] = useState(() => {
    try {
      return Number(window.localStorage.getItem("ok-foto-last-activity-seen-at") ?? 0);
    } catch {
      return 0;
    }
  });

  const selected = requests.find((request) => request.id === selectedId) ?? requests[0];

  const boardGroups = useMemo(() => {
    const requestGroups = Array.from(new Set(requests.map((request) => request.group)));
    return [...groupOrder, ...requestGroups.filter((group) => !groupOrder.includes(group))];
  }, [groupOrder, requests]);

  const activityItems = useMemo(() => {
    return requests
      .flatMap((request) =>
        (request.comments ?? []).map((comment) => ({
          ...comment,
          requestId: request.id,
          requestTitle: request.title,
          requestGroup: request.group,
        })),
      )
      .sort((a, b) => {
        const dateA = a.createdAtRaw ? new Date(a.createdAtRaw).getTime() : a.id;
        const dateB = b.createdAtRaw ? new Date(b.createdAtRaw).getTime() : b.id;
        return dateB - dateA;
      });
  }, [requests]);

  const unreadActivityCount = useMemo(() => {
    return activityItems.filter((item) => {
      const timestamp = item.createdAtRaw ? new Date(item.createdAtRaw).getTime() : item.id;
      return timestamp > lastActivitySeenAt;
    }).length;
  }, [activityItems, lastActivitySeenAt]);

  useEffect(() => {
    window.localStorage.setItem("ok-foto-group-order", JSON.stringify(groupOrder));
  }, [groupOrder]);

  useEffect(() => {
    window.localStorage.setItem("ok-foto-active-user", activeUser.trim() || "Admin");
  }, [activeUser]);

  useEffect(() => {
    if (viewMode !== "activity") return;
    const nextSeenAt = Date.now();
    setLastActivitySeenAt(nextSeenAt);
    window.localStorage.setItem("ok-foto-last-activity-seen-at", String(nextSeenAt));
  }, [viewMode, activityItems.length]);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;

    const loadFromSupabase = async () => {
      setIsLoading(true);
      setSyncError(null);

      try {
        let { data: campaign, error: campaignError } = await client
          .from("ok_foto_campaigns")
          .select("id,name,brand")
          .eq("name", "Hot Sale 2026")
          .eq("brand", "Arredo")
          .maybeSingle<CampaignRow>();

        if (campaignError) throw campaignError;

        if (!campaign) {
          const { data: createdCampaign, error: createCampaignError } = await client
            .from("ok_foto_campaigns")
            .insert({ name: "Hot Sale 2026", brand: "Arredo" })
            .select("id,name,brand")
            .single<CampaignRow>();

          if (createCampaignError) throw createCampaignError;
          campaign = createdCampaign;
        }

        if (!campaign) throw new Error("No se pudo crear la campana inicial.");

        const activeCampaignId = campaign.id;
        setCampaignId(activeCampaignId);

        let { data: requestRows, error: requestsError } = await client
          .from("ok_foto_requests")
          .select("id,campaign_id,title,group_name,status,image_url,sharepoint_url,updated_at")
          .eq("campaign_id", activeCampaignId)
          .order("created_at", { ascending: true })
          .returns<RequestRow[]>();

        if (requestsError) throw requestsError;

        if (!requestRows || requestRows.length === 0) {
          const { data: seededRows, error: seedError } = await client
            .from("ok_foto_requests")
            .insert(
              seedRequests.map((request) => ({
                campaign_id: activeCampaignId,
                title: request.title,
                group_name: request.group,
                status: "Pendiente",
              })),
            )
            .select("id,campaign_id,title,group_name,status,image_url,sharepoint_url,updated_at")
            .returns<RequestRow[]>();

          if (seedError) throw seedError;
          requestRows = seededRows ?? [];
        }

        const requestIds = requestRows.map((request) => request.id);

        const [{ data: channelRows, error: channelsError }, { data: commentRows, error: commentsError }] =
          await Promise.all([
            requestIds.length
              ? client
                  .from("ok_foto_request_channels")
                  .select("request_id,channel")
                  .in("request_id", requestIds)
                  .returns<ChannelRow[]>()
              : Promise.resolve({ data: [], error: null }),
            requestIds.length
              ? client
                  .from("ok_foto_comments")
                  .select("id,request_id,author,body,resolved,created_at")
                  .in("request_id", requestIds)
                  .order("created_at", { ascending: true })
                  .returns<CommentRow[]>()
              : Promise.resolve({ data: [], error: null }),
          ]);

        if (channelsError) throw channelsError;
        if (commentsError) throw commentsError;

        const nextRequests = mapRowsToRequests(requestRows, channelRows ?? [], commentRows ?? []);
        setRequests(nextRequests);
        setSelectedId(nextRequests[0]?.id ?? "");
      } catch (error) {
        console.error(error);
        setSyncError("No se pudo sincronizar con Supabase. Reviso permisos o tablas.");
      } finally {
        setIsLoading(false);
      }
    };

    void loadFromSupabase();
  }, []);

  const filteredRequests = useMemo(() => {
    return requests.filter((request) => {
      const matchesStatus =
        statusFilter === "Todos" ||
        (statusFilter === "Con foto" ? Boolean(request.image) : request.status === statusFilter);
      const matchesGroup = groupFilter === "Todos" || request.group === groupFilter;
      const matchesQuery = request.title.toLowerCase().includes(query.toLowerCase());
      return matchesStatus && matchesGroup && matchesQuery;
    });
  }, [groupFilter, query, requests, statusFilter]);

  const updateRequest = async (id: string, patch: Partial<PhotoRequest>) => {
    setRequests((current) =>
      current.map((request) => (request.id === id ? { ...request, ...patch } : request)),
    );

    if (!supabase || id.startsWith("seed-")) return;

    const dbPatch: Record<string, string | null> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.group !== undefined) dbPatch.group_name = patch.group;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.image !== undefined) dbPatch.image_url = patch.image ?? null;
    if (patch.sharepointUrl !== undefined) dbPatch.sharepoint_url = patch.sharepointUrl ?? null;

    const { error } = await supabase.from("ok_foto_requests").update(dbPatch).eq("id", id);
    if (error) {
      console.error(error);
      setSyncError("No se pudo guardar el cambio en Supabase.");
    }

    if (!patch.channels) return;

    const { error: deleteError } = await supabase
      .from("ok_foto_request_channels")
      .delete()
      .eq("request_id", id);

    if (deleteError) {
      console.error(deleteError);
      setSyncError("No se pudieron actualizar las etiquetas.");
      return;
    }

    if (patch.channels.length === 0) return;

    const { error: insertError } = await supabase.from("ok_foto_request_channels").insert(
      patch.channels.map((channel) => ({
        request_id: id,
        channel,
      })),
    );

    if (insertError) {
      console.error(insertError);
      setSyncError("No se pudieron guardar las etiquetas.");
    }
  };

  const recordActivity = async (id: string, text: string) => {
    const author = activeUser.trim() || "Admin";
    const createdAt = new Date().toISOString();

    setRequests((current) =>
      current.map((request) =>
        request.id === id
          ? {
              ...request,
              comments: [
                ...(request.comments ?? []),
                {
                  id: Date.now(),
                  author,
                  text,
                  createdAt: "Recien",
                  createdAtRaw: createdAt,
                },
              ],
              notes: text,
              updatedAt: "Comentado recien",
            }
          : request,
      ),
    );

    if (supabase && !id.startsWith("seed-") && !id.startsWith("local-")) {
      const { error } = await supabase.from("ok_foto_comments").insert({
        request_id: id,
        author,
        body: text,
        created_at: createdAt,
      });

      if (error) {
        console.error(error);
        setSyncError("No se pudo guardar la actividad en Supabase.");
      }
    }
  };

  const updateStatus = async (id: string, status: Status) => {
    await updateRequest(id, { status });
    await recordActivity(id, `Marco el estado como "${status}".`);
  };

  const addRequest = async () => {
    const title = draftTitle.trim() || "Nueva solicitud";
    const localId = `local-${Date.now()}`;
    const newRequest: PhotoRequest = {
      id: localId,
      title,
      group: draftGroup,
      channels: draftChannels,
      status: "Pendiente",
      sharepointUrl: draftUrl.trim() || undefined,
      updatedAt: "Sin actividad",
    };
    let savedRequest = newRequest;

    if (supabase && campaignId) {
      const { data, error } = await supabase
        .from("ok_foto_requests")
        .insert({
          campaign_id: campaignId,
          title,
          group_name: draftGroup,
          status: "Pendiente",
          sharepoint_url: draftUrl.trim() || null,
        })
        .select("id,campaign_id,title,group_name,status,image_url,sharepoint_url,updated_at")
        .single<RequestRow>();

      if (error) {
        console.error(error);
        setSyncError("No se pudo crear la solicitud en Supabase.");
      } else {
        savedRequest = {
          ...newRequest,
          id: data.id,
          updatedAt: formatDate(data.updated_at),
        };

        if (draftChannels.length > 0) {
          const { error: channelsError } = await supabase.from("ok_foto_request_channels").insert(
            draftChannels.map((channel) => ({
              request_id: data.id,
              channel,
            })),
          );
          if (channelsError) {
            console.error(channelsError);
            setSyncError("La solicitud se creo, pero no se pudieron guardar las etiquetas.");
          }
        }
      }
    }

    setRequests((current) => [...current, savedRequest]);
    setSelectedId(savedRequest.id);
    setPanelMode("detail");
    setPanelOpen(true);
    setDraftTitle("");
    setDraftUrl("");
    setDraftChannels([]);
    setGroupFilter(draftGroup);
    setStatusFilter("Todos");
  };

  const openCreateRequest = (group?: Group) => {
    setDraftGroup(group ?? (groupFilter !== "Todos" ? groupFilter : "MOMENTOS"));
    setPanelMode("create");
    setPanelOpen(true);
  };

  const createGroup = () => {
    const groupName = newGroupName.trim().toUpperCase();
    if (!groupName || boardGroups.includes(groupName)) return;
    setGroupOrder((current) => [...current, groupName]);
    setCollapsedGroups((current) => current.filter((group) => group !== groupName));
    setGroupFilter(groupName);
    setNewGroupName("");
  };

  const toggleGroup = (group: Group) => {
    setCollapsedGroups((current) =>
      current.includes(group) ? current.filter((item) => item !== group) : [...current, group],
    );
  };

  const moveGroup = (group: Group, direction: -1 | 1) => {
    setGroupOrder((current) => {
      const index = current.indexOf(group);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  };

  const handleImage = async (id: string, file?: File) => {
    if (!file || !file.type.startsWith("image/")) return;
    setUploadingIds((current) => [...new Set([...current, id])]);
    setSyncError(null);
    let imageUrl = URL.createObjectURL(file);

    try {
      if (supabase && !id.startsWith("seed-") && !id.startsWith("local-")) {
        const extension = file.name.split(".").pop() ?? "jpg";
        const filePath = `${campaignId ?? "hot-sale-2026"}/${id}/${Date.now()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("ok-foto")
          .upload(filePath, file, { upsert: true, contentType: file.type });

        if (uploadError) {
          console.error(uploadError);
          setSyncError("No se pudo subir la foto al bucket ok-foto.");
          return;
        }

        const { data } = supabase.storage.from("ok-foto").getPublicUrl(filePath);
        imageUrl = data.publicUrl;
      }

      await updateRequest(id, {
        image: imageUrl,
        updatedAt: "Actualizado recien",
      });
      await recordActivity(id, file.name ? `Subio la foto "${file.name}".` : "Subio una foto.");
    } finally {
      setUploadingIds((current) => current.filter((uploadingId) => uploadingId !== id));
    }
  };

  const openDetail = (id: string, focusComment = false) => {
    setSelectedId(id);
    setPanelMode("detail");
    setPanelOpen(true);
    setCommentFocus(focusComment);
  };

  const requestChanges = (id: string) => {
    updateStatus(id, "Pedido de cambios");
    openDetail(id, true);
  };

  const addComment = async (id: string) => {
    const text = commentDraft.trim();
    if (!text) return;

    await recordActivity(id, text);
    setCommentDraft("");
  };

  const counts = {
    pendientes: requests.filter((request) => request.status === "Pendiente").length,
    cargadas: requests.filter((request) => request.image).length,
    aprobadas: requests.filter((request) => request.status === "Aprobada").length,
    cambios: requests.filter((request) => request.status === "Pedido de cambios").length,
  };

  const navigateRequest = (direction: -1 | 1) => {
    const list = previewImage
      ? filteredRequests.filter((request) => request.image)
      : filteredRequests;
    if (list.length === 0) return;

    const currentIndex = Math.max(
      0,
      list.findIndex((request) => request.id === selectedId),
    );
    const nextIndex = (currentIndex + direction + list.length) % list.length;
    const nextRequest = list[nextIndex];
    setSelectedId(nextRequest.id);
    setPanelMode("detail");
    setPanelOpen(true);
    if (previewImage) setPreviewImage(nextRequest.image ?? null);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";

      if (event.key === "Escape") {
        if (previewImage) {
          setPreviewImage(null);
          return;
        }
        if (panelOpen) setPanelOpen(false);
      }

      if (isTyping || (!panelOpen && !previewImage)) return;

      if (event.key === "ArrowRight") navigateRequest(1);
      if (event.key === "ArrowLeft") navigateRequest(-1);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredRequests, panelOpen, previewImage, selectedId]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <strong>OK Foto</strong>
          <span>Validacion visual de campanas</span>
        </div>

        <label className="search">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar foto..."
          />
        </label>

        <label className="user-field">
          <span>Usuario</span>
          <input
            value={activeUser}
            onChange={(event) => setActiveUser(event.target.value)}
            placeholder="Tu nombre"
          />
        </label>
      </header>

      {isLoading ? <div className="sync-banner">Sincronizando con Supabase...</div> : null}
      {syncError ? <div className="sync-banner error">{syncError}</div> : null}

      <section className="campaign-bar">
        <div>
          <span>Campana</span>
          <strong>Hot Sale 2026</strong>
        </div>

        <section className="metrics" aria-label="Resumen">
          <Metric
            label="Pendientes"
            value={counts.pendientes}
            tone="pending"
            active={statusFilter === "Pendiente"}
            onClick={() => setStatusFilter(statusFilter === "Pendiente" ? "Todos" : "Pendiente")}
          />
          <Metric
            label="Con foto"
            value={counts.cargadas}
            tone="loaded"
            active={statusFilter === "Con foto"}
            onClick={() => setStatusFilter(statusFilter === "Con foto" ? "Todos" : "Con foto")}
          />
          <Metric
            label="Aprobadas"
            value={counts.aprobadas}
            tone="approved"
            active={statusFilter === "Aprobada"}
            onClick={() => setStatusFilter(statusFilter === "Aprobada" ? "Todos" : "Aprobada")}
          />
          <Metric
            label="Pedido de cambios"
            value={counts.cambios}
            tone="changes"
            active={statusFilter === "Pedido de cambios"}
            onClick={() =>
              setStatusFilter(
                statusFilter === "Pedido de cambios" ? "Todos" : "Pedido de cambios",
              )
            }
          />
        </section>

        <div className="filters">
          <div className="view-tabs">
            <button
              className={viewMode === "board" ? "active" : ""}
              onClick={() => setViewMode("board")}
            >
              Board
            </button>
            <button
              className={viewMode === "activity" ? "active" : ""}
              onClick={() => setViewMode("activity")}
            >
              Actividad
              {unreadActivityCount > 0 ? (
                <span className="notification-badge">{unreadActivityCount}</span>
              ) : null}
            </button>
          </div>
          <Select label="Estado" value={statusFilter} onChange={setStatusFilter}>
            {[
              "Todos",
              "Pendiente",
              "Con foto",
              "Aprobada",
              "Pedido de cambios",
              "Cambios realizados",
            ]}
          </Select>
          <Select label="Grupo" value={groupFilter} onChange={setGroupFilter}>
            {["Todos", ...boardGroups]}
          </Select>
        </div>
        <button
          className="primary"
          onClick={() => openCreateRequest()}
        >
          <Plus size={17} />
          New request
        </button>
      </section>

      <div className="workspace">
        {viewMode === "board" ? (
          <>
            <section className="board-tools">
              <label>
                <span>Nueva seccion</span>
                <input
                  value={newGroupName}
                  onChange={(event) => setNewGroupName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") createGroup();
                  }}
                  placeholder="Ej. NUEVO MOMENTO"
                />
              </label>
              <button className="secondary" onClick={createGroup}>
                <Plus size={16} />
                Crear seccion
              </button>
            </section>
            <section className="board">
              {boardGroups.map((group) => {
                const groupRequests = filteredRequests.filter((request) => request.group === group);
                const hasAnyInGroup = requests.some((request) => request.group === group);
                const shouldShowEmpty =
                  groupFilter === group ||
                  (!hasAnyInGroup && query === "" && statusFilter === "Todos");
                if (groupRequests.length === 0 && !shouldShowEmpty) return null;
                const isCollapsed = collapsedGroups.includes(group);
                const groupIndex = groupOrder.indexOf(group);

                return (
                  <section className={`group-section ${isCollapsed ? "collapsed" : ""}`} key={group}>
                    <div className="group-title">
                      <button
                        className="collapse-button"
                        onClick={() => toggleGroup(group)}
                        aria-label={isCollapsed ? "Expandir seccion" : "Minimizar seccion"}
                      >
                        <ChevronDown size={18} />
                      </button>
                      <h2>{group}</h2>
                      <span>{groupRequests.length} assets</span>
                      <div className="group-actions">
                        <button disabled={groupIndex <= 0} onClick={() => moveGroup(group, -1)}>
                          Subir
                        </button>
                        <button
                          disabled={groupIndex < 0 || groupIndex >= groupOrder.length - 1}
                          onClick={() => moveGroup(group, 1)}
                        >
                          Bajar
                        </button>
                        <button onClick={() => openCreateRequest(group)}>Nueva solicitud</button>
                      </div>
                    </div>

                    {!isCollapsed ? (
                      groupRequests.length > 0 ? (
                        <div className="card-grid">
                          {groupRequests.map((request) => (
                            <PhotoCard
                              key={request.id}
                              request={request}
                              selected={request.id === selectedId}
                              onSelect={() => openDetail(request.id)}
                              onRename={(title) => updateRequest(request.id, { title })}
                              onApprove={() => updateStatus(request.id, "Aprobada")}
                              onChangeRequest={() => requestChanges(request.id)}
                              onImage={(file) => handleImage(request.id, file)}
                              isUploading={uploadingIds.includes(request.id)}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="empty-group">
                          <p>Esta seccion todavia no tiene solicitudes.</p>
                          <button className="secondary" onClick={() => openCreateRequest(group)}>
                            <Plus size={16} />
                            Crear solicitud
                          </button>
                        </div>
                      )
                    ) : null}
                  </section>
                );
              })}
            </section>
          </>
        ) : (
          <ActivityView
            items={activityItems}
            lastSeenAt={lastActivitySeenAt}
            onOpenRequest={(requestId) => {
              openDetail(requestId);
              setViewMode("board");
            }}
          />
        )}
      </div>

      {panelOpen ? <button className="drawer-scrim" onClick={() => setPanelOpen(false)} /> : null}

      <aside className={`detail-panel ${panelOpen ? "open" : ""}`} aria-hidden={!panelOpen}>
        {panelMode === "create" ? (
          <CreateRequestPanel
            title={draftTitle}
            group={draftGroup}
            url={draftUrl}
            channels={draftChannels}
            onTitle={setDraftTitle}
            onGroup={setDraftGroup}
            onUrl={setDraftUrl}
            onChannels={setDraftChannels}
            onCancel={() => setPanelOpen(false)}
            onCreate={addRequest}
          />
        ) : (
          <DetailPanel
            selected={selected}
            commentDraft={commentDraft}
            focusComment={commentFocus}
            onCommentFocusHandled={() => setCommentFocus(false)}
            onCommentDraft={setCommentDraft}
            onAddComment={() => addComment(selected.id)}
            onClose={() => setPanelOpen(false)}
            onPreview={() => selected.image && setPreviewImage(selected.image)}
            onPrevious={() => navigateRequest(-1)}
            onNext={() => navigateRequest(1)}
            onImage={(file) => handleImage(selected.id, file)}
            isUploading={uploadingIds.includes(selected.id)}
            onUpdate={(patch) => updateRequest(selected.id, patch)}
            onStatusChange={(status) => updateStatus(selected.id, status)}
          />
        )}
      </aside>

      {previewImage ? (
        <div className="image-preview" role="dialog" aria-modal="true">
          <button className="close preview-close" onClick={() => setPreviewImage(null)}>
            <X size={20} />
          </button>
          <button className="preview-nav previous" onClick={() => navigateRequest(-1)}>
            Anterior
          </button>
          <img src={previewImage} alt="Previsualizacion ampliada" />
          <button className="preview-nav next" onClick={() => navigateRequest(1)}>
            Siguiente
          </button>
        </div>
      ) : null}
    </main>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: string[];
}) {
  return (
    <label className="select">
      <span>{label}:</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {children.map((child) => (
          <option key={child}>{child}</option>
        ))}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}

function Metric({
  label,
  value,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: number;
  tone?: "pending" | "loaded" | "approved" | "changes";
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button className={`metric ${tone ?? ""} ${active ? "active" : ""}`} onClick={onClick}>
      <span>{label}</span>
      <strong>{value}</strong>
    </button>
  );
}

function ActivityView({
  items,
  lastSeenAt,
  onOpenRequest,
}: {
  items: Array<CommentItem & { requestId: string; requestTitle: string; requestGroup: string }>;
  lastSeenAt: number;
  onOpenRequest: (requestId: string) => void;
}) {
  const unreadItems = items.filter((item) => {
    const timestamp = item.createdAtRaw ? new Date(item.createdAtRaw).getTime() : item.id;
    return timestamp > lastSeenAt;
  });
  const readItems = items.filter((item) => {
    const timestamp = item.createdAtRaw ? new Date(item.createdAtRaw).getTime() : item.id;
    return timestamp <= lastSeenAt;
  });

  return (
    <section className="activity-view">
      <div className="activity-header">
        <div>
          <span>Seguimiento</span>
          <h2>Actividad reciente</h2>
        </div>
        <strong>{items.length} movimientos</strong>
      </div>

      {items.length === 0 ? (
        <div className="activity-empty">Todavia no hay actividad registrada.</div>
      ) : (
        <div className="activity-list">
          {unreadItems.length > 0 ? (
            <ActivitySection title="No leido" items={unreadItems} onOpenRequest={onOpenRequest} />
          ) : null}
          {readItems.length > 0 ? (
            <ActivitySection title="Leido" items={readItems} onOpenRequest={onOpenRequest} />
          ) : null}
        </div>
      )}
    </section>
  );
}

function ActivitySection({
  title,
  items,
  onOpenRequest,
}: {
  title: string;
  items: Array<CommentItem & { requestId: string; requestTitle: string; requestGroup: string }>;
  onOpenRequest: (requestId: string) => void;
}) {
  return (
    <section className="activity-section">
      <h3>{title}</h3>
      {items.map((item) => (
        <article className="activity-item" key={`${item.requestId}-${item.id}-${item.text}`}>
          <div className="activity-meta">
            <strong>{item.author}</strong>
            <span>{item.createdAt}</span>
          </div>
          <p>{item.text}</p>
          <button onClick={() => onOpenRequest(item.requestId)}>
            {item.requestTitle}
            <span>{item.requestGroup}</span>
          </button>
        </article>
      ))}
    </section>
  );
}

function CreateRequestPanel({
  title,
  group,
  url,
  channels,
  onTitle,
  onGroup,
  onUrl,
  onChannels,
  onCancel,
  onCreate,
}: {
  title: string;
  group: Group;
  url: string;
  channels: string[];
  onTitle: (value: string) => void;
  onGroup: (value: Group) => void;
  onUrl: (value: string) => void;
  onChannels: (value: string[]) => void;
  onCancel: () => void;
  onCreate: () => void;
}) {
  return (
    <div className="create-panel">
      <button className="close" aria-label="Cerrar creacion" onClick={onCancel}>
        <X size={18} />
      </button>

      <div className="panel-heading">
        <span>Nueva solicitud</span>
        <h1>Cargar nueva solicitud</h1>
        <p>Defini el nombre, el grupo del board y las etiquetas de uso para que fotografia tenga el pedido ordenado.</p>
      </div>

      <label className="text-field">
        <span>Nombre de la solicitud</span>
        <input
          value={title}
          onChange={(event) => onTitle(event.target.value)}
          placeholder="Ej. Hot Week Ultimas Horas"
        />
      </label>

      <label className="text-field">
        <span>Grupo</span>
        <select value={group} onChange={(event) => onGroup(event.target.value)}>
          {groups.map((groupName) => (
            <option key={groupName}>{groupName}</option>
          ))}
        </select>
      </label>

      <section className="tag-editor">
        <span>Etiquetas de uso</span>
        <ChannelPicker value={channels} onChange={onChannels} />
      </section>

      <label className="text-field">
        <span>Link de SharePoint</span>
        <input
          value={url}
          onChange={(event) => onUrl(event.target.value)}
          placeholder="https://..."
        />
      </label>

      <div className="request-preview">
        <DropZone
          compact
          request={{
            id: "preview",
            title: title || "Nueva solicitud",
            group,
            channels,
            status: "Pendiente",
            updatedAt: "Sin actividad",
          }}
          onImage={() => undefined}
        />
        <p>La foto puede cargarse ahora o despues sobre la card creada.</p>
      </div>

      <div className="detail-actions">
        <button className="secondary" onClick={onCancel}>
          Cancelar
        </button>
        <button className="primary" onClick={onCreate}>
          Crear request
        </button>
      </div>
    </div>
  );
}

function DetailPanel({
  selected,
  commentDraft,
  focusComment,
  onCommentFocusHandled,
  onCommentDraft,
  onAddComment,
  onClose,
  onPreview,
  onPrevious,
  onNext,
  onImage,
  isUploading,
  onUpdate,
  onStatusChange,
}: {
  selected: PhotoRequest;
  commentDraft: string;
  focusComment: boolean;
  onCommentFocusHandled: () => void;
  onCommentDraft: (value: string) => void;
  onAddComment: () => void;
  onClose: () => void;
  onPreview: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onImage: (file?: File) => void;
  isUploading: boolean;
  onUpdate: (patch: Partial<PhotoRequest>) => void;
  onStatusChange: (status: Status) => void;
}) {
  const commentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!focusComment) return;
    commentRef.current?.focus();
    onCommentFocusHandled();
  }, [focusComment, onCommentFocusHandled]);

  return (
    <>
      <button className="close" aria-label="Cerrar detalle" onClick={onClose}>
        <X size={18} />
      </button>
      <div className="detail-media">
        {selected.image ? (
          <img src={selected.image} alt={selected.title} />
        ) : (
          <DropZone request={selected} onImage={onImage} />
        )}
        {isUploading ? <UploadOverlay label="Cargando foto..." /> : null}
      </div>

      <div className="detail-content">
        <div className="drawer-nav">
          <button onClick={onPrevious}>Anterior</button>
          <button onClick={onNext}>Siguiente</button>
        </div>
        <StatusBadge status={selected.status} />
        <h1>{selected.title}</h1>
        <p>{selected.group}</p>

        <button
          className={`real-size-link ${selected.image ? "" : "disabled"}`}
          onClick={onPreview}
          disabled={!selected.image}
        >
          <ExternalLink size={16} />
          Ver mas grande
        </button>

        <section className="tag-editor compact">
          <span>Etiquetas de uso</span>
          <ChannelPicker
            value={selected.channels}
            onChange={(nextChannels) => onUpdate({ channels: nextChannels })}
          />
        </section>

        <label className="field">
          <span>Link de SharePoint</span>
          <div>
            <Link2 size={16} />
            <input
              value={selected.sharepointUrl ?? ""}
              placeholder="Pegar URL de SharePoint"
              onChange={(event) => onUpdate({ sharepointUrl: event.target.value })}
            />
            <button aria-label="Copiar link">
              <Copy size={16} />
            </button>
          </div>
        </label>

        <a
          className={`sharepoint-link ${selected.sharepointUrl ? "" : "disabled"}`}
          href={selected.sharepointUrl}
          target="_blank"
          rel="noreferrer"
        >
          <ExternalLink size={16} />
          Ver en SharePoint
        </a>

        <label className={`upload-line ${isUploading ? "disabled" : ""}`}>
          <Upload size={16} />
          {isUploading ? "Cargando foto..." : "Reemplazar foto"}
          <input
            type="file"
            accept="image/*"
            disabled={isUploading}
            onChange={(event) => onImage(event.target.files?.[0])}
          />
        </label>

        <section className="comments">
          <h2>
            <MessageSquare size={16} />
            Comentarios
          </h2>
          <textarea
            ref={commentRef}
            value={commentDraft}
            onChange={(event) => onCommentDraft(event.target.value)}
            placeholder="Agregar comentario..."
          />
          <button className="comment-button" onClick={onAddComment}>
            <MessageSquare size={16} />
            Comentar
          </button>

          <div className="comment-list">
            {(selected.comments ?? []).length === 0 ? (
              <p className="empty-comments">Todavia no hay comentarios.</p>
            ) : (
              selected.comments?.map((comment) => (
                <article className="comment-item" key={comment.id}>
                  <div>
                    <strong>{comment.author}</strong>
                    <span>{comment.createdAt}</span>
                  </div>
                  <p>{comment.text}</p>
                  {comment.resolved ? <small>Resuelto</small> : null}
                </article>
              ))
            )}
          </div>
        </section>

        <section className="history">
          <h2>Historial</h2>
          <p>{selected.updatedAt}</p>
          <p>Version principal activa</p>
        </section>

        <div className="detail-actions three">
          <button className="secondary" onClick={() => onStatusChange("Pendiente")}>
            Pendiente
          </button>
          <button className="danger" onClick={() => onStatusChange("Pedido de cambios")}>
            Pedido de cambios
          </button>
          <button className="orange" onClick={() => onStatusChange("Cambios realizados")}>
            Cambios realizados
          </button>
          <button className="approve" onClick={() => onStatusChange("Aprobada")}>
            Aprobar
          </button>
        </div>
      </div>
    </>
  );
}

function ChannelPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const toggleChannel = (channel: string) => {
    if (value.includes(channel)) {
      onChange(value.filter((item) => item !== channel));
      return;
    }
    onChange([...value, channel]);
  };

  return (
    <div className="channel-picker">
      {channels.map((channel) => {
        const active = value.includes(channel);
        return (
          <button
            key={channel}
            className={active ? "active" : ""}
            onClick={() => toggleChannel(channel)}
            type="button"
          >
            {!active ? <Plus size={13} /> : null}
            {channel}
          </button>
        );
      })}
    </div>
  );
}

function PhotoCard({
  request,
  selected,
  onSelect,
  onRename,
  onApprove,
  onChangeRequest,
  onImage,
  isUploading,
}: {
  request: PhotoRequest;
  selected: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onApprove: () => void;
  onChangeRequest: () => void;
  onImage: (file?: File) => void;
  isUploading: boolean;
}) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(request.title);

  useEffect(() => {
    setDraftTitle(request.title);
  }, [request.title]);

  const saveTitle = () => {
    const nextTitle = draftTitle.trim();
    if (nextTitle && nextTitle !== request.title) onRename(nextTitle);
    setIsEditingTitle(false);
  };

  return (
    <article className={`photo-card ${selected ? "selected" : ""}`} onClick={onSelect}>
      <div className="photo-frame">
        {request.image ? (
          <img src={request.image} alt={request.title} />
        ) : (
          <DropZone request={request} onImage={onImage} compact disabled={isUploading} />
        )}
        <StatusBadge status={request.status} />
        {isUploading ? <UploadOverlay label="Cargando..." /> : null}
      </div>

      <div className="card-body">
        {isEditingTitle ? (
          <div className="title-editor" onClick={(event) => event.stopPropagation()}>
            <input
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") saveTitle();
                if (event.key === "Escape") {
                  setDraftTitle(request.title);
                  setIsEditingTitle(false);
                }
              }}
              autoFocus
            />
            <button onClick={saveTitle}>Guardar</button>
          </div>
        ) : (
          <div className="card-title-row">
            <h3>{request.title}</h3>
            <button
              onClick={(event) => {
                event.stopPropagation();
                setIsEditingTitle(true);
              }}
            >
              Editar
            </button>
          </div>
        )}
        <div className="channel-list">
          {request.channels.map((channel) => (
            <span key={channel}>{channel}</span>
          ))}
        </div>
        <div className="card-footer">
          <span>{request.updatedAt}</span>
          {request.sharepointUrl ? (
            <a href={request.sharepointUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
              <ExternalLink size={15} />
              Ver en SharePoint
            </a>
          ) : (
            <span className="missing-link">Falta SharePoint</span>
          )}
        </div>
        <div className="quick-actions" onClick={(event) => event.stopPropagation()}>
          <button onClick={onApprove}>
            <Check size={15} />
            Aprobar
          </button>
          <button onClick={onChangeRequest}>Pedido de cambios</button>
        </div>
      </div>
    </article>
  );
}

function DropZone({
  request,
  onImage,
  compact,
  disabled,
}: {
  request: PhotoRequest;
  onImage: (file?: File) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const [dragging, setDragging] = useState(false);

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (disabled) return;
    setDragging(false);
    onImage(event.dataTransfer.files[0]);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    onImage(event.target.files?.[0]);
  };

  return (
    <label
      className={`dropzone ${compact ? "compact" : ""} ${dragging ? "dragging" : ""} ${
        disabled ? "disabled" : ""
      }`}
      onDragOver={(event) => {
        event.preventDefault();
        if (disabled) return;
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <ImagePlus size={compact ? 36 : 44} />
      <strong>Arrastrar foto</strong>
      <span>{request.title}</span>
      <input type="file" accept="image/*" disabled={disabled} onChange={handleChange} />
    </label>
  );
}

function UploadOverlay({ label }: { label: string }) {
  return (
    <div className="upload-overlay">
      <span className="spinner" />
      <strong>{label}</strong>
    </div>
  );
}

function StatusBadge({ status }: { status: Status }) {
  return <span className={`status ${statusClass(status)}`}>{status}</span>;
}

function statusClass(status: Status) {
  return {
    Pendiente: "status-pending",
    Aprobada: "status-approved",
    "Pedido de cambios": "status-changes",
    "Cambios realizados": "status-done",
  }[status];
}

export default App;
