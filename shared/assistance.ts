export const recovery = {
  upload: ["Check that the file is a readable PDF, DOCX, TXT or Markdown document.","Try one smaller searchable document. If scanning is unavailable, ask your administrator to check the scanner."],
  review: ["Save any completed results and check your selected files before retrying.","For Clause clash, select two different documents. If the problem continues, ask your administrator to check the review model."],
  chat: ["Save your question and check the connection before trying again.","If the model is offline, attach a document and search its text."],
  email: ["Check the recipient address and confirm whether the email was already submitted before retrying.","Verify your account and ask your administrator to check SMTP. You can still download the report."],
  access: ["Check your workspace and account permissions. Sign in again if the session expired.","Ask your workspace owner to confirm your access."],
  limit: ["Wait a minute before retrying. Avoid repeating the same request in multiple tabs."],
  network: ["Check your connection and save any unsent work before refreshing."],
  workspace: ["Save your changes and refresh the workspace. Contact your administrator if this continues."],
} as const;
export type Issue=keyof typeof recovery;
export function issueFor(path:string,status:number):Issue{
  if(status===429)return "limit";
  if(status===401||status===403)return "access";
  if(path.includes("/email")||path.endsWith("/suggest"))return "email";
  if(path.includes("/documents"))return "upload";
  if(path.includes("/member-review")||path.includes("/ma/")||path.includes("/workflows"))return "review";
  if(path.includes("/chat"))return "chat";
  return "workspace";
}
