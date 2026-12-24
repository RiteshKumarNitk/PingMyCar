import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../providers.dart';
import '../../services/fcm/fcm_bootstrap.dart';
import '../theme.dart';
import 'app_button.dart';
import 'dialogs.dart';
import 'info_banner.dart';

/// The owner is asked at most once per app launch, so "Not now" isn't
/// repeated every time Home opens. The banner stays until alerts are on.
bool _askedThisLaunch = false;

@visibleForTesting
void resetNotificationAskForTest() => _askedThisLaunch = false;

/// Home's ask and reminder when this phone won't show OwnerPing alerts.
///
/// Android 13 and later start every app with notifications off, so a new
/// owner would never hear about a visitor's message. When they're off, the
/// owner is asked once per launch (this app's explanation, then Android's
/// own dialog), and a banner with a button stays on Home until they're on.
/// Nothing shows in a demo session or a build without Firebase. The state
/// is read again from the phone whenever the app comes back to the
/// foreground (e.g. from system settings).
class NotificationsOffBanner extends ConsumerStatefulWidget {
  const NotificationsOffBanner({super.key});

  @override
  ConsumerState<NotificationsOffBanner> createState() => _NotificationsOffBannerState();
}

class _NotificationsOffBannerState extends ConsumerState<NotificationsOffBanner> with WidgetsBindingObserver {
  NotificationStatus? _status;
  bool _working = false;

  /// The owner said no to Android's dialog this launch: the next tap opens
  /// system settings instead of asking again.
  bool _declined = false;

  bool get _off => _status == NotificationStatus.disabled || _status == NotificationStatus.channelOff;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _check(ask: true);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _check();
  }

  Future<void> _check({bool ask = false}) async {
    final auth = ref.read(authControllerProvider);
    if (auth.status != AuthStatus.authenticated) return; // demo sessions included
    final fcm = ref.read(fcmInstanceProvider);
    if (fcm == null) return; // Firebase still starting: build() listens for it.
    final wasOff = _off;
    final status = await fcm.status();
    if (!mounted) return;
    setState(() => _status = status);
    if (status == NotificationStatus.enabled) {
      if (wasOff) await _confirmOn(fcm);
      return;
    }
    if (ask && _off && !_askedThisLaunch) {
      _askedThisLaunch = true;
      final yes = await confirmDialog(
        context,
        icon: Icons.notifications_active_outlined,
        title: 'Turn on notifications?',
        message:
            "OwnerPing alerts you as soon as someone scans your QR and sends you a message. With notifications off, you'll only see messages when you open the app.",
        confirmLabel: 'Turn on',
        cancelLabel: 'Not now',
      );
      if (yes && mounted) await _turnOn();
    }
  }

  Future<void> _confirmOn(FcmService fcm) async {
    setState(() => _status = NotificationStatus.enabled);
    // Make sure the server has this phone's current token.
    await fcm.syncToken(force: true);
    _toast("Notifications are on. You'll be alerted about new messages.");
  }

  void _toast(String message) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _turnOn() async {
    final fcm = ref.read(fcmInstanceProvider);
    if (fcm == null || _working) return;
    setState(() => _working = true);
    try {
      if (_status == NotificationStatus.disabled && !_declined) {
        switch (await fcm.askPermission()) {
          case PermissionAsk.granted:
            if (mounted) await _confirmOn(fcm);
            return;
          case PermissionAsk.declined:
            if (mounted) setState(() => _declined = true);
            return;
          case PermissionAsk.unavailable:
            if (mounted) setState(() => _status = NotificationStatus.unavailable);
            return;
          case PermissionAsk.blocked:
            break; // Android showed no dialog: only system settings can change it.
        }
      }
      // Refused before, switched off for the app, or the message channel is
      // muted. The state is read again when the owner comes back.
      final opened = await fcm.openSystemSettings(channel: _status == NotificationStatus.channelOff);
      if (!opened) _toast('Open Settings → Apps → OwnerPing → Notifications to allow alerts.');
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(fcmInstanceProvider, (prev, next) {
      if (prev == null && next != null) _check(ask: true);
    });
    if (!_off) return const SizedBox.shrink();
    final muted = _status == NotificationStatus.channelOff;
    final toSettings = muted || _declined;
    return Padding(
      padding: const EdgeInsets.only(bottom: Space.lg),
      child: InfoBanner(
        muted
            ? "OwnerPing's message alerts are switched off in your phone's settings."
            : "You won't know when someone messages you about your vehicle.",
        title: muted ? 'Message alerts are muted' : 'Notifications are off',
        tone: BannerTone.warning,
        icon: Icons.notifications_off_outlined,
        action: AppButton(
          label: toSettings ? 'Open settings' : 'Turn on notifications',
          icon: toSettings ? Icons.settings_outlined : Icons.notifications_active_outlined,
          expand: false,
          compact: true,
          loading: _working,
          onPressed: _turnOn,
        ),
      ),
    );
  }
}
