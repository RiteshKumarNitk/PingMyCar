"use client";

import { useEffect, useState } from "react";
import { Check, Download, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { svgToPngBytes, vehicleFileName } from "@/lib/qr/download";
import type { StickerVariant } from "@/lib/qr/sticker";

/**
 * A4 print actions, for the full pack or (with `design`) one sticker.
 * Rasterizes each sticker SVG to a high-DPI PNG in the browser (same markup
 * as the dashboard preview), then assembles the real A4 PDF in the browser
 * via pdf-lib — physical mm units, vector crop marks, print instructions.
 */

export function PrintPackActions({
  vehicleName,
  stickerSvgs,
  design,
}: {
  vehicleName: string;
  /** Full sticker SVG markup per variant, from stickerSvgMarkup. */
  stickerSvgs: { variant: StickerVariant; svg: string }[];
  /** Print only this design (one sticker on the A4 page). */
  design?: StickerVariant;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ✓ replaces the download icon for a moment after the PDF was saved.
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 2000);
    return () => clearTimeout(t);
  }, [done]);

  async function downloadPdf() {
    setError(null);
    setDone(false);
    setPending(true);
    try {
      // PF-07: pdf-lib (and the sticker/QR modules) load only when the owner
      // actually asks for a PDF, keeping them out of the page's first load.
      const [{ buildA4StickerPackPdf, buildA4SingleStickerPdf }, { STICKER_PRINT_MM }] = await Promise.all([
        import("@/lib/qr/a4Pdf"),
        import("@/lib/qr/sticker"),
      ]);
      // High DPI: 12 px/mm ≈ 300 DPI — crisp QR dots on paper. A single
      // sticker gets 24 px/mm (≈ 600 DPI); it is one image, so size is fine.
      const pxPerMm = design ? 24 : 12;
      const stickerPngs = await Promise.all(
        stickerSvgs
          .filter(({ variant }) => !design || variant === design)
          .map(async ({ variant, svg }) => ({
            variant,
            bytes: await svgToPngBytes(svg, Math.round(STICKER_PRINT_MM[variant].w * pxPerMm)),
          }))
      );
      const single = design ? stickerPngs.find((s) => s.variant === design) : undefined;
      if (design && !single) throw new Error("That sticker design isn't available.");
      const pdfBytes = single
        ? await buildA4SingleStickerPdf(vehicleName, single.variant, single.bytes)
        : await buildA4StickerPackPdf(vehicleName, stickerPngs);
      const blob = new Blob([pdfBytes as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${vehicleFileName(vehicleName, design ? `sticker-${design}-a4` : "a4-sticker-pack")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't generate the PDF. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" onClick={() => window.print()}>
        <Printer className="h-4 w-4" aria-hidden />
        {design ? "Print this sticker" : "Print sticker pack"}
      </Button>
      <Button type="button" variant="outline" onClick={downloadPdf} disabled={pending}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : done ? (
          <Check className="animate-pop h-4 w-4 text-success" strokeWidth={3} aria-hidden />
        ) : (
          <Download className="h-4 w-4" aria-hidden />
        )}
        Download A4 PDF
      </Button>
      <span className="sr-only" role="status">
        {done ? "PDF downloaded" : ""}
      </span>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
