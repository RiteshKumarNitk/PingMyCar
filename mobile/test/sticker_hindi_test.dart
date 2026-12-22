// Hindi + English stickers: the outlines match the copy, parse into real
// paths, stay inside each design, and every design renders in both
// languages. PMC_STICKERS=<dir> also writes the Hindi renders as PNG.
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/ui/stickers/hindi_glyphs.dart';
import 'package:pingmycar_mobile/ui/stickers/sticker_designs.dart';

import 'support/fakes.dart';

const _publicUrl = 'https://ping-my-car.vercel.app/v/ABCD2345';

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await loadRealFonts();
  });

  test('generated outlines match StickerCopy (regenerate after changing it)', () {
    expect(HindiLine.headline.text, StickerCopy.hiHeadline);
    expect(HindiLine.cta.text, StickerCopy.hiCta);
    expect(HindiLine.trust.text, StickerCopy.hiTrust);
    expect(HindiLine.plateSub.text, StickerCopy.hiPlateSub);
  });

  test('outlines parse into closed paths about one em tall', () {
    for (final line in HindiLine.values) {
      final b = hindiPath(line).getBounds();
      expect(b.width, greaterThan(line.advance * 0.9), reason: line.name);
      expect(b.width, lessThanOrEqualTo(line.advance + 50), reason: line.name);
      // Devanagari sits above the baseline (y < 0), with matras below.
      expect(b.top, lessThan(-600), reason: line.name);
      expect(b.bottom, lessThan(400), reason: line.name);
    }
  });

  test('languages: English default; Hindi stays in the painter (no switch in the UI)', () {
    expect(StickerLang.values.map((l) => l.name), ['en', 'hi']);
    expect(StickerLang.hi.label, contains('English'));
  });

  for (final variant in StickerVariant.values) {
    testWidgets('${variant.name} renders in Hindi + English', (tester) async {
      final spec = kStickerSpecs[variant]!;
      final key = GlobalKey();
      tester.view.physicalSize = Size(spec.viewW * 2 + 40, spec.viewH * 2 + 40);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: ThemeData(fontFamily: 'Roboto'),
          home: ColoredBox(
            color: Colors.white,
            child: Center(
              child: SizedBox(
                width: spec.viewW * 2,
                child: RepaintBoundary(
                  key: key,
                  child: StickerView(
                    variant: variant,
                    publicUrl: _publicUrl,
                    vehicleType: 'CAR',
                    lang: StickerLang.hi,
                    shadow: false,
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      expect(find.bySemanticsLabel(RegExp(r'Hindi \+ English')), findsOneWidget);

      final dir = Platform.environment['PMC_STICKERS'];
      if (dir != null) {
        await tester.runAsync(() async {
          final boundary = key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
          final ui.Image image = await boundary.toImage(pixelRatio: 1);
          final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
          Directory(dir).createSync(recursive: true);
          File('$dir/flutter-hi-${variant.name}.png').writeAsBytesSync(bytes!.buffer.asUint8List());
        });
      }
    });
  }

  test('Hindi print export differs from English but keeps the size', () async {
    final en = await renderStickerPng(variant: StickerVariant.round, publicUrl: _publicUrl, dpi: 150);
    final hi = await renderStickerPng(variant: StickerVariant.round, publicUrl: _publicUrl, dpi: 150, lang: StickerLang.hi);
    int be(List<int> p, int o) => (p[o] << 24) | (p[o + 1] << 16) | (p[o + 2] << 8) | p[o + 3];
    expect(be(hi, 16), be(en, 16));
    expect(be(hi, 20), be(en, 20));
    expect(hi, isNot(equals(en)));
  });
}
