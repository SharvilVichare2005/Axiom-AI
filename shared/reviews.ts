export const stages = ["Document overview","Clause analysis","Risk assessment","Suggested fixes"];
export const tools = [
  {key:"full",name:"Full review",note:"Understand the agreement, flag risks and prepare changes."},
  {key:"acquisition",name:"M&A diligence",note:"Check deal rules, closing conditions and liabilities."},
  {key:"construction",name:"Construction",note:"Review milestones, delay exposure and payment terms."},
  {key:"clash",name:"Clause clash",note:"Compare conflicting terms and check which version takes priority."}
] as const;
export type Mode = typeof tools[number]["key"];
