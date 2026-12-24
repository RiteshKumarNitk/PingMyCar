import 'dart:io';
import 'package:dio/dio.dart';
import '../core/api_client.dart';
import '../core/api_error.dart';
import '../core/token_store.dart';
import '../models/models.dart';

/// Repositories are the only place that knows endpoint paths. Screens ask
/// repositories; repositories use the shared ApiClient (bearer token,
/// timeouts, error mapping).
class RepositoryException implements Exception {
  RepositoryException(this.message);
  final String message;
  @override
  String toString() => message;
}

class AuthRepository {
  AuthRepository(this._client, this._store);
  final ApiClient _client;
  final TokenStore _store;

  /// Verifies the stored token still yields a session; used at app start.
  Future<UserProfile> me() async {
    final data = await _client.get('/api/auth/get-session');
    if (data == null || (data is Map && data['user'] == null)) {
      throw const ApiException(ApiErrorKind.unauthorized, 'No session');
    }
    return UserProfile.fromJson((data['user'] as Map).cast<String, dynamic>());
  }

  /// Exchanges a Google ID token for a Better Auth session. The token is
  /// verified server-side (signature, issuer, audience); the response's
  /// `set-auth-token` header carries the session token for the app.
  Future<UserProfile> signInWithGoogleIdToken({required String idToken, String? accessToken}) async {
    final Response<Map<String, dynamic>> res;
    try {
      res = await _client.raw.post<Map<String, dynamic>>(
        // Better Auth's social sign-in endpoint takes the provider + idToken.
        '/api/auth/sign-in/social',
        data: {
          'provider': 'google',
          'idToken': {
            'token': idToken,
            if (accessToken != null) 'accessToken': accessToken,
          },
        },
        options: Options(responseType: ResponseType.json),
      );
    } on DioException catch (e) {
      // Surface the backend's rejection reason so sign-in problems are
      // diagnosable (invalid token, provider not configured, etc).
      final detail = e.response?.data is Map
          ? (e.response!.data as Map)['message'] ?? (e.response!.data as Map)['error']
          : null;
      throw ApiException(
        ApiErrorKind.unauthorized,
        'Backend rejected the Google sign-in (${e.response?.statusCode ?? 'network'}). $detail',
      );
    }
    final sessionToken = res.headers.value('set-auth-token') ??
        (res.data?['token'] as String?) ??
        ((res.data?['session'] is Map) ? res.data!['session']['token'] as String? : null);
    if (sessionToken == null || sessionToken.isEmpty) {
      throw const ApiException(
        ApiErrorKind.unauthorized,
        'Sign-in succeeded but no session was issued (missing token in headers and body). Is the bearer plugin enabled?',
      );
    }
    await _store.saveSessionToken(sessionToken);
    final user = res.data?['user'];
    if (user is Map) return UserProfile.fromJson(user.cast<String, dynamic>());
    return me();
  }

  /// Whether the stored token is a guest/demo token.
  Future<bool> hasGuestToken() async => (await _store.readSessionToken())?.startsWith(guestTokenPrefix) ?? false;

  /// Asks the server for a guest/demo session. Nothing is sent that could
  /// choose a role or account — the server decides (always GUEST).
  Future<UserProfile> startGuestSession() async {
    await _store.clearSessionToken(); // never mix with a stale owner token
    final dynamic data;
    try {
      data = await _client.post('/api/guest/session');
    } on ApiException catch (e) {
      // 404 = a server without guest mode (not deployed yet).
      if (e.kind == ApiErrorKind.notFound) {
        throw const ApiException(ApiErrorKind.server, "Guest mode isn't available right now. Please try again later.");
      }
      rethrow;
    }
    final token = (data as Map)['token'] as String?;
    if (token == null || !token.startsWith(guestTokenPrefix)) {
      throw const ApiException(ApiErrorKind.server, "Couldn't start the demo. Please try again.");
    }
    await _store.saveSessionToken(token);
    return UserProfile.fromJson((data['user'] as Map).cast<String, dynamic>());
  }

  /// Validates a stored guest session (expired/revoked → ApiException).
  Future<UserProfile> restoreGuest() async {
    final data = await _client.get('/api/guest/session');
    return UserProfile.fromJson(((data as Map)['user'] as Map).cast<String, dynamic>());
  }

  /// Ends the guest session server-side (best-effort) and locally.
  Future<void> endGuestSession() async {
    try {
      await _client.delete('/api/guest/session');
    } catch (_) {/* expires on its own */}
    await _store.clearSessionToken();
  }

  /// Updates the owner's name, preferred name and photo link (Better Auth's
  /// update-user endpoint, same as the web Settings page). Empty strings
  /// clear the optional fields. The server only accepts https photo links.
  Future<void> updateIdentity({required String name, required String preferredName, required String image}) async {
    await _client.post('/api/auth/update-user', body: {
      'name': name,
      'preferredName': preferredName,
      'image': image,
    });
  }

  /// Permanently deletes the signed-in owner's account (the server derives
  /// the account from the session — no id is sent). Throws [ApiException]
  /// on failure and leaves the local session untouched so the owner can
  /// retry; the local token is cleared only after the server confirms.
  Future<void> deleteAccount() async {
    await _client.delete('/api/account');
    await _store.clearSessionToken();
  }

  /// Signing out clears the local session; the server session expires
  /// naturally. The device's FCM token is unregistered separately.
  Future<void> signOut() async {
    try {
      await _client.post('/api/auth/sign-out');
    } catch (_) {/* server-side sign-out is best-effort */}
    await _store.clearSessionToken();
  }
}

class DashboardRepository {
  DashboardRepository(this._client);
  final ApiClient _client;

  Future<DashboardSummary> summary() async {
    final data = await _client.get('/api/dashboard/summary');
    return DashboardSummary.fromJson((data as Map).cast<String, dynamic>());
  }
}

class VehicleRepository {
  VehicleRepository(this._client);
  final ApiClient _client;

  Future<List<Vehicle>> list() async {
    final data = await _client.get('/api/vehicles');
    final items = (data?['vehicles'] as List? ?? []);
    return items.map((v) => Vehicle.fromJson((v as Map).cast<String, dynamic>())).toList();
  }

  Future<Vehicle> create({required String name, String? type, String? registrationNumber, String? color}) async {
    final data = await _client.post('/api/vehicles', body: {
      'name': name,
      if (type != null) 'type': type,
      if (registrationNumber != null && registrationNumber.isNotEmpty) 'registrationNumber': registrationNumber,
      if (color != null && color.isNotEmpty) 'color': color,
    });
    return Vehicle.fromJson((data['vehicle'] as Map).cast<String, dynamic>());
  }

  Future<Vehicle> get(String id) async {
    final data = await _client.get('/api/vehicles/$id');
    return Vehicle.fromJson((data['vehicle'] as Map).cast<String, dynamic>());
  }

  Future<Vehicle> update(String id, {String? name, String? type, String? registrationNumber, String? color, bool? qrActive, bool regenerateToken = false}) async {
    final data = await _client.patch('/api/vehicles/$id', body: {
      if (name != null) 'name': name,
      if (type != null) 'type': type,
      'registrationNumber': registrationNumber, // explicit null clears it
      'color': color,
      if (qrActive != null) 'qrActive': qrActive,
      if (regenerateToken) 'regenerateToken': true,
    });
    return Vehicle.fromJson((data['vehicle'] as Map).cast<String, dynamic>());
  }

  Future<void> delete(String id) async {
    await _client.delete('/api/vehicles/$id');
  }

  /// What visitors see on this vehicle's page.
  Future<VehicleContactProfile> getProfile(String id) async {
    final data = await _client.get('/api/vehicles/$id/profile');
    return VehicleContactProfile.fromMap(((data as Map)['profile'] as Map).cast<String, dynamic>());
  }

  /// Saves one or more contact-profile switches; returns the stored profile.
  Future<VehicleContactProfile> updateProfile(String id, Map<String, bool> changes) async {
    final data = await _client.patch('/api/vehicles/$id/profile', body: changes);
    return VehicleContactProfile.fromMap(((data as Map)['profile'] as Map).cast<String, dynamic>());
  }

  /// Downloads the vehicle's real QR PNG (same token/URL as web).
  Future<File> downloadQrPng(String id, String publicToken, {String? toPath}) async {
    final path = toPath ??
        '${Directory.systemTemp.path}/ownerping-qr-$publicToken.png';
    await _client.download('/api/vehicles/$id/qr.png', path);
    return File(path);
  }

  /// Downloads the vector A4 print sheet PDF. [hindi] asks for the Hindi +
  /// English sticker (`?lang=hi`); servers without it ignore the parameter
  /// and send the English sheet.
  Future<File> downloadStickerPdf(String id, String publicToken, {String? toPath, bool hindi = false}) async {
    final path = toPath ??
        '${Directory.systemTemp.path}/ownerping-sticker-a4-$publicToken${hindi ? '-hi' : ''}.pdf';
    await _client.download('/api/vehicles/$id/sticker-a4', path, query: hindi ? const {'lang': 'hi'} : null);
    return File(path);
  }
}

class ConversationRepository {
  ConversationRepository(this._client);
  final ApiClient _client;

  /// One page of the owner's inbox (lightweight previews — last message
  /// only, never full histories), newest activity first. Pass the previous
  /// page's `nextCursor` to continue; `null` means there is nothing more.
  Future<({List<ConversationSummary> items, String? nextCursor})> listPage({
    String? vehicleId,
    String? cursor,
    int limit = 50,
  }) async {
    final data = await _client.get('/api/messages', query: {
      'limit': '$limit',
      if (vehicleId != null) 'vehicle': vehicleId,
      if (cursor != null) 'cursor': cursor,
    });
    final items = (data?['conversations'] as List? ?? []);
    return (
      items: items.map((c) => ConversationSummary.fromListJson((c as Map).cast<String, dynamic>())).toList(),
      nextCursor: data?['nextCursor'] as String?,
    );
  }

  Future<ConversationDetail> get(String id) async {
    final data = await _client.get('/api/conversations/$id');
    return ConversationDetail.fromJson((data as Map).cast<String, dynamic>());
  }

  /// Server-side unread state — the database is the source of truth.
  Future<void> markRead(String id) async {
    await _client.patch('/api/conversations/$id/read');
  }

  Future<void> report(String id, {String? reason}) async {
    await _client.post('/api/conversations/$id/report', body: {if (reason != null) 'reason': reason});
  }

  /// Sends one of the admin's predefined replies, by id. The server builds
  /// the text; there is no free-text reply.
  Future<void> reply(String id, String messageId) async {
    await _client.post('/api/conversations/$id/reply', body: {'messageId': messageId});
  }

  Future<void> block(String id) async {
    await _client.post('/api/conversations/$id/block');
  }

  /// Owner deletes their own conversation (server refuses with 409 while a
  /// report on it is still open).
  Future<void> delete(String id) async {
    await _client.delete('/api/conversations/$id');
  }

  /// Conversation + unread counts per vehicle, from the most recent
  /// [limit] conversations (the vehicles API doesn't carry counts).
  /// `partial` is true when older conversations exist beyond that window.
  Future<({Map<String, int> total, Map<String, int> unread, bool partial})> countsByVehicle({int limit = 50}) async {
    final data = await _client.get('/api/messages', query: {'limit': '$limit'});
    final items = (data?['conversations'] as List? ?? []);
    final total = <String, int>{};
    final unread = <String, int>{};
    for (final raw in items) {
      final c = ConversationSummary.fromListJson((raw as Map).cast<String, dynamic>());
      total[c.vehicleId] = (total[c.vehicleId] ?? 0) + 1;
      if (c.unreadCount > 0) unread[c.vehicleId] = (unread[c.vehicleId] ?? 0) + c.unreadCount;
    }
    return (total: total, unread: unread, partial: data?['nextCursor'] != null);
  }
}

class DeviceRepository {
  DeviceRepository(this._client);
  final ApiClient _client;

  /// Registers/replaces this device's FCM token. Other devices are untouched.
  Future<void> registerFcmToken({required String token, required String platform, required String deviceId}) async {
    await _client.post('/api/devices/mobile', body: {
      'token': token,
      'platform': platform, // ANDROID | IOS
      'deviceId': deviceId,
    });
  }

  /// Removes ONLY this device's token (used at sign-out).
  Future<void> unregisterFcmToken(String token) async {
    await _client.delete('/api/devices/mobile', body: {'token': token});
  }

  /// Sends a test notification to every device of this owner
  /// (POST /api/devices/test) and returns what happened.
  Future<TestNotificationResult> sendTestNotification() async {
    final data = await _client.post('/api/devices/test');
    return TestNotificationResult.fromJson(data is Map ? data.cast<String, dynamic>() : const {});
  }
}

/// The phone side of POST /api/devices/test.
class TestNotificationResult {
  const TestNotificationResult({
    required this.mobileConfigured,
    required this.mobileDevices,
    required this.mobileDelivered,
    required this.webDelivered,
    this.mobileError,
  });

  factory TestNotificationResult.fromJson(Map<String, dynamic> json) {
    int count(Object? v) => v is num ? v.toInt() : 0;
    final mobile = json['mobile'] is Map ? (json['mobile'] as Map) : const {};
    final web = json['web'] is Map ? (json['web'] as Map) : const {};
    return TestNotificationResult(
      mobileConfigured: mobile['configured'] == true,
      mobileDevices: count(mobile['devices']),
      mobileDelivered: count(mobile['delivered']),
      webDelivered: count(web['delivered']),
      mobileError: mobile['error'] is String ? mobile['error'] as String : null,
    );
  }

  /// The server can send phone notifications at all.
  final bool mobileConfigured;

  /// Phones registered to this owner.
  final int mobileDevices;

  /// Phones the push service accepted the test for.
  final int mobileDelivered;

  /// Why the phone test failed, when the server knows: "credentials" or
  /// "sender-mismatch" (a server setup problem), "token-expired" (this
  /// phone's registration was gone; the app registers again) or "other".
  final String? mobileError;

  /// Browsers the test was also sent to.
  final int webDelivered;

  /// What the owner is told after tapping "Send a test notification".
  String get message {
    if (mobileDelivered > 0) {
      final phones = mobileDelivered == 1 ? 'your phone' : '$mobileDelivered phones';
      return 'Test sent to $phones. It should arrive within a few seconds. If it doesn\'t, see "Alerts not arriving?" below.';
    }
    if (!mobileConfigured) return 'Phone notifications aren\'t set up on the server yet.';
    if (mobileError == 'credentials' || mobileError == 'sender-mismatch') {
      return 'Phone alerts aren\'t working on our side right now. This isn\'t a problem with your phone. Try again later.';
    }
    if (mobileError == 'token-expired') {
      return 'This phone\'s alert registration had expired. It has been renewed: send the test again.';
    }
    if (mobileDevices == 0) return 'This phone isn\'t connected for alerts yet. Close this screen, open it again and retry.';
    return 'The test couldn\'t be delivered. Turn notifications off and on again for OwnerPing, then retry.';
  }
}
