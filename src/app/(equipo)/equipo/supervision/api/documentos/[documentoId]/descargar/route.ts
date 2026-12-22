import { handleGetDescargarDocumentoReporte } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ documentoId: string }> }) {
  const { documentoId } = await context.params;
  return handleGetDescargarDocumentoReporte(request, documentoId);
}
