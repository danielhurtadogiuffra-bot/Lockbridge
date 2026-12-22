import { handleGetPanelSupervision } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleGetPanelSupervision(request);
}
