import 'dart:ui';

import 'website_qr.dart';

/// The modern OwnerPing QR look, ported 1:1 from the website's
/// lib/qr/style.ts. Change both together.
///
///  - data modules are round dots (radius 0.45 module),
///  - the three finder patterns ("eyes") have softly rounded corners, with a
///    dark-blue centre,
///  - alignment patterns stay square modules.
///
/// The numbers were picked by decoder tests (OpenCV, OpenCV-Aruco, ZXing on
/// camera-like renders of every sticker design): very round eyes, rounded
/// alignment rings and a bright-blue eye centre all cost scans. The QR data
/// itself is unchanged, so printed stickers keep working.
const double kQrDotRadius = 0.45;
const double kQrEyeFrameRadius = 0.35;
const double kQrEyeHoleRadius = 0.2;
const double kQrEyeCentreRadius = 0.2;

/// Eye centres: dark brand blue (blue-900), as on the website.
const Color kQrEyeColor = Color(0xFF1E3A8A);

/// Alignment-pattern centres (ISO/IEC 18004, same as the `qrcode` package).
List<(int, int)> qrAlignmentCentres(int size) {
  final version = (size - 17) ~/ 4;
  if (version < 2) return const [];
  final count = version ~/ 7 + 2;
  final step = size == 145 ? 26 : ((size - 13) / (2 * count - 2)).ceil() * 2;
  final coords = <int>[size - 7];
  for (var i = 1; i < count - 1; i++) {
    coords.add(coords[i - 1] - step);
  }
  coords.add(6);
  final ordered = coords.reversed.toList();
  final out = <(int, int)>[];
  for (final r in ordered) {
    for (final c in ordered) {
      final onFinder = (r == 6 && c == 6) || (r == 6 && c == size - 7) || (r == size - 7 && c == 6);
      if (!onFinder) out.add((r, c));
    }
  }
  return out;
}

/// The styled QR as two paths in a [cell]-sized grid starting at 0,0:
/// [ink] (dots, eye frames, alignment patterns) and [eyes] (eye centres).
class QrStyledPaths {
  QrStyledPaths._(this.ink, this.eyes, this.size);

  final Path ink;
  final Path eyes;
  final int size;

  factory QrStyledPaths.of(WebsiteQr qr, double cell) {
    final size = qr.size;
    final finders = [(0, 0), (0, size - 7), (size - 7, 0)];
    final alignments = qrAlignmentCentres(size);
    bool inFinder(int r, int c) => finders.any((f) => r >= f.$1 && r < f.$1 + 7 && c >= f.$2 && c < f.$2 + 7);
    bool inAlignment(int r, int c) => alignments.any((a) => (r - a.$1).abs() <= 2 && (c - a.$2).abs() <= 2);

    final ink = Path()..fillType = PathFillType.evenOdd;
    final eyes = Path();
    RRect rr(double x, double y, double w, double radius) =>
        RRect.fromRectAndRadius(Rect.fromLTWH(x * cell, y * cell, w * cell, w * cell), Radius.circular(radius * cell));

    for (final (fr, fc) in finders) {
      final x = fc.toDouble(), y = fr.toDouble();
      ink.addRRect(rr(x, y, 7, kQrEyeFrameRadius));
      ink.addRRect(rr(x + 1, y + 1, 5, kQrEyeHoleRadius)); // even-odd: a hole
      eyes.addRRect(rr(x + 2, y + 2, 3, kQrEyeCentreRadius));
    }
    for (final (ar, ac) in alignments) {
      ink.addRect(Rect.fromLTWH((ac - 2) * cell, (ar - 2) * cell, 5 * cell, 5 * cell));
      ink.addRect(Rect.fromLTWH((ac - 1) * cell, (ar - 1) * cell, 3 * cell, 3 * cell)); // hole
      ink.addRect(Rect.fromLTWH(ac * cell, ar * cell, cell, cell));
    }
    final dr = kQrDotRadius * cell;
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (qr.isDark(r, c) && !inFinder(r, c) && !inAlignment(r, c)) {
          ink.addOval(Rect.fromCircle(center: Offset((c + 0.5) * cell, (r + 0.5) * cell), radius: dr));
        }
      }
    }
    return QrStyledPaths._(ink, eyes, size);
  }
}
