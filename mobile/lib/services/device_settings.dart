import 'dart:io' show Platform;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Android helpers on the app's settings channel (MainActivity.kt): the
/// phone's maker, to show the right battery steps, and OwnerPing's app-info
/// page, where Battery and Notifications live. Every call is a safe no-op
/// (null / false) on other platforms and in tests.
class DeviceSettings {
  const DeviceSettings();

  static const _channel = MethodChannel('app.ownerping/notification_settings');

  bool get _android => !kIsWeb && Platform.isAndroid;

  /// Lower-case maker such as "xiaomi" or "samsung"; null when unknown.
  Future<String?> manufacturer() async {
    if (!_android) return null;
    try {
      final value = await _channel.invokeMethod<String>('manufacturer');
      return (value == null || value.isEmpty) ? null : value.toLowerCase();
    } on PlatformException {
      return null;
    } on MissingPluginException {
      return null;
    }
  }

  /// Settings → Apps → OwnerPing. False when it couldn't be opened.
  Future<bool> openAppDetails() async {
    if (!_android) return false;
    try {
      return await _channel.invokeMethod<bool>('appDetails') ?? false;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }
}

final deviceSettingsProvider = Provider<DeviceSettings>((ref) => const DeviceSettings());

/// Where the battery setting that holds back alerts usually lives on this
/// maker's phones. Menus differ between models and versions, so the steps
/// stay short and start from OwnerPing's own app settings.
String batteryStepsFor(String? manufacturer) {
  final m = manufacturer ?? '';
  bool any(List<String> names) => names.any(m.contains);
  if (any(['xiaomi', 'redmi', 'poco'])) {
    return 'On Xiaomi, Redmi and POCO phones: in OwnerPing\'s app settings, set Battery saver to "No restrictions" and turn on Autostart.';
  }
  if (any(['oppo', 'realme', 'oneplus'])) {
    return 'On Oppo, Realme and OnePlus phones: in OwnerPing\'s app settings, open Battery and allow background activity (and auto launch, if you see it).';
  }
  if (any(['vivo', 'iqoo'])) {
    return 'On Vivo and iQOO phones: in OwnerPing\'s app settings, open Battery and allow background power use.';
  }
  if (any(['samsung'])) {
    return 'On Samsung phones: in OwnerPing\'s app settings, set Battery to "Unrestricted", and keep OwnerPing out of "Sleeping apps".';
  }
  if (any(['huawei', 'honor'])) {
    return 'On Huawei and Honor phones: Settings → Battery → App launch → OwnerPing → Manage manually, with every switch on.';
  }
  return 'In OwnerPing\'s app settings, open Battery and choose "Unrestricted" (some phones call it "No restrictions" or "Don\'t optimise").';
}
