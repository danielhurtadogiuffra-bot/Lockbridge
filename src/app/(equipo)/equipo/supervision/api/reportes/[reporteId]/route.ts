import { handlePatchRevisarReporte } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ reporteId: string }> }) {
  const { reporteId } = await context.params;
  return handlePatchRevisarReporte(request, reporteId);
}
