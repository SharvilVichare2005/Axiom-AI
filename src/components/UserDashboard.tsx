import { useState } from "react";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, ChevronRight, FileText, FolderOpen, LoaderCircle, Search, Sparkles, Upload, X } from "lucide-react";
import "./UserDashboard.css";

type DocumentRow = { id: number; name: string; created_at: string; size: number; reviewStatus?: string };
type Props = {
  documents: DocumentRow[];
  matters: {id: number; name: string}[];
  loading: boolean;
  failed: boolean;
  uploading: boolean;
  busy: boolean;
  chooseFile: () => void;
  upload: (file: File) => void;
  review: (id: number) => void;
  ask: (id: number) => void;
  navigate: (label: string) => void;
};

const stages = [
  ["Needs your input", "#cd8425"],
  ["Not reviewed", "#a4b7b1"],
  ["Reviewed", "#147155"],
] as const;
const stage = (d: DocumentRow) => d.reviewStatus === "hitl_required" ? 0 : d.reviewStatus === "completed" ? 2 : 1;
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function UserDashboard({ documents, matters, loading, failed, uploading, busy, chooseFile, upload, review, ask, navigate }: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(-1);
  const [limit, setLimit] = useState(6);
  const [drag, setDrag] = useState(false);
  const [dropError, setDropError] = useState(false);
  const counts = [0, 0, 0];
  for (const d of documents) counts[stage(d)]++;
  const total = documents.length;
  const unavailable = loading || failed;
  const query = search.trim().toLowerCase();
  const matching = documents.filter(d => (filter === -1 || stage(d) === filter) && d.name.toLowerCase().includes(query));
  const progress = total ? counts[2] / total * 100 : 0;
  const waiting = total ? counts[0] / total * 100 : 0;
  function changeFilter(value: number) {
    setFilter(value);
    setLimit(6);
  }

  return <section className="page-content user-home">
    <div className={"home-banner" + (drag ? " dragging" : "")}
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={e => { if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDrag(false); }}
      onDrop={e => {
        e.preventDefault();
        setDrag(false);
        if (uploading) return;
        setDropError(e.dataTransfer.files.length !== 1);
        if (e.dataTransfer.files.length === 1) upload(e.dataTransfer.files[0]);
      }}>
      <h2>Review a <em>contract</em></h2>
      <p>Find key clauses, flag risks and ask questions.</p>
      <div className="home-upload">
        <button onClick={chooseFile} disabled={uploading}>
          {uploading ? <LoaderCircle className="spin" size={17}/> : <Upload size={17}/>}
          {uploading ? "Uploading…" : "Upload document"}
        </button>
        <span>{drag ? "Drop your document here" : "or drag and drop here"}</span>
      </div>
      <small>{dropError ? "Choose one file at a time." : "PDF, DOCX, TXT or Markdown"}</small>
    </div>

    <div className="home-grid">
      <article className="home-panel home-files">
        <header><h3>Your documents</h3>
          <button className="home-link" onClick={() => navigate("Documents")}>View all <ArrowRight size={15}/></button>
        </header>
        <div className="home-search">
          <Search size={17}/>
          <input aria-label="Search documents" placeholder="Search by file name" value={search}
            onChange={e => {setSearch(e.target.value); setLimit(6);}}/>
          {search && <button aria-label="Clear search" onClick={() => setSearch("")}><X size={16}/></button>}
        </div>
        {filter !== -1 && <button className="home-clear" onClick={() => changeFilter(-1)}>
          {stages[filter][0]} · {matching.length} <X size={14}/></button>}
        {matching.slice(0,limit).map(d => {
          const state = stage(d);
          return <div className="home-row" key={d.id}>
            <button className="home-doc" title={d.name} onClick={() => review(d.id)}>
              <span className="home-file-icon"><FileText size={19}/></span>
              <span className="home-name"><strong>{d.name}</strong>
                <small>{date.format(new Date(d.created_at))} · {Math.ceil(d.size/1024)} KB</small>
              </span>
              <span className={"home-badge stage-" + state}>{stages[state][0]}</span>
              <ChevronRight size={15}/>
            </button>
            <button className="home-ask" aria-label={"Ask about " + d.name} disabled={busy} onClick={() => ask(d.id)}>
              <Sparkles size={15}/>Ask
            </button>
          </div>;
        })}
        {!matching.length && <div className="home-empty">
          <FolderOpen size={30}/>
          <strong>{failed ? "Documents unavailable" : loading ? "Loading documents…" : !total ? "No documents yet" : "No matching documents"}</strong>
          {!unavailable && <button className="home-link" disabled={uploading} onClick={total ? () => { changeFilter(-1); setSearch(""); } : chooseFile}>
            {total ? "Clear filters" : "Upload your first document"} <ArrowRight size={15}/>
          </button>}
        </div>}
        {matching.length > limit && <button className="home-more" onClick={() => setLimit(limit + 6)}>Show more ({matching.length-limit} remaining)</button>}
      </article>
      <aside className="home-insights">
        <article className="home-panel home-progress">
          <header><h3>Review status</h3></header>
          <button className="home-ring" aria-label="Show all documents" onClick={() => changeFilter(-1)}
            style={{background: total ? "conic-gradient(#147155 " + progress + "%, #cd8425 0 " + (progress+waiting) + "%, #a4b7b1 0)" : "#e8eeeb"}}>
            <span><b>{unavailable ? "–" : total}</b>{total === 1 ? "Document" : "Documents"}</span>
          </button>
          <div className="home-filters">
            {stages.map(([name, color], i) => <button key={name} aria-pressed={filter === i}
              onClick={() => changeFilter(filter === i ? -1 : i)}>
              <i style={{background:color}}/>{name}<b>{unavailable ? "–" : counts[i]}</b>
            </button>)}
          </div>
        </article>
        <article className="home-panel home-matters">
          <button onClick={() => navigate("Matters")}>
            <BriefcaseBusiness size={18}/>Open matters <b>{unavailable ? "–" : matters.length}</b><ArrowUpRight size={16}/>
          </button>
          {matters.slice(0,3).map(m => <button key={m.id} onClick={() => navigate("Matters")}><span>{m.name}</span><ChevronRight size={14}/></button>)}
        </article>
      </aside>
    </div>
  </section>;
}
