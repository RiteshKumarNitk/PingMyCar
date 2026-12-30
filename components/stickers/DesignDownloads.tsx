"use client";

import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { downloadSvgAsPng, downloadSvgFile, svgToPngBytes, vehicleFileName } from "@/lib/qr/download";

type Kind = "pdf" | "png" | "svg";

/**
 * Downloads one designer sticker for one vehicle. The SVG is fetched on every
 * click, so the server checks each time that the design may be downloaded.
 */
export function DesignDownloads({
  url,
  vehicleName,
  designName,
  mm,
}: {
  url: string;
  vehicleName: string;
  designName: string;
  mm: { w: number; h: number };
}) {
  const [busy, setBusy] = useState<Kind | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(kind: Kind) {
    setBusy(kind);
    setError(null);
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Couldn't get the sticker. Try again.");
      }
      const svg = await response.text();
      const name = vehicleFileName(vehicleName, designName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sticker");
      // 24 px per mm is about 600 DPI.
      const width = Math.min(4000, Math.round(mm.w * 24));
      if (kind === "svg") downloadSvgFile(svg, name);
      else if (kind === "png") await downloadSvgAsPng(svg, name, width);
      else {
        const { buildA4DesignPdf } = await import("@/lib/qr/a4Pdf");
        const pdf = await buildA4DesignPdf(vehicleName, designName, mm, await svgToPngBytes(svg, width));
        const blobUrl = URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" }));
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `${name}-a4.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(blobUrl);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't get the sticker. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const button = (kind: Kind, label: string, primary = false) => (
    <Button type="button" variant={primary ? "default" : "outline"} loading={busy === kind} disabled={busy !== null} onClick={() => download(kind)} className={primary ? "w-full" : "flex-1"}>
      {busy !== kind && (primary ? <FileText aria-hidden /> : <Download aria-hidden />)}
      {label}
    </Button>
  );

  return (
    <div className="space-y-2">
      {button("pdf", "Download A4 PDF to print", true)}
      <div className="flex gap-2">
        {button("png", "PNG image")}
        {button("svg", "SVG for print shops")}
      </div>
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </div>
  );
}
