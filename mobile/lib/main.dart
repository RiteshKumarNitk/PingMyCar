import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'bootstrap.dart';
import 'core/api_client.dart';
import 'providers.dart';
import 'services/fcm/fcm_bootstrap.dart';
import 'ui/router.dart';
import 'ui/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // The bundled Inter font's licence, listed on the licences page.
  LicenseRegistry.addLicense(() async* {
    yield LicenseEntryWithLineBreaks(['Inter'], await rootBundle.loadString('assets/fonts/Inter-OFL.txt'));
  });
  final container = ProviderContainer();

  // Any 401 anywhere funnels through here: the router's auth redirect sends
  // the owner back to Google sign-in. No second login mechanism is created.
  sessionExpired.addListener(() {
    container.read(authControllerProvider.notifier).forceSignOut();
  });

  // Restore session from the stored bearer token, if any.
  unawaited(container.read(authControllerProvider.notifier).restoreSession());

  // First frame (the splash) is drawn right away — nothing waits on Firebase.
  runApp(UncontrolledProviderScope(container: container, child: const OwnerPingApp()));

  // Then initialize Firebase and bind FCM listeners (token refresh,
  // foreground messages, notification taps). Token registration itself
  // happens after sign-in + permission. On web or without native config
  // Firebase is unavailable and FCM no-ops instead of crashing.
  unawaited(bootstrapFirebase().then((ok) => bootstrapFcm(container, firebaseAvailable: ok)));
}

class OwnerPingApp extends ConsumerWidget {
  const OwnerPingApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp.router(
      title: 'OwnerPing',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: ThemeMode.system,
      routerConfig: ref.watch(routerProvider),
    );
  }
}
