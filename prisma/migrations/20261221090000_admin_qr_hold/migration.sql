-- Additive only (no data change).
-- S-03: an admin moderation hold on a vehicle's QR. While set, the owner
-- cannot re-activate the QR; only an admin action clears it.
ALTER TABLE "Vehicle" ADD COLUMN "qrDisabledByAdminAt" TIMESTAMP(3);

-- D-01: reports are filtered by / SET NULL-updated on assignedAdminId.
CREATE INDEX "Report_assignedAdminId_idx" ON "Report"("assignedAdminId");
