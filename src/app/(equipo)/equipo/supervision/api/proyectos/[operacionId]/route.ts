import { handleGetProyectoSupervision } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  const { operacionId } = await context.params;
  return handleGetProyectoSupervision(operacionId);
}
