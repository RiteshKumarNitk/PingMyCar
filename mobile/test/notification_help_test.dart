// Settings → Notifications: "Send a test notification" (the result wording
// and the API call) and "Alerts not arriving?" (battery steps for the phone's
// maker, shown to signed-in owners, hidden in demo mode).
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/core/api_client.dart';
import 'package:pingmycar_mobile/providers.dart';
import 'package:pingmycar_mobile/repositories/repositories.dart';
import 'package:pingmycar_mobile/services/device_settings.dart';
import 'package:pingmycar_mobile/ui/router.dart';
import 'package:pingmycar_mobile/ui/theme.dart';

import 'support/fakes.dart';

/// Answers POST /api/devices/test like the server, and records the call.
class _TestPushBackend implements HttpClientAdapter {
  String? method;
  String? path;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    method = options.method;
    path = options.path;
    return ResponseBody.fromString(
      jsonEncode({
        'web': {'configured': true, 'devices': 1, 'delivered': 1},
        'mobile': {'configured': true, 'devices': 2, 'delivered': 1},
      }),
      200,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

class _FakeDeviceSettings extends DeviceSettings {
  const _FakeDeviceSettings(this.maker);
  final String? maker;

  @override
  Future<String?> manufacturer() async => maker;

  @override
  Future<bool> openAppDetails() async => true;
}

TestNotificationResult _result({bool configured = true, int devices = 1, int delivered = 1}) =>
    TestNotificationResult.fromJson({
      'web': {'configured': true, 'devices': 0, 'delivered': 0},
      'mobile': {'configured': configured, 'devices': devices, 'delivered': delivered},
    });

Future<void> frames(WidgetTester tester, int n) async {
  for (var i = 0; i < n; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _openNotifications(
  WidgetTester tester, {
  required AuthState auth,
  String? maker,
  Size size = const Size(390, 844),
  double textScale = 1,
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  final api = ApiClient(tokenStore: FakeTokenStore());
  api.raw.httpClientAdapter = FakeBackend();
  final container = ProviderContainer(overrides: [
    tokenStoreProvider.overrideWithValue(FakeTokenStore()),
    apiClientProvider.overrideWithValue(api),
    authControllerProvider.overrideWith(() => TestAuthController(auth)),
    deviceSettingsProvider.overrideWithValue(_FakeDeviceSettings(maker)),
  ]);
  addTearDown(container.dispose);
  final router = container.read(routerProvider);
  await tester.pumpWidget(UncontrolledProviderScope(
    container: container,
    child: MaterialApp.router(theme: AppTheme.light(), routerConfig: router),
  ));
  await frames(tester, 20);
  router.go('/settings/notifications');
  await frames(tester, 10);
}

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await loadRealFonts();
  });

  group('test notification result', () {
    test('says where it went', () {
      expect(_result().message, startsWith('Test sent to your phone. It should arrive within a few seconds.'));
      expect(_result(devices: 2, delivered: 2).message, startsWith('Test sent to 2 phones.'));
    });

    test('explains why nothing arrived', () {
      expect(_result(configured: false, delivered: 0).message, "Phone notifications aren't set up on the server yet.");
      expect(_result(devices: 0, delivered: 0).message, startsWith("This phone isn't connected for alerts yet."));
      expect(_result(devices: 1, delivered: 0).message, startsWith("The test couldn't be delivered."));
    });

    test('a server-side push problem is not blamed on the phone', () {
      TestNotificationResult failed(String error) => TestNotificationResult.fromJson({
            'mobile': {'configured': true, 'devices': 1, 'delivered': 0, 'error': error},
          });
      expect(failed('sender-mismatch').message, contains("This isn't a problem with your phone."));
      expect(failed('credentials').message, contains("This isn't a problem with your phone."));
      expect(failed('token-expired').message, contains('send the test again'));
      expect(failed('other').message, startsWith("The test couldn't be delivered."));
    });

    test('a malformed answer reads as not set up rather than crashing', () {
      expect(TestNotificationResult.fromJson(const {}).message, "Phone notifications aren't set up on the server yet.");
    });

    test('the repository POSTs to /api/devices/test and reads the phone result', () async {
      final backend = _TestPushBackend();
      final api = ApiClient(tokenStore: FakeTokenStore());
      api.raw.httpClientAdapter = backend;
      final result = await DeviceRepository(api).sendTestNotification();
      expect(backend.method, 'POST');
      expect(backend.path, '/api/devices/test');
      expect(result.mobileDelivered, 1);
      expect(result.mobileDevices, 2);
      expect(result.webDelivered, 1);
    });
  });

  test('battery steps match the phone maker', () {
    for (final maker in ['xiaomi', 'redmi', 'poco']) {
      expect(batteryStepsFor(maker), contains('Xiaomi, Redmi and POCO'), reason: maker);
    }
    expect(batteryStepsFor('oneplus'), contains('Oppo, Realme and OnePlus'));
    expect(batteryStepsFor('vivo'), contains('Vivo and iQOO'));
    expect(batteryStepsFor('samsung'), contains('Unrestricted'));
    expect(batteryStepsFor('huawei'), contains('App launch'));
    expect(batteryStepsFor('google'), startsWith("In OwnerPing's app settings, open Battery"));
    expect(batteryStepsFor(null), startsWith("In OwnerPing's app settings, open Battery"));
  });

  testWidgets("Notifications shows the battery help for this phone's maker", (tester) async {
    await _openNotifications(tester, auth: AuthState(status: AuthStatus.authenticated, user: testUser), maker: 'xiaomi');
    final list = find.byType(Scrollable).first;
    await tester.scrollUntilVisible(find.text('Open app settings'), 200, scrollable: list);
    expect(find.text('Alerts not arriving?'), findsOneWidget);
    expect(find.textContaining('Xiaomi, Redmi and POCO'), findsOneWidget);
    expect(find.text('Open app settings'), findsOneWidget);
  });

  testWidgets('the battery help fits a 320 dp phone at 200 % text', (tester) async {
    await _openNotifications(
      tester,
      auth: AuthState(status: AuthStatus.authenticated, user: testUser),
      maker: 'samsung',
      size: const Size(320, 640),
      textScale: 2,
    );
    final list = find.byType(Scrollable).first;
    await tester.scrollUntilVisible(find.text('Open app settings'), 200, scrollable: list);
    expect(tester.takeException(), isNull);
    expect(find.textContaining('Unrestricted'), findsOneWidget);
  });

  testWidgets('the battery help is hidden in demo mode', (tester) async {
    await _openNotifications(tester, auth: const AuthState(status: AuthStatus.guest), maker: 'xiaomi');
    expect(find.text('Not available in demo mode'), findsOneWidget);
    expect(find.text('Alerts not arriving?'), findsNothing);
  });
}
