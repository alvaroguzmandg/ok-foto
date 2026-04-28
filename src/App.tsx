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

type Status =
  | "Pendiente"
  | "Aprobada"
  | "Pedido de cambios"
  | "Cambios realizados";
type Group = string;

type PhotoRequest = {
  id: number;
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
    id: groupIndex * 100 + itemIndex + 1,
    title,
    group,
    channels: [],
    status: "Pendiente",
    updatedAt: "Sin actividad",
    comments: [],
  })),
);

function App() {
  const [requests, setRequests] = useState(seedRequests);
  const [selectedId, setSelectedId] = useState(seedRequests[0].id);
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [groupFilter, setGroupFilter] = useState("Todos");
  const [query, setQuery] = useState("");
  const [panelMode, setPanelMode] = useState<"detail" | "create">("detail");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftGroup, setDraftGroup] = useState<Group>("MOMENTOS");
  const [draftUrl, setDraftUrl] = useState("");
  const [draftChannels, setDraftChannels] = useState<string[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentFocus, setCommentFocus] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const selected = requests.find((request) => request.id === selectedId) ?? requests[0];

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

  const updateRequest = (id: number, patch: Partial<PhotoRequest>) => {
    setRequests((current) =>
      current.map((request) => (request.id === id ? { ...request, ...patch } : request)),
    );
  };

  const addRequest = () => {
    const title = draftTitle.trim() || "Nueva solicitud";
    const id = Date.now();
    const newRequest: PhotoRequest = {
      id,
      title,
      group: draftGroup,
      channels: draftChannels,
      status: "Pendiente",
      sharepointUrl: draftUrl.trim() || undefined,
      updatedAt: "Sin actividad",
    };
    setRequests((current) => [...current, newRequest]);
    setSelectedId(id);
    setPanelMode("detail");
    setPanelOpen(true);
    setDraftTitle("");
    setDraftUrl("");
    setDraftChannels([]);
    setGroupFilter(draftGroup);
    setStatusFilter("Todos");
  };

  const handleImage = (id: number, file?: File) => {
    if (!file || !file.type.startsWith("image/")) return;
    updateRequest(id, {
      image: URL.createObjectURL(file),
      updatedAt: "Actualizado recien",
    });
  };

  const openDetail = (id: number, focusComment = false) => {
    setSelectedId(id);
    setPanelMode("detail");
    setPanelOpen(true);
    setCommentFocus(focusComment);
  };

  const requestChanges = (id: number) => {
    updateRequest(id, { status: "Pedido de cambios" });
    openDetail(id, true);
  };

  const addComment = (id: number) => {
    const text = commentDraft.trim();
    if (!text) return;

    setRequests((current) =>
      current.map((request) =>
        request.id === id
          ? {
              ...request,
              comments: [
                ...(request.comments ?? []),
                {
                  id: Date.now(),
                  author: "Admin",
                  text,
                  createdAt: "Recien",
                },
              ],
              notes: text,
              updatedAt: "Comentado recien",
            }
          : request,
      ),
    );
    setCommentDraft("");
  };

  const counts = {
    pendientes: requests.filter((request) => request.status === "Pendiente").length,
    cargadas: requests.filter((request) => request.image).length,
    aprobadas: requests.filter((request) => request.status === "Aprobada").length,
    cambios: requests.filter((request) => request.status === "Pedido de cambios").length,
  };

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
      </header>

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
            {["Todos", ...groups]}
          </Select>
        </div>
        <button
          className="primary"
          onClick={() => {
            setDraftGroup(groupFilter !== "Todos" ? groupFilter : "MOMENTOS");
            setPanelMode("create");
            setPanelOpen(true);
          }}
        >
          <Plus size={17} />
          New request
        </button>
      </section>

      <div className="workspace">
        <section className="board">
          {groups.map((group) => {
            const groupRequests = filteredRequests.filter((request) => request.group === group);
            if (groupRequests.length === 0) return null;

            return (
              <section className="group-section" key={group}>
                <div className="group-title">
                  <h2>{group}</h2>
                  <span>{groupRequests.length} assets</span>
                </div>

                <div className="card-grid">
                  {groupRequests.map((request) => (
                    <PhotoCard
                      key={request.id}
                      request={request}
                      selected={request.id === selectedId}
                      onSelect={() => openDetail(request.id)}
                      onApprove={() => updateRequest(request.id, { status: "Aprobada" })}
                      onChangeRequest={() => requestChanges(request.id)}
                      onImage={(file) => handleImage(request.id, file)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </section>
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
            onImage={(file) => handleImage(selected.id, file)}
            onUpdate={(patch) => updateRequest(selected.id, patch)}
          />
        )}
      </aside>

      {previewImage ? (
        <div className="image-preview" role="dialog" aria-modal="true">
          <button className="close preview-close" onClick={() => setPreviewImage(null)}>
            <X size={20} />
          </button>
          <img src={previewImage} alt="Previsualizacion ampliada" />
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
            id: 0,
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
  onImage,
  onUpdate,
}: {
  selected: PhotoRequest;
  commentDraft: string;
  focusComment: boolean;
  onCommentFocusHandled: () => void;
  onCommentDraft: (value: string) => void;
  onAddComment: () => void;
  onClose: () => void;
  onPreview: () => void;
  onImage: (file?: File) => void;
  onUpdate: (patch: Partial<PhotoRequest>) => void;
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
      </div>

      <div className="detail-content">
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

        <label className="upload-line">
          <Upload size={16} />
          Reemplazar foto
          <input
            type="file"
            accept="image/*"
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
          <button className="secondary" onClick={() => onUpdate({ status: "Pendiente" })}>
            Pendiente
          </button>
          <button className="danger" onClick={() => onUpdate({ status: "Pedido de cambios" })}>
            Pedido de cambios
          </button>
          <button className="orange" onClick={() => onUpdate({ status: "Cambios realizados" })}>
            Cambios realizados
          </button>
          <button className="approve" onClick={() => onUpdate({ status: "Aprobada" })}>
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
  onApprove,
  onChangeRequest,
  onImage,
}: {
  request: PhotoRequest;
  selected: boolean;
  onSelect: () => void;
  onApprove: () => void;
  onChangeRequest: () => void;
  onImage: (file?: File) => void;
}) {
  return (
    <article className={`photo-card ${selected ? "selected" : ""}`} onClick={onSelect}>
      <div className="photo-frame">
        {request.image ? (
          <img src={request.image} alt={request.title} />
        ) : (
          <DropZone request={request} onImage={onImage} compact />
        )}
        <StatusBadge status={request.status} />
      </div>

      <div className="card-body">
        <h3>{request.title}</h3>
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
}: {
  request: PhotoRequest;
  onImage: (file?: File) => void;
  compact?: boolean;
}) {
  const [dragging, setDragging] = useState(false);

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    onImage(event.dataTransfer.files[0]);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onImage(event.target.files?.[0]);
  };

  return (
    <label
      className={`dropzone ${compact ? "compact" : ""} ${dragging ? "dragging" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <ImagePlus size={compact ? 36 : 44} />
      <strong>Arrastrar foto</strong>
      <span>{request.title}</span>
      <input type="file" accept="image/*" onChange={handleChange} />
    </label>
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
