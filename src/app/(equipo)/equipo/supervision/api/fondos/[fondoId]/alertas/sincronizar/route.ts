import { handlePostSincronizarAlertasFondo } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ fondoId: string }> }) {
  const { fondoId } = await context.params;
  return handlePostSincronizarAlertasFondo(request, fondoId);
}
