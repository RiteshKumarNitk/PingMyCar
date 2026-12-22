import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../providers.dart';
import 'screens/home_shell.dart';
import 'screens/home_screen.dart';
import 'screens/messages_screen.dart';
import 'screens/message_detail_screen.dart';
import 'screens/vehicles_screen.dart';
import 'screens/vehicle_detail_screen.dart';
import 'screens/vehicle_form_screen.dart';
import 'screens/vehicle_qr_screen.dart';
import 'screens/contact_profile_screen.dart';
import 'screens/stickers_screen.dart';
import 'screens/sticker_designer_screen.dart';
import 'screens/sticker_preview_screen.dart';
import 'stickers/sticker_designs.dart';
import 'screens/profile_screen.dart';
import 'screens/settings/settings_screen.dart';
import 'screens/settings/notifications_screen.dart';
import 'screens/settings/privacy_screen.dart';
import 'screens/settings/delete_account_screen.dart';
import 'screens/settings/identity_screen.dart';
import 'screens/login_screen.dart';
import 'screens/splash_screen.dart';

final _rootNavigatorKey = GlobalKey<NavigatorState>();
final _shellNavigatorKey = GlobalKey<NavigatorState>();

/// Bridges auth-state changes into a Listenable for GoRouter's
/// refreshListenable — the router object itself is created once and never
/// rebuilt, so navigation state survives auth transitions.
class _AuthListenable extends ChangeNotifier {
  _AuthListenable(Ref ref) {
    ref.listen(authControllerProvider, (_, __) => notifyListeners());
    ref.onDispose(notifyListeners);
  }
}

/// Forwards notification-tap routes into the router. The route is only a
/// hint — the target screen fetches from the backend, which enforces
/// ownership; a deep link never bypasses authentication or authorization.
class _DeepLinkBinding {
  _DeepLinkBinding(this._ref, this._router) : _signal = _ref.read(deepLinkSignalProvider) {
    _signal.addListener(_onRoute);
    // A tap that came in before the session was restored (cold start) or
    // while signed out waits here, and opens once the owner is signed in.
    _ref.listen(authControllerProvider, (_, next) {
      if (next.status == AuthStatus.authenticated) _flush();
    });
    _ref.onDispose(_dispose);
  }

  final Ref _ref;
  final GoRouter _router;
  // Held directly: providers must not be read while the container disposes.
  final DeepLinkSignal _signal;
  bool _disposed = false;
  String? _pending;

  void _onRoute(String? route) {
    if (_disposed || route == null) return;
    _pending = route;
    _flush();
  }

  void _flush() {
    final route = _pending;
    if (_disposed || route == null) return;
    // Never open a conversation for a guest or before the session is known.
    if (_ref.read(authControllerProvider).status != AuthStatus.authenticated) return;
    _pending = null;
    // Cold start from a notification tap: skip the splash — land on the
    // dashboard, then open the conversation on top of it (so Back returns
    // to the dashboard instead of the splash).
    final at = _router.routerDelegate.currentConfiguration.uri.path;
    if (at == '/splash' || at == '/login' || at.isEmpty) {
      _router.go('/home');
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!_disposed) _router.push(route);
      });
      return;
    }
    _router.push(route);
  }

  void _dispose() {
    _disposed = true;
    _signal.removeListener(_onRoute);
  }
}

/// Screens a guest/demo session can't use (they act on a real account).
const _ownerOnly = {'/settings/delete-account', '/settings/identity'};

final routerProvider = Provider<GoRouter>((ref) {
  final router = GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/splash',
    refreshListenable: _AuthListenable(ref),
    redirect: (context, state) {
      final status = ref.read(authControllerProvider).status;
      final location = state.matchedLocation;

      // The splash plays its brand animation and then routes itself
      // (authenticated → /home, otherwise → /login) once the session restore
      // has resolved — so it is never redirected away mid-animation.
      if (location == '/splash') return null;

      if (location == '/welcome' || location == '/login') {
        if (status == AuthStatus.authenticated || status == AuthStatus.guest) return '/home';
        return null;
      }

      if (status == AuthStatus.unknown) return '/splash';
      // Signed-out visitors never see owner screens.
      if (status == AuthStatus.unauthenticated) return '/login';
      // A guest browses demo data (the API client serves demo endpoints and
      // refuses writes); owner-only account screens stay out of reach.
      if (status == AuthStatus.guest && _ownerOnly.contains(location)) return '/settings';
      return null;
    },
    routes: [
      GoRoute(path: '/splash', builder: (context, state) => const SplashScreen()),
      // Kept for old links; sign-in is a single clean screen now.
      GoRoute(path: '/welcome', redirect: (context, state) => '/login'),
      GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),
      ShellRoute(
        navigatorKey: _shellNavigatorKey,
        builder: (context, state, child) => HomeShell(child: child),
        routes: [
          GoRoute(path: '/home', builder: (context, state) => const HomeScreen()),
          GoRoute(
            path: '/messages',
            builder: (context, state) => MessagesScreen(
              key: ValueKey(state.uri.queryParameters['vehicle']),
              initialVehicleId: state.uri.queryParameters['vehicle'],
            ),
          ),
          GoRoute(path: '/vehicles', builder: (context, state) => const VehiclesScreen()),
          GoRoute(path: '/profile', builder: (context, state) => const ProfileScreen()),
        ],
      ),
      GoRoute(
        path: '/vehicles/new',
        builder: (context, state) => const VehicleFormScreen(),
      ),
      GoRoute(
        path: '/vehicles/:id',
        builder: (context, state) => VehicleDetailScreen(vehicleId: state.pathParameters['id']!),
        routes: [
          GoRoute(
            path: 'edit',
            builder: (context, state) => VehicleFormScreen(vehicleId: state.pathParameters['id']),
          ),
          GoRoute(
            path: 'qr',
            builder: (context, state) => VehicleQrScreen(vehicleId: state.pathParameters['id']!),
          ),
          GoRoute(
            // What visitors see on this vehicle's page (contact profile).
            path: 'visitors',
            builder: (context, state) => ContactProfileScreen(vehicleId: state.pathParameters['id']!),
          ),
        ],
      ),
      GoRoute(
        path: '/messages/:id',
        builder: (context, state) => MessageDetailScreen(conversationId: state.pathParameters['id']!),
      ),
      GoRoute(path: '/stickers', builder: (context, state) => const StickersScreen()),
      GoRoute(
        // Vehicle → QR sticker → choose one of the website's five designs.
        path: '/stickers/:vehicleId',
        builder: (context, state) => StickerDesignerScreen(
          vehicleId: state.pathParameters['vehicleId']!,
          initialDesign: state.uri.queryParameters['design'],
        ),
        routes: [
          GoRoute(
            // A4 sheet with only the chosen design (?design=), at actual
            // size. Without a design: the server's vector A4 sheet.
            path: 'print',
            builder: (context, state) => StickerPreviewScreen(
              vehicleId: state.pathParameters['vehicleId']!,
              design: StickerVariant.values.asNameMap()[state.uri.queryParameters['design']],
            ),
          ),
        ],
      ),
      GoRoute(path: '/settings', builder: (context, state) => const SettingsScreen()),
      GoRoute(path: '/settings/notifications', builder: (context, state) => const NotificationsScreen()),
      GoRoute(path: '/settings/privacy', builder: (context, state) => const PrivacyScreen()),
      GoRoute(path: '/settings/delete-account', builder: (context, state) => const DeleteAccountScreen()),
      GoRoute(path: '/settings/identity', builder: (context, state) => const IdentityScreen()),
    ],
  );

  _DeepLinkBinding(ref, router);

  return router;
});
