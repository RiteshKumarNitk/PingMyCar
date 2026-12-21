import { PageSkeleton } from "@/components/shared/PageSkeleton";

// Leaf route only: a loading boundary above a [id] page would stream it and
// turn notFound() into an HTTP 200 (verified by the integration suite).
export default function Loading() {
  return <PageSkeleton variant="table" />;
}
