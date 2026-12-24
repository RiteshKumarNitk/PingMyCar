// Google Play store images, rendered from the real app.
//
// Each phone screenshot is a real screen (real router, theme and widgets)
// filled by the same in-memory demo backend the layout tests use, shown in a
// phone outline under a short caption. The vehicle QR is drawn exactly like
// the server's qr.png (same matrix, dots and colours). The feature graphic
// uses the real QR sticker artwork. Nothing is mocked up by hand, so the
// images match what users get. Store QR codes open the How it works page.
//
// Skipped in normal test runs. To regenerate (from mobile/):
//   PMC_STORE_SHOTS=store flutter test --no-pub test/store_screenshots_test.dart
// Writes store/phone/*.png (1080 × 1920) and store/feature-graphic.png
// (1024 × 500): 24-bit PNG without alpha, as Google Play requires.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:pingmycar_mobile/core/api_client.dart';
import 'package:pingmycar_mobile/providers.dart';
import 'package:pingmycar_mobile/qr/qr_style.dart';
import 'package:pingmycar_mobile/qr/website_qr.dart';
import 'package:pingmycar_mobile/ui/components/brand_logo.dart';
import 'package:pingmycar_mobile/ui/router.dart';
import 'package:pingmycar_mobile/ui/stickers/sticker_designs.dart';
import 'package:pingmycar_mobile/ui/theme.dart';

import 'support/fakes.dart';

final _out = Platform.environment['PMC_STORE_SHOTS'];
final _boundary = GlobalKey();

const _navy = Color(0xFF0B1730);
const _blue = Color(0xFF2563EB);
const _cyan = Color(0xFF20C5C5);

/// Every QR code in the store images opens this page.
const _storeUrl = 'https://ping-my-car.vercel.app/how-it-works';

/// The app's screen size inside the phone outline (a 9:18.5 phone, like most
/// current Android phones), and the scale it is drawn at on the 360 × 640
/// canvas (× 3 = 1080 × 1920).
const _screen = Size(360, 740);
const _screenScale = 0.66;

class _Shot {
  const _Shot(this.file, this.path, this.caption);
  final String file;
  final String path;
  final String caption;
}

const _shots = [
  _Shot('01-home', '/home', 'Get a message when\nyour car needs moving'),
  _Shot('02-reply', '/messages/c1', 'Reply without sharing\nyour phone number'),
  _Shot('03-qr', '/vehicles/v1/qr', 'Anyone can scan your\nQR to message you'),
  _Shot('04-sticker', '/stickers/v1', 'Pick a sticker design\nand print it at home'),
  _Shot('05-visibility', '/vehicles/v1/visitors', 'You choose what\na visitor can see'),
  _Shot('06-messages', '/messages', 'All your messages\nin one place'),
];

void main() {
  setUpAll(loadRealFonts);

  for (final shot in _shots) {
    testWidgets('store screenshot ${shot.file}', skip: _out == null, (tester) async {
      final qrPng = await tester.runAsync(_serverStyleQrPng);
      debugNetworkImageHttpClientProvider = () => _PngHttpClient(qrPng!);
      try {
        await _setCanvas(tester, const Size(360, 640));
        final router = await _pumpFramed(tester, shot.caption);
        router.go(shot.path);
        for (var i = 0; i < 15; i++) {
          await tester.pump(const Duration(milliseconds: 100));
        }
        expect(router.routerDelegate.currentConfiguration.uri.path, Uri.parse(shot.path).path);
        await _loadImages(tester);
        expect(tester.takeException(), isNull);
        expect(find.text("Couldn't load the QR"), findsNothing);
        _expectFits(tester, shot.caption);
        await _save(tester, 'phone/${shot.file}.png', pixelRatio: 3);
      } finally {
        debugNetworkImageHttpClientProvider = null;
      }
    });
  }

  testWidgets('store feature graphic', skip: _out == null, (tester) async {
    await _setCanvas(tester, const Size(512, 250));
    await tester.pumpWidget(
      RepaintBoundary(
        key: _boundary,
        child: MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light(),
          home: const _FeatureGraphic(),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 200));
    await _loadImages(tester);
    expect(tester.takeException(), isNull);
    _expectFits(tester, _FeatureGraphic.tagline);
    await _save(tester, 'feature-graphic.png', pixelRatio: 2);
  });
}

/// Images decode outside the test's fake clock: finish every one on screen
/// (the brand logo, the QR) before the picture is taken.
Future<void> _loadImages(WidgetTester tester) async {
  await tester.runAsync(() async {
    for (final element in find.byType(Image).evaluate()) {
      await precacheImage((element.widget as Image).image, element);
    }
  });
  await tester.pump();
}

/// A caption that needs more lines than it may use would be cut off.
void _expectFits(WidgetTester tester, String text) {
  final paragraph = tester.renderObject<RenderParagraph>(find.text(text));
  expect(paragraph.didExceedMaxLines, isFalse, reason: '"$text" is cut off; shorten it');
}

/// The vehicle QR as the server draws it (lib/qr/png.ts): the website's QR
/// matrix in round dots, ink #0D1926 with dark-blue eyes, on white with a
/// 4-module quiet zone, 12 px per module.
Future<Uint8List> _serverStyleQrPng() async {
  final qr = WebsiteQr.encode(_storeUrl);
  const module = 12.0;
  final side = (qr.size + 8) * module;
  final recorder = ui.PictureRecorder();
  final canvas = Canvas(recorder)..drawRect(Rect.fromLTWH(0, 0, side, side), Paint()..color = Colors.white);
  final paths = QrStyledPaths.of(qr, module);
  canvas
    ..translate(4 * module, 4 * module)
    ..drawPath(paths.ink, Paint()..color = const Color(0xFF0D1926))
    ..drawPath(paths.eyes, Paint()..color = kQrEyeColor);
  final image = await recorder.endRecording().toImage(side.round(), side.round());
  final png = await image.toByteData(format: ui.ImageByteFormat.png);
  return png!.buffer.asUint8List();
}

/// Serves [png] for every image URL: the QR card loads the vehicle QR with
/// Image.network, which flutter_test otherwise answers with HTTP 400.
class _PngHttpClient implements HttpClient {
  _PngHttpClient(this.png);
  final Uint8List png;

  @override
  Future<HttpClientRequest> getUrl(Uri url) async => _PngRequest(png);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _PngRequest implements HttpClientRequest {
  _PngRequest(this.png);
  final Uint8List png;

  @override
  final HttpHeaders headers = _IgnoredHeaders();

  @override
  Future<HttpClientResponse> close() async => _PngResponse(png);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _IgnoredHeaders implements HttpHeaders {
  @override
  void add(String name, Object value, {bool preserveHeaderCase = false}) {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _PngResponse extends Stream<List<int>> implements HttpClientResponse {
  _PngResponse(this.png);
  final Uint8List png;

  @override
  int get statusCode => HttpStatus.ok;

  @override
  int get contentLength => png.length;

  @override
  HttpClientResponseCompressionState get compressionState => HttpClientResponseCompressionState.notCompressed;

  @override
  StreamSubscription<List<int>> listen(void Function(List<int>)? onData,
          {Function? onError, void Function()? onDone, bool? cancelOnError}) =>
      Stream<List<int>>.value(png).listen(onData, onError: onError, onDone: onDone, cancelOnError: cancelOnError);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _setCanvas(WidgetTester tester, Size size) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}

/// Pumps the real app inside the store frame and waits for the brand splash
/// to hand off, so the caller can navigate.
Future<GoRouter> _pumpFramed(WidgetTester tester, String caption) async {
  final api = ApiClient(tokenStore: FakeTokenStore());
  api.raw.httpClientAdapter = FakeBackend();
  final container = ProviderContainer(overrides: [
    tokenStoreProvider.overrideWithValue(FakeTokenStore()),
    apiClientProvider.overrideWithValue(api),
    authControllerProvider.overrideWith(
      () => TestAuthController(AuthState(status: AuthStatus.authenticated, user: testUser)),
    ),
  ]);
  addTearDown(container.dispose);
  final router = container.read(routerProvider);

  await tester.pumpWidget(
    RepaintBoundary(
      key: _boundary,
      child: _StoreFrame(
        caption: caption,
        app: UncontrolledProviderScope(
          container: container,
          child: MediaQuery(
            data: const MediaQueryData(
              size: _screen,
              devicePixelRatio: 3,
              padding: EdgeInsets.only(top: 24, bottom: 14),
              viewPadding: EdgeInsets.only(top: 24, bottom: 14),
              disableAnimations: true,
            ),
            child: MaterialApp.router(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(),
              routerConfig: router,
            ),
          ),
        ),
      ),
    ),
  );
  for (var i = 0; i < 20; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
  return router;
}

Future<void> _save(WidgetTester tester, String name, {required double pixelRatio}) async {
  await tester.runAsync(() async {
    final boundary = _boundary.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final ui.Image image = await boundary.toImage(pixelRatio: pixelRatio);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
    final file = File('$_out/$name')..parent.createSync(recursive: true);
    file.writeAsBytesSync(encodeRgbPng(bytes!.buffer.asUint8List(), image.width, image.height));
  });
}

/// Encodes premultiplied RGBA pixels as a 24-bit RGB PNG (no alpha channel:
/// Google Play rejects store images with one). Any translucent pixel is
/// composited onto the brand navy first.
Uint8List encodeRgbPng(Uint8List rgba, int width, int height) {
  final rows = Uint8List(height * (1 + width * 3));
  final bg = [_navy.r, _navy.g, _navy.b].map((v) => (v * 255).round()).toList();
  var o = 0;
  for (var y = 0; y < height; y++) {
    rows[o++] = 0; // filter: none
    for (var x = 0; x < width; x++) {
      final i = (y * width + x) * 4;
      final a = rgba[i + 3];
      final rest = 255 - a;
      rows[o++] = rgba[i] + bg[0] * rest ~/ 255;
      rows[o++] = rgba[i + 1] + bg[1] * rest ~/ 255;
      rows[o++] = rgba[i + 2] + bg[2] * rest ~/ 255;
    }
  }
  final out = BytesBuilder();
  void chunk(String type, List<int> data) {
    final body = Uint8List.fromList([...ascii.encode(type), ...data]);
    out
      ..add(_u32(data.length))
      ..add(body)
      ..add(_u32(_crc32(body)));
  }

  out.add(const [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  chunk('IHDR', [..._u32(width), ..._u32(height), 8, 2, 0, 0, 0]); // 8-bit RGB
  chunk('IDAT', ZLibCodec(level: 9).encode(rows));
  chunk('IEND', const []);
  return out.takeBytes();
}

List<int> _u32(int v) => [(v >> 24) & 0xFF, (v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF];

final _crcTable = List<int>.generate(256, (n) {
  var c = n;
  for (var k = 0; k < 8; k++) {
    c = (c & 1) != 0 ? 0xEDB88320 ^ (c >> 1) : c >> 1;
  }
  return c;
});

int _crc32(List<int> bytes) {
  var c = 0xFFFFFFFF;
  for (final b in bytes) {
    c = _crcTable[(c ^ b) & 0xFF] ^ (c >> 8);
  }
  return c ^ 0xFFFFFFFF;
}

/// A navy section like the app's own: soft blue glow top-right, cyan
/// bottom-left.
class _NavyBackdrop extends StatelessWidget {
  const _NavyBackdrop({required this.size, required this.child});
  final Size size;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    Widget glow(Color color, double d) => Container(
          width: d,
          height: d,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(colors: [color.withValues(alpha: 0.34), color.withValues(alpha: 0)]),
          ),
        );
    return ColoredBox(
      color: _navy,
      child: Stack(
        clipBehavior: Clip.hardEdge,
        children: [
          Positioned(right: -size.width * 0.45, top: -size.width * 0.5, child: glow(_blue, size.width * 1.2)),
          Positioned(left: -size.width * 0.55, bottom: -size.width * 0.45, child: glow(_cyan, size.width * 1.1)),
          Positioned.fill(child: child),
        ],
      ),
    );
  }
}

class _StoreFrame extends StatelessWidget {
  const _StoreFrame({required this.caption, required this.app});
  final String caption;
  final Widget app;

  @override
  Widget build(BuildContext context) {
    final inner = _screen * _screenScale;
    return Directionality(
      textDirection: TextDirection.ltr,
      child: _NavyBackdrop(
        size: const Size(360, 640),
        child: Column(
          children: [
            const SizedBox(height: 36),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 28),
              child: Text(
                caption,
                textAlign: TextAlign.center,
                maxLines: 2,
                style: const TextStyle(
                  fontFamily: AppTheme.fontFamily,
                  fontSize: 23,
                  height: 1.2,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.5,
                  color: Colors.white,
                  decoration: TextDecoration.none,
                ),
              ),
            ),
            const Spacer(),
            Container(
              padding: const EdgeInsets.all(5),
              decoration: BoxDecoration(
                color: const Color(0xFF050B18),
                borderRadius: BorderRadius.circular(30),
                border: Border.all(color: Colors.white.withValues(alpha: 0.16)),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(25),
                child: SizedBox.fromSize(
                  size: inner,
                  child: FittedBox(
                    fit: BoxFit.fill,
                    child: SizedBox.fromSize(
                      size: _screen,
                      child: Stack(children: [Positioned.fill(child: app), const _StatusBar()]),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }
}

/// A plain Android status bar, so the screen reads as a phone. It shows the
/// current time, like the demo messages' timestamps.
class _StatusBar extends StatelessWidget {
  const _StatusBar();

  @override
  Widget build(BuildContext context) {
    const ink = Color(0xFF172033);
    final now = DateTime.now();
    final clock = '${now.hour % 12 == 0 ? 12 : now.hour % 12}:${now.minute.toString().padLeft(2, '0')}';
    return Positioned(
      left: 0,
      right: 0,
      top: 0,
      height: 24,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 22),
        child: Row(
          children: [
            Text(
              clock,
              style: const TextStyle(fontFamily: AppTheme.fontFamily, fontSize: 12, fontWeight: FontWeight.w600, color: ink, decoration: TextDecoration.none),
            ),
            const Spacer(),
            const Icon(Icons.signal_cellular_alt, size: 14, color: ink),
            const SizedBox(width: 4),
            const Icon(Icons.wifi, size: 14, color: ink),
            const SizedBox(width: 4),
            const Icon(Icons.battery_full, size: 14, color: ink),
          ],
        ),
      ),
    );
  }
}

class _FeatureGraphic extends StatelessWidget {
  const _FeatureGraphic();

  static const tagline = 'People can reach you about your vehicle, without seeing your phone number.';

  @override
  Widget build(BuildContext context) {
    return const Material(
      type: MaterialType.transparency,
      child: _NavyBackdrop(
        size: Size(512, 250),
        child: Padding(
          padding: EdgeInsets.fromLTRB(40, 0, 46, 0),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        BrandMark(size: 36, inverse: true),
                        SizedBox(width: 11),
                        Text(
                          'OwnerPing',
                          style: TextStyle(fontFamily: AppTheme.fontFamily, fontSize: 28, fontWeight: FontWeight.w700, letterSpacing: -0.6, color: Colors.white),
                        ),
                      ],
                    ),
                    SizedBox(height: 14),
                    Text(
                      tagline,
                      maxLines: 3,
                      style: TextStyle(fontFamily: AppTheme.fontFamily, fontSize: 16, height: 1.4, fontWeight: FontWeight.w500, color: Color(0xD9FFFFFF)),
                    ),
                  ],
                ),
              ),
              SizedBox(width: 32),
              SizedBox(
                width: 134,
                child: StickerView(variant: StickerVariant.square, publicUrl: _storeUrl, vehicleType: 'CAR'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
