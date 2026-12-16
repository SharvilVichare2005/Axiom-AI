import { z } from "zod";

export const reportSubject = "Your contract review from Axiom AI";
export const reportNote = "Hello,\n\nPlease find your contract review attached. Let me know if you have any questions about the findings or suggested changes.";

export const clientMail = z.object({
  id: z.string().uuid(),
  to: z.string().trim().email().max(254).regex(/^[^\s,;<>]+$/),
  subject: z.string().min(1).max(140).regex(/^[^\x00-\x1f\x7f]+$/).trim().min(1),
  message: z.string().trim().min(1).max(2000).regex(/^[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+$/),
}).strict();
export type ClientMail = z.infer<typeof clientMail>;
