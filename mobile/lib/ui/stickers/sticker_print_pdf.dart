import 'dart:typed_data';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import 'sticker_designs.dart';

/// Where each design goes (mirrors STICKER_PLACEMENT_TIPS in the website's
/// lib/qr/a4Sheet.ts; change both together).
const kStickerPlacementTips = <StickerVariant, List<String>>{
  StickerVariant.square: [
    'Rear windshield, inside the glass, facing outward.',
    'Keep it clear of the wiper sweep and tinted bands.',
  ],
  StickerVariant.wide: [
    'Rear bumper or boot lid, readable from behind the vehicle.',
    'Clean and dry the surface first; press out air bubbles from the centre.',
  ],
  StickerVariant.plate: [
    'Plate surround or bumper next to the plate, never on the plate itself.',
    'Clean and dry the surface first; press out air bubbles from the centre.',
  ],
  StickerVariant.round: [
    'Side window, helmet or scooter body, scannable from the next space.',
    'Curved surfaces: apply from the centre outward.',
  ],
  StickerVariant.arrow: [
    'Side window or near the door handle, pointing at where people stand.',
    'Curved surfaces: apply from the centre outward.',
  ],
};

/// Top-left of the sticker on the sheet in mm: centred, 52 mm from the top
/// (same as singleStickerPosition on the website).
({double x, double y}) singleStickerPositionMm(StickerVariant variant) {
  final spec = kStickerSpecs[variant]!;
  return (x: (210 - spec.mmW) / 2, y: 52);
}

/// The built-in PDF fonts only cover Latin-1: drop anything else (emoji,
/// Devanagari…) instead of failing, like toWinAnsi on the website.
String pdfSafeText(String text) {
  const extra = {'—': '-', '–': '-', '‘': "'", '’': "'", '“': '"', '”': '"', '…': '...'};
  final out = StringBuffer();
  for (final rune in text.runes) {
    final ch = String.fromCharCode(rune);
    if (extra.containsKey(ch)) {
      out.write(extra[ch]);
    } else if (rune <= 0xFF) {
      out.write(ch);
    }
  }
  return out.toString().replaceAll(RegExp(r'\s+'), ' ').trim();
}

/// A4 PDF with ONE sticker design at its real print size: what Print in the
/// sticker designer produces. [stickerPng] is the design rendered by
/// [renderStickerPng] (use ~600 dpi). Crop marks sit outside the artwork.
Future<Uint8List> buildSingleStickerPdf({
  required StickerVariant variant,
  required Uint8List stickerPng,
  required String vehicleName,
}) async {
  final spec = kStickerSpecs[variant]!;
  const mm = PdfPageFormat.mm;
  const navy = PdfColor.fromInt(0xFF0D1926);
  const blue = PdfColor.fromInt(0xFF2563EB);
  const grey = PdfColor.fromInt(0xFF555555);
  final pos = singleStickerPositionMm(variant);
  final below = pos.y + spec.mmH + 10;
  final name = pdfSafeText(vehicleName);
  final sizeLabel = spec.sizeLabel.replaceAll('Ø ', 'Ø');

  final doc = pw.Document(title: 'OwnerPing sticker - $name - ${spec.label}', subject: 'Print at 100% / actual size');
  final image = pw.MemoryImage(stickerPng);

  pw.Widget at(double xMm, double yMm, pw.Widget child) => pw.Positioned(left: xMm * mm, top: yMm * mm, child: child);
  pw.Widget text(String s, double sizeMm, {PdfColor color = navy, bool bold = false}) => pw.Text(
        s,
        style: pw.TextStyle(
          fontSize: sizeMm * mm,
          color: color,
          fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
        ),
      );

  doc.addPage(
    pw.Page(
      pageFormat: PdfPageFormat.a4,
      margin: pw.EdgeInsets.zero,
      build: (context) => pw.Stack(
        children: [
          at(15, 10, text('OwnerPing sticker', 5.5, bold: true)),
          at(15, 19, text('${name.isEmpty ? 'Your vehicle' : name} · ${spec.label} · $sizeLabel', 3.4)),
          at(15, 25, text('PRINT AT 100% / ACTUAL SIZE. Do not "fit to page".', 3.2, color: blue, bold: true)),
          at(15, 31, text('Cut on the dashed vinyl edge. Crop marks show the finished size: ${spec.mmW.round()} × ${spec.mmH.round()} mm.', 3, color: grey)),
          at(pos.x, pos.y, pw.Image(image, width: spec.mmW * mm, height: spec.mmH * mm, fit: pw.BoxFit.fill)),
          // Crop marks, 3 mm long, 1.2 mm outside each corner.
          pw.Positioned.fill(
            child: pw.CustomPaint(
              painter: (canvas, size) {
                final pageH = size.y;
                final x0 = pos.x * mm, x1 = (pos.x + spec.mmW) * mm;
                final y0 = pageH - pos.y * mm, y1 = pageH - (pos.y + spec.mmH) * mm;
                const g = 1.2 * mm, l = 3 * mm;
                canvas
                  ..setStrokeColor(const PdfColor.fromInt(0xFF111111))
                  ..setLineWidth(0.5);
                for (final (x, y, dx, dy) in [
                  (x0, y0, 0.0, 1.0), (x0, y0, -1.0, 0.0), (x1, y0, 0.0, 1.0), (x1, y0, 1.0, 0.0),
                  (x0, y1, 0.0, -1.0), (x0, y1, -1.0, 0.0), (x1, y1, 0.0, -1.0), (x1, y1, 1.0, 0.0),
                ]) {
                  canvas
                    ..moveTo(x + dx * g, y + dy * g)
                    ..lineTo(x + dx * (g + l), y + dy * (g + l));
                }
                canvas.strokePath();
              },
            ),
          ),
          at(15, below, pw.Container(width: 180 * mm, height: 0.3, color: const PdfColor.fromInt(0xFFDDDDDD))),
          at(15, below + 5, text('Place it here', 4, bold: true)),
          for (final (i, tip) in kStickerPlacementTips[variant]!.indexed)
            at(15, below + 14 + i * 6, text('${i + 1}. $tip', 3, color: const PdfColor.fromInt(0xFF333333))),
          at(15, below + 26, text('Follow local vehicle and road-safety rules. Do not cover lights, plates, or sensors.', 3, color: grey)),
          at(
            15,
            below + 36,
            pw.Container(
              width: 180 * mm,
              padding: const pw.EdgeInsets.all(6 * mm),
              decoration: pw.BoxDecoration(
                color: const PdfColor.fromInt(0xFFF4F6FA),
                border: pw.Border.all(color: const PdfColor.fromInt(0xFFD5DBE6), width: 0.5),
                borderRadius: pw.BorderRadius.circular(3 * mm),
              ),
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  text('How a scan works', 3.4, bold: true),
                  pw.SizedBox(height: 2 * mm),
                  text('A visitor opens the QR in their phone browser. No app. No phone number is shown.', 3),
                  pw.SizedBox(height: 1 * mm),
                  text('They pick a reason and send a private message. You reply from OwnerPing.', 3),
                  pw.SizedBox(height: 1 * mm),
                  text('If you regenerate this QR, reprint your stickers. Not an emergency service.', 2.8, color: grey),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );
  return doc.save();
}
