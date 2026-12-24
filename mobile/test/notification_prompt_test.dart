// Home asks the owner to turn on notifications (Android 13+ starts with them
// off), once per launch, and keeps a banner until they're on.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/core/token_store.dart';
import 'package:pingmycar_mobile/providers.dart';
import 'package:pingmycar_mobile/repositories/repositories.dart';
import 'package:pingmycar_mobile/services/fcm/fcm_bootstrap.dart';
import 'package:pingmycar_mobile/services/fcm/fcm_service.dart' show FcmDeps;
import 'package:pingmycar_mobile/ui/components/components.dart';

import 'support/fakes.dart';

class _NoDeps implements FcmDeps {
  @override
  String? get signedInUserId => 'u1';

  @override
  DeviceRepository get deviceRepository => throw UnimplementedError();

  @override
  TokenStore get tokenStore => throw UnimplementedError();

  @override
  UnreadCountSignal get unreadSignal => throw UnimplementedError();

  @override
  DeepLinkSignal get deepLinkSignal => throw UnimplementedError();
}

/// The phone's notification state and Android's answer, under test control.
class _FakeFcm extends FcmService {
  _FakeFcm(this.current, {this.answer = PermissionAsk.granted}) : super(_NoDeps(), firebaseAvailable: true);

  NotificationStatus current;
  PermissionAsk answer;
  int asks = 0;
  int syncs = 0;
  final settingsOpened = <bool>[]; // the `channel` flag of each call

  @override
  Future<NotificationStatus> status() async => current;

  @override
  Future<PermissionAsk> askPermission() async {
    asks++;
    if (answer == PermissionAsk.granted) current = NotificationStatus.enabled;
    return answer;
  }

  @override
  Future<bool> openSystemSettings({bool channel = false}) async {
    settingsOpened.add(channel);
    return true;
  }

  @override
  Future<bool> syncToken({bool force = false, bool throwOnError = false}) async {
    syncs++;
    return true;
  }
}

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await loadRealFonts();
  });

  setUp(resetNotificationAskForTest);

  Future<void> pump(WidgetTester tester, _FakeFcm fcm, {AuthStatus auth = AuthStatus.authenticated}) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(ProviderScope(
      overrides: [
        authControllerProvider.overrideWith(
          () => TestAuthController(AuthState(status: auth, user: auth == AuthStatus.authenticated ? testUser : null)),
        ),
        fcmInstanceProvider.overrideWith((ref) => fcm),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(body: ListView(children: const [NotificationsOffBanner(), Text('Your vehicles')])),
      ),
    ));
    await tester.pumpAndSettle();
  }

  testWidgets('off: asks once; "Turn on" shows Android\'s dialog, then the banner goes away', (tester) async {
    final fcm = _FakeFcm(NotificationStatus.disabled);
    await pump(tester, fcm);

    expect(find.text('Turn on notifications?'), findsOneWidget);
    expect(find.text('Not now'), findsOneWidget);
    await tester.tap(find.text('Turn on'));
    await tester.pumpAndSettle();

    expect(fcm.asks, 1);
    expect(fcm.syncs, 1, reason: 'the server gets this phone\'s token right away');
    expect(find.text('Notifications are off'), findsNothing);
    expect(find.textContaining('Notifications are on'), findsOneWidget);
    expect(fcm.settingsOpened, isEmpty);
  });

  testWidgets('"Not now" keeps a banner, and the question isn\'t repeated in the same launch', (tester) async {
    final fcm = _FakeFcm(NotificationStatus.disabled);
    await pump(tester, fcm);
    await tester.tap(find.text('Not now'));
    await tester.pumpAndSettle();

    expect(fcm.asks, 0, reason: 'Android\'s dialog is saved for when the owner says yes');
    expect(find.text('Notifications are off'), findsOneWidget);
    expect(find.text('Turn on notifications'), findsOneWidget);

    // Home opened again later in the same launch: banner, no second question.
    await tester.pumpWidget(const SizedBox());
    await pump(tester, fcm);
    expect(find.text('Turn on notifications?'), findsNothing);
    expect(find.text('Notifications are off'), findsOneWidget);

    // The banner's button asks Android.
    await tester.tap(find.text('Turn on notifications'));
    await tester.pumpAndSettle();
    expect(fcm.asks, 1);
    expect(find.text('Notifications are off'), findsNothing);
  });

  testWidgets('saying no to Android\'s dialog isn\'t followed by settings; the next tap opens them', (tester) async {
    final fcm = _FakeFcm(NotificationStatus.disabled, answer: PermissionAsk.declined);
    await pump(tester, fcm);
    await tester.tap(find.text('Turn on'));
    await tester.pumpAndSettle();

    expect(fcm.asks, 1);
    expect(fcm.settingsOpened, isEmpty);
    expect(find.text('Open settings'), findsOneWidget);

    await tester.tap(find.text('Open settings'));
    await tester.pumpAndSettle();
    expect(fcm.asks, 1, reason: 'not asked again');
    expect(fcm.settingsOpened, [false]);
  });

  testWidgets('when Android shows no dialog any more, "Turn on" opens the app\'s notification settings', (tester) async {
    final fcm = _FakeFcm(NotificationStatus.disabled, answer: PermissionAsk.blocked);
    await pump(tester, fcm);
    await tester.tap(find.text('Turn on'));
    await tester.pumpAndSettle();

    expect(fcm.settingsOpened, [false]);
    expect(find.text('Notifications are off'), findsOneWidget);

    // Turned on in system settings, then back to the app.
    fcm.current = NotificationStatus.enabled;
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();
    expect(find.text('Notifications are off'), findsNothing);
    expect(fcm.syncs, 1);
  });

  testWidgets('a muted message channel opens that channel\'s settings', (tester) async {
    final fcm = _FakeFcm(NotificationStatus.channelOff);
    await pump(tester, fcm);
    await tester.tap(find.text('Not now'));
    await tester.pumpAndSettle();

    expect(find.text('Message alerts are muted'), findsOneWidget);
    await tester.tap(find.text('Open settings'));
    await tester.pumpAndSettle();
    expect(fcm.asks, 0);
    expect(fcm.settingsOpened, [true]);
  });

  testWidgets('nothing shows when notifications are on', (tester) async {
    final fcm = _FakeFcm(NotificationStatus.enabled);
    await pump(tester, fcm);
    expect(find.text('Turn on notifications?'), findsNothing);
    expect(find.text('Notifications are off'), findsNothing);
    expect(find.text('Your vehicles'), findsOneWidget);
  });

  testWidgets('demo sessions and builds without Firebase are never asked', (tester) async {
    final guest = _FakeFcm(NotificationStatus.disabled);
    await pump(tester, guest, auth: AuthStatus.guest);
    expect(find.text('Turn on notifications?'), findsNothing);
    expect(find.text('Notifications are off'), findsNothing);

    await tester.pumpWidget(const SizedBox());
    final noFirebase = _FakeFcm(NotificationStatus.unavailable);
    await pump(tester, noFirebase);
    expect(find.text('Turn on notifications?'), findsNothing);
    expect(find.text('Notifications are off'), findsNothing);
  });

  testWidgets('fits a small phone at large text sizes', (tester) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final fcm = _FakeFcm(NotificationStatus.disabled);
    await tester.pumpWidget(ProviderScope(
      overrides: [
        authControllerProvider.overrideWith(
          () => TestAuthController(AuthState(status: AuthStatus.authenticated, user: testUser)),
        ),
        fcmInstanceProvider.overrideWith((ref) => fcm),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(2)),
          child: child!,
        ),
        home: const Scaffold(body: SingleChildScrollView(child: NotificationsOffBanner())),
      ),
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('Not now'));
    await tester.pumpAndSettle();
    expect(find.text('Turn on notifications'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
