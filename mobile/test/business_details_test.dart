// Business details: the app must show exactly what the website shows
// (config/business.json is the single source), and Settings must offer Help &
// Support (email + call), the Privacy Policy and the Terms.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/core/api_client.dart';
import 'package:pingmycar_mobile/core/business.dart';
import 'package:pingmycar_mobile/providers.dart';
import 'package:pingmycar_mobile/ui/router.dart';
import 'package:pingmycar_mobile/ui/theme.dart';

import 'support/fakes.dart';

Map<String, dynamic> _config() {
  // flutter test runs from mobile/, so the shared config is one level up.
  final file = File('../config/business.json');
  expect(file.existsSync(), isTrue, reason: 'config/business.json not found from ${Directory.current.path}');
  return jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;
}

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await loadRealFonts();
  });

  test('core/business.dart matches config/business.json (run scripts/sync-business-details.mjs if not)', () {
    final b = _config();
    final op = b['operator'] as Map<String, dynamic>;
    final a = op['address'] as Map<String, dynamic>;
    final contact = b['contact'] as Map<String, dynamic>;
    final g = b['grievanceOfficer'] as Map<String, dynamic>;
    final legal = b['legal'] as Map<String, dynamic>;
    expect(Business.productName, b['productName']);
    expect(Business.websiteUrl, b['websiteUrl']);
    expect(Business.operatorName, op['name']);
    expect(Business.cin, op['cin']);
    expect(Business.developerBrand, op['developerBrand']);
    expect(Business.developerUrl, op['developerUrl']);
    expect(Business.postalAddress,
        '${a['line1']}, ${a['line2']}, ${a['city']}, ${a['state']} ${a['postalCode']}, ${a['country']}');
    expect(Business.supportEmail, contact['supportEmail']);
    expect(Business.salesEmail, contact['salesEmail']);
    expect(Business.phoneDisplay, contact['phoneDisplay']);
    expect(Business.phoneE164, contact['phoneE164']);
    expect(Business.grievanceOfficerName, g['name']);
    expect(Business.grievanceOfficerEmail, g['email']);
    expect(Business.minimumAge, legal['minimumAge']);
    expect(Business.supportReplyBusinessDays, legal['supportReplyBusinessDays']);
    expect(Business.privacyPolicyUrl, '${b['websiteUrl']}/privacy-policy');
    expect(Business.deleteAccountUrl, '${b['websiteUrl']}/delete-account');
  });

  testWidgets('Settings offers Help & Support (email, call) and the legal pages', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final api = ApiClient(tokenStore: FakeTokenStore());
    api.raw.httpClientAdapter = FakeBackend();
    final container = ProviderContainer(overrides: [
      tokenStoreProvider.overrideWithValue(FakeTokenStore()),
      apiClientProvider.overrideWithValue(api),
      authControllerProvider.overrideWith(() => TestAuthController(AuthState(status: AuthStatus.authenticated, user: testUser))),
    ]);
    addTearDown(container.dispose);
    final router = container.read(routerProvider);
    await tester.pumpWidget(UncontrolledProviderScope(
      container: container,
      child: MaterialApp.router(theme: AppTheme.light(), routerConfig: router),
    ));
    await frames(tester, 20);
    router.go('/settings');
    await frames(tester, 10);

    for (final label in ['Help & Support', 'Email support', 'Call support', 'Legal', 'Privacy Policy', 'Terms & Conditions', 'Delete account']) {
      await tester.scrollUntilVisible(find.text(label), 200, scrollable: find.byType(Scrollable).first);
      expect(find.text(label), findsOneWidget, reason: label);
    }
    expect(find.textContaining(Business.supportEmail), findsOneWidget);
    expect(find.text(Business.phoneDisplay), findsOneWidget);
  });
}
Future<void> frames(WidgetTester tester, int n) async {
  for (var i = 0; i < n; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}
