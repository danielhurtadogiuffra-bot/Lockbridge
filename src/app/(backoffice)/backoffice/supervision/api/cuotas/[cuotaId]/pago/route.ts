import { handlePostPagoCuota } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ cuotaId: string }> }) {
  const { cuotaId } = await context.params;
  return handlePostPagoCuota(request, cuotaId);
}
