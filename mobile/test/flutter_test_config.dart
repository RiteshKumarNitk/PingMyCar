import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Runs before every test file. Loads the bundled Inter font so widget tests
/// lay text out with the app's real typeface: flutter_test does not load
/// pubspec fonts by itself, and an unknown family falls back to a test font
/// whose glyphs are 1em squares — far wider than Inter — so overflow checks
/// would fail on text that fits on a real phone.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  TestWidgetsFlutterBinding.ensureInitialized();
  final inter = FontLoader('Inter');
  for (final weight in ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    inter.addFont(rootBundle.load('assets/fonts/Inter-$weight.ttf'));
  }
  await inter.load();
  await testMain();
}
