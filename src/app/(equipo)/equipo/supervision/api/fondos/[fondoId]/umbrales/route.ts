import { handlePatchUmbralesLtv } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ fondoId: string }> }) {
  const { fondoId } = await context.params;
  return handlePatchUmbralesLtv(request, fondoId);
}
