// Home, vehicle first: the vehicle carousel, the quick controls that act on
// the vehicle in view, the newest-message card and the empty garage. Driven
// through the REAL router, repositories and models against the in-memory
// backend (test/support/fakes.dart).
//
// Set PMC_SHOTS=<dir> to also write a screenshot of the second vehicle.
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:pingmycar_mobile/core/api_client.dart';
import 'package:pingmycar_mobile/providers.dart';
import 'package:pingmycar_mobile/ui/router.dart';
import 'package:pingmycar_mobile/ui/screens/message_detail_screen.dart';
import 'package:pingmycar_mobile/ui/screens/sticker_designer_screen.dart';
import 'package:pingmycar_mobile/ui/screens/vehicle_detail_screen.dart';
import 'package:pingmycar_mobile/ui/screens/vehicle_form_screen.dart';
import 'package:pingmycar_mobile/ui/screens/vehicle_qr_screen.dart';
import 'package:pingmycar_mobile/ui/theme.dart';

import 'support/fakes.dart';

final _shots = Platform.environment['PMC_SHOTS'];
final _boundaryKey = GlobalKey();

Future<GoRouter> _pumpHome(WidgetTester tester, {bool empty = false}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  tester.view.padding = const FakeViewPadding(top: 24, bottom: 16);
  addTearDown(tester.view.reset);

  final api = ApiClient(tokenStore: FakeTokenStore());
  api.raw.httpClientAdapter = FakeBackend(empty: empty);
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
    UncontrolledProviderScope(
      container: container,
      child: RepaintBoundary(
        key: _boundaryKey,
        child: MediaQuery(
          data: MediaQueryData.fromView(tester.view).copyWith(disableAnimations: true),
          child: MaterialApp.router(
            debugShowCheckedModeBanner: false,
            theme: AppTheme.light(),
            routerConfig: router,
          ),
        ),
      ),
    ),
  );
  // Let the brand splash hand off first (reduced motion: ~0.9 s).
  for (var i = 0; i < 20; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
  router.go('/home');
  await _settle(tester);
  expect(_at(router), '/home');
  return router;
}

Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 15; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

/// The base location. Screens opened with push sit on top of it and are
/// checked by type, as in the other navigation tests.
String _at(GoRouter router) => router.routerDelegate.currentConfiguration.uri.toString();

T _top<T extends Widget>(WidgetTester tester) => tester.widget<T>(find.byType(T));

/// The card on show. (Invisible copies of every card size the carousel;
/// they sit outside the PageView.)
Finder _onStage(Finder finder) => find.descendant(of: find.byType(PageView), matching: finder);

Future<void> _shot(WidgetTester tester, String name) async {
  if (_shots == null) return;
  await tester.runAsync(() async {
    final boundary = _boundaryKey.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final ui.Image image = await boundary.toImage(pixelRatio: 2);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    Directory(_shots!).createSync(recursive: true);
    File('$_shots/$name.png').writeAsBytesSync(bytes!.buffer.asUint8List());
  });
}

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await loadRealFonts();
  });

  testWidgets('the first vehicle is on stage with its plate, status and readings', (tester) async {
    await _pumpHome(tester);
    expect(tester.takeException(), isNull);
    expect(_onStage(find.text('Honda City VX CVT Automatic')), findsOneWidget);
    expect(_onStage(find.text('RJ14 CD 4521')), findsOneWidget);
    expect(_onStage(find.text('QR active')), findsOneWidget);
    expect(_onStage(find.text('Silver car')), findsOneWidget);
    // Scans from the vehicle; unread from the conversation list (c1 has 2).
    expect(_onStage(find.text('14')), findsOneWidget);
    expect(_onStage(find.text('3h ago')), findsOneWidget);
    expect(_onStage(find.text('Unread')), findsOneWidget);
    expect(_onStage(find.text('2')), findsOneWidget);
    // One vehicle at a time.
    expect(_onStage(find.text('Activa')), findsNothing);
  });

  testWidgets('swiping shows the next vehicle, and the controls follow it', (tester) async {
    await _pumpHome(tester);
    await tester.drag(find.byType(PageView), const Offset(-300, 0));
    await _settle(tester);

    expect(_onStage(find.text('Activa')), findsOneWidget);
    expect(_onStage(find.text('Honda City VX CVT Automatic')), findsNothing);
    // No plate: its kind instead. QR off, never scanned, nothing unread.
    expect(_onStage(find.text('Scooter')), findsOneWidget);
    expect(_onStage(find.text('QR off')), findsOneWidget);
    expect(_onStage(find.text('None yet')), findsOneWidget);
    expect(_onStage(find.text('0')), findsNWidgets(2));
    await _shot(tester, 'home-second-vehicle-390x844');

    await tester.tap(find.bySemanticsLabel('QR code for Activa'));
    await _settle(tester);
    expect(_top<VehicleQrScreen>(tester).vehicleId, 'v2');
  });

  testWidgets('quick controls act on the vehicle in view', (tester) async {
    final router = await _pumpHome(tester);
    await tester.tap(find.bySemanticsLabel('Stickers for Honda City VX CVT Automatic'));
    await _settle(tester);
    expect(_top<StickerDesignerScreen>(tester).vehicleId, 'v1');

    router.go('/home');
    await _settle(tester);
    await tester.tap(find.bySemanticsLabel('Messages about Honda City VX CVT Automatic'));
    await _settle(tester);
    expect(_at(router), '/messages?vehicle=v1');

    router.go('/home');
    await _settle(tester);
    await tester.tap(find.bySemanticsLabel('Add vehicle'));
    await _settle(tester);
    expect(_top<VehicleFormScreen>(tester).vehicleId, isNull);
  });

  testWidgets('tapping the vehicle opens it; its unread reading opens its messages', (tester) async {
    final router = await _pumpHome(tester);
    await tester.tap(_onStage(find.text('Honda City VX CVT Automatic')));
    await _settle(tester);
    expect(_top<VehicleDetailScreen>(tester).vehicleId, 'v1');

    router.go('/home');
    await _settle(tester);
    await tester.tap(_onStage(find.text('Unread')));
    await _settle(tester);
    expect(_at(router), '/messages?vehicle=v1');
  });

  testWidgets('the newest unread message gets a card; Reply opens its thread', (tester) async {
    await _pumpHome(tester);
    expect(find.text('2 new messages'), findsOneWidget);
    expect(find.text('Hi, your headlights are still on. Parked near gate 2.'), findsWidgets);
    expect(find.text('4m ago'), findsWidgets);
    await tester.tap(find.text('Reply'));
    await _settle(tester);
    expect(_top<MessageDetailScreen>(tester).conversationId, 'c1');
  });

  testWidgets('empty garage: an empty stage that adds the first vehicle, no controls', (tester) async {
    await _pumpHome(tester, empty: true);
    expect(tester.takeException(), isNull);
    expect(find.text('Add your first vehicle'), findsOneWidget);
    expect(find.byType(PageView), findsNothing);
    expect(find.bySemanticsLabel('Stickers'), findsNothing);
    // Nothing unread: no message card.
    expect(find.text('Reply'), findsNothing);
    await tester.tap(find.text('Add vehicle'));
    await _settle(tester);
    expect(_top<VehicleFormScreen>(tester).vehicleId, isNull);
  });
}
