import { handlePostMarcarAlertaAtendida } from "@/server/supervision/handlers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handlePostMarcarAlertaAtendida(request);
}
