import { forwardBffRequest } from "@/shared/server/bff-proxy";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return forwardBffRequest(req, {
    upstreamPath: `/api/v1/admin/ai-costs/logs${new URL(req.url).search}`,
    method: "GET",
    auth: "admin",
  });
}
