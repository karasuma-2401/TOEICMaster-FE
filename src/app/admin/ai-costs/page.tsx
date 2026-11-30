import { Suspense } from "react";
import { AiCostDashboardPage } from "@/features/admin/ai-costs/components/ai-cost-dashboard-page";
import { AiCostDashboardSkeleton } from "@/features/admin/ai-costs/components/ai-cost-panels";

export default function AdminAiCostsRoute() {
  return (
    <Suspense fallback={<AiCostDashboardSkeleton />}>
      <AiCostDashboardPage />
    </Suspense>
  );
}
