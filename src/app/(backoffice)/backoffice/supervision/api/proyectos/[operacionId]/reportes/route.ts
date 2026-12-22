import { handlePostSubirReporte } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  const { operacionId } = await context.params;
  return handlePostSubirReporte(request, operacionId);
}
