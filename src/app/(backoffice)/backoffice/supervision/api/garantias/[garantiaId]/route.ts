import { handlePatchGarantia } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ garantiaId: string }> },
) {
  const { garantiaId } = await context.params;
  return handlePatchGarantia(request, garantiaId);
}
