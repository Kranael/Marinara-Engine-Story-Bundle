import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { listChatCodex, setCodexEntries } from "../services/lorebook/codex.js";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";

const releaseSchema = z.object({ entryIds: z.array(z.string().min(1)).min(1).max(5000), visible: z.boolean() });

export async function codexRoutes(app: FastifyInstance) {
  app.get<{ Params: { chatId: string } }>("/chats/:chatId", async (req, reply) => {
    const entries = await listChatCodex(app.db, req.params.chatId);
    return entries ?? reply.status(404).send({ error: "Chat not found" });
  });

  app.put<{ Params: { id: string } }>("/lorebooks/:id", async (req, reply) => {
    const parsed = releaseSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "entryIds and visible are required" });
    if (!(await createLorebooksStorage(app.db).getById(req.params.id))) {
      return reply.status(404).send({ error: "Lorebook not found" });
    }
    return setCodexEntries(app.db, req.params.id, parsed.data.entryIds, parsed.data.visible);
  });
}
