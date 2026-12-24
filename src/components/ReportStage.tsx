import { Children, memo, useState, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, ChevronDown, FileText, ListChecks, LoaderCircle, ShieldAlert, Lightbulb } from "lucide-react";

const icons = [FileText, ListChecks, ShieldAlert, Lightbulb];

// Style explicit ratings only. Never derive severity from the surrounding prose.
function labels(children: ReactNode) {
  return Children.map(children, child => typeof child !== "string" ? child :
    child.split(/(\b(?:critical|high|medium|moderate|low)\b(?:[ -]risk\b)?|\[\d+\])/gi).map((part,i,all)=>{
      if (!(i%2)) return part;
      if (part.startsWith("[")) return <sup key={i}>{part}</sup>;
      const explicit = /risk$/i.test(part) || /(?:severity|risk level|rating|risk)\s*[:=-]\s*$/i.test(all[i-1]) ||
        (all.length===3 && !all[0].trim() && !all[2].trim());
      return explicit ? <mark key={i} className={part.toLowerCase().split(/[ -]/)[0]}>{part}</mark> : part;
    }));
}
const components:Components = {
  a:({children})=><>{children}</>,
  img:({alt})=><>{alt}</>,
  p:({children,node})=><p className={node?.children.length===1 && node.children[0].type==="element" && node.children[0].tagName==="strong"?"report-label":undefined}>{labels(children)}</p>,
  strong:({children})=><strong>{labels(children)}</strong>,
  li:({children})=><li>{labels(children)}</li>,
  td:({children})=><td>{labels(children)}</td>,
  table:({children})=><div className="report-scroll"><table>{children}</table></div>,
  h1:({children})=><h3>{labels(children)}</h3>,
  h2:({children})=><h3>{labels(children)}</h3>,
  h3:({children})=><h3>{labels(children)}</h3>,
  h4:({children})=><h4>{labels(children)}</h4>,
};

export function needsReview(content:string){
  return /^(?:0 source-linked|.*\b[1-9]\d* withheld or unreadable|### (?:Original text needing review|Unresolved risks))/m.test(content);
}

export const ReportStage = memo(function ReportStage({index,name,content,running,brief}:{
  index:number; name:string; content?:string; brief?:string; running:boolean;
}){
  const [closed,setClosed]=useState(false);
  const Icon=icons[index];
  return <article className={"report-card tone-"+index+(running?" current":"")}>
    <button type="button" className="report-head" disabled={!content} aria-expanded={content?!closed:undefined}
      onClick={()=>setClosed(!closed)}>
      <span className="report-icon"><Icon size={21}/></span>
      <span className="report-name"><small>Agent 0{index+1}</small>{name}</span>
      <span className="report-state" style={content && needsReview(content)?{color:"#92400e",background:"#fffbeb"}:undefined}>{content?needsReview(content)?<><ShieldAlert size={14}/>Needs review</>:<><Check size={14}/>Complete</>:running?<><LoaderCircle className="spin" size={14}/>Running</>:"Pending"}</span>
      {content&&<ChevronDown size={17} style={{transform:closed?"":"rotate(180deg)"}}/>}
    </button>
    {content&&!closed&&<div className="report-copy">
      {brief&&<div className="reader-brief"><b>Key takeaway</b><Markdown skipHtml components={components}>{brief}</Markdown></div>}
      <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>{content}</Markdown>
    </div>}
  </article>;
});
