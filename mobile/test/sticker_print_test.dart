// Modern QR style (port of lib/qr/style.ts) and "Print = only the chosen
// sticker" (sticker_print_pdf.dart).
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/qr/qr_style.dart';
import 'package:pingmycar_mobile/qr/website_qr.dart';
import 'package:pingmycar_mobile/ui/stickers/sticker_designs.dart';
import 'package:pingmycar_mobile/ui/stickers/sticker_print_pdf.dart';

import 'support/fakes.dart';

const _publicUrl = 'https://ping-my-car.vercel.app/v/ABCD2345';

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await loadRealFonts();
  });

  group('QR style (same numbers as lib/qr/style.ts)', () {
    test('constants match the website', () {
      expect(kQrDotRadius, 0.45);
      expect([kQrEyeFrameRadius, kQrEyeHoleRadius, kQrEyeCentreRadius], [0.35, 0.2, 0.2]);
      expect(kQrEyeColor.toARGB32(), 0xFF1E3A8A);
    });

    test('alignment centres follow ISO 18004', () {
      expect(qrAlignmentCentres(21), isEmpty); // version 1
      expect(qrAlignmentCentres(25), [(18, 18)]); // version 2
      expect(qrAlignmentCentres(33), [(26, 26)]); // version 4
      // Version 7: 6, 22, 38 minus the three finder corners.
      expect(qrAlignmentCentres(45), [(6, 22), (22, 6), (22, 22), (22, 38), (38, 22), (38, 38)]);
    });

    test('every dark module outside the patterns becomes a dot inside the grid', () {
      final qr = WebsiteQr.encode(stickerQrUrl(_publicUrl, StickerVariant.square));
      final paths = QrStyledPaths.of(qr, 10);
      final bounds = paths.ink.getBounds();
      expect(bounds.left, greaterThanOrEqualTo(0));
      expect(bounds.right, lessThanOrEqualTo(qr.size * 10 + 0.01));
      // Eye centres: three 3×3 squares.
      final eyes = paths.eyes.getBounds();
      expect(eyes.top, closeTo(20, 0.01));
      expect(eyes.width, closeTo((qr.size - 4) * 10, 0.01));
      // A dark data module (outside finders) is ink at its centre, and the
      // gap between neighbouring dots is light.
      for (var r = 9; r < qr.size - 9; r++) {
        for (var c = 9; c < qr.size - 9; c++) {
          final inAlign = qrAlignmentCentres(qr.size).any((a) => (r - a.$1).abs() <= 2 && (c - a.$2).abs() <= 2);
          if (inAlign) continue;
          expect(paths.ink.contains(Offset((c + 0.5) * 10, (r + 0.5) * 10)), qr.isDark(r, c), reason: 'module $r,$c');
        }
      }
    });
  });

  group('print only the chosen sticker', () {
    test('every design is centred on A4 and fits above the instructions', () {
      for (final v in StickerVariant.values) {
        final spec = kStickerSpecs[v]!;
        final pos = singleStickerPositionMm(v);
        expect(pos.x + spec.mmW / 2, closeTo(105, 0.01), reason: v.name);
        expect(pos.y + spec.mmH, lessThan(150), reason: v.name);
        expect(kStickerPlacementTips[v], hasLength(2));
      }
    });

    test('pdfSafeText keeps Latin-1 and drops what built-in fonts cannot draw', () {
      expect(pdfSafeText('मेरी गाड़ी 🚗 Swift — 2024'), 'Swift - 2024');
      expect(pdfSafeText('Café Ø50'), 'Café Ø50');
    });

    test('the PDF is one A4 page with exactly one sticker image', () async {
      final png = await renderStickerPng(variant: StickerVariant.round, publicUrl: _publicUrl, dpi: 150);
      final pdf = await buildSingleStickerPdf(
        variant: StickerVariant.round,
        stickerPng: Uint8List.fromList(png),
        vehicleName: 'मेरी Swift',
      );
      final text = latin1.decode(pdf, allowInvalid: true);
      expect(text.startsWith('%PDF-'), isTrue);
      expect(RegExp(r'/Type\s*/Page\b').allMatches(text), hasLength(1));
      // One sticker image (its alpha channel rides along as an SMask image).
      final images = RegExp(r'/Subtype\s*/Image').allMatches(text).length;
      final masks = RegExp(r'/SMask\s+\d+').allMatches(text).length;
      expect(images - masks, 1);
      // A4 in points.
      expect(text, contains('595.27'));
      expect(text, contains('841.88'));
    });
  });
}
