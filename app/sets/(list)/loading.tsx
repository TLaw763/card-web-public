// In a route group so this loading.tsx covers /sets only: on the set pages
// streaming would turn a 404 or 308 into a 200.
import { PageLoading } from "@/components/PageLoading";

export default function Loading() {
  return <PageLoading rows label="Loading sets…" />;
}
