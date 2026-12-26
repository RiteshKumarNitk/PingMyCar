// Shared fakes for widget tests: an in-memory backend that drives the REAL
// ApiClient/repositories, a token store without platform channels, a
// controllable auth state, and real fonts for screenshots/layout checks.
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:pingmycar_mobile/core/token_store.dart';
import 'package:pingmycar_mobile/models/models.dart';
import 'package:pingmycar_mobile/providers.dart';

class FakeTokenStore implements TokenStore {
  @override
  Future<String?> readSessionToken() async => 'test-token';
  @override
  Future<void> saveSessionToken(String token) async {}
  @override
  Future<void> clearSessionToken() async {}
  @override
  Future<String> readOrCreateDeviceId() async => 'test-device';
}

class FakeBackend implements HttpClientAdapter {
  FakeBackend({this.empty = false, this.offline = false});
  final bool empty;
  final bool offline;

  static final _now = DateTime.now().toUtc();
  static String _ago(Duration d) => _now.subtract(d).toIso8601String();

  /// Demo texts are the real seeded categories and messages, so the
  /// screens (and the store screenshots) show what users actually get.
  static const _lightsTopic = {'label': 'Lights and doors', 'icon': 'lightbulb', 'color': '#B45309', 'priority': 'NORMAL'};

  static final _vehicles = [
    {
      'id': 'v1',
      'name': 'Honda City VX CVT Automatic',
      'type': 'CAR',
      'registrationNumber': 'RJ14 CD 4521',
      'color': 'Silver',
      'publicToken': 'ABCD1234',
      'qrActive': true,
      'scanCount': 14,
      'variantScanCounts': {'square': 9, 'round': 3},
      'lastScanAt': _ago(const Duration(hours: 3)),
    },
    {'id': 'v2', 'name': 'Activa', 'type': 'SCOOTER', 'publicToken': 'EFGH5678', 'qrActive': false},
  ];

  static final _conversations = [
    {
      'id': 'c1',
      'vehicleId': 'v1',
      'vehicleName': 'Honda City VX CVT Automatic',
      'reason': 'LIGHTS_ON',
      'reasonLabel': 'Lights and doors',
      'topic': _lightsTopic,
      'status': 'OPEN',
      'unread': true,
      'unreadCount': 2,
      'lastMessage': {'body': 'Thank you!', 'senderType': 'VISITOR', 'createdAt': _ago(const Duration(minutes: 4))},
      'updatedAt': _ago(const Duration(minutes: 4)),
    },
    {
      'id': 'c2',
      'vehicleId': 'v2',
      'vehicleName': 'Activa',
      'reason': 'MOVE_VEHICLE',
      'reasonLabel': 'Parking',
      'topic': {'label': 'Parking', 'icon': 'parking', 'color': '#2563EB', 'priority': 'NORMAL'},
      'status': 'BLOCKED',
      'unread': false,
      'unreadCount': 0,
      'lastMessage': {'body': 'Moving it now.', 'senderType': 'OWNER', 'createdAt': _ago(const Duration(days: 3))},
      'updatedAt': _ago(const Duration(days: 3)),
    },
    {
      'id': 'c3',
      'vehicleId': 'v1',
      'vehicleName': 'Honda City VX CVT Automatic',
      'reason': 'DAMAGE',
      'reasonLabel': 'Damage',
      'topic': {'label': 'Damage', 'icon': 'alert', 'color': '#C2410C', 'priority': 'HIGH'},
      'status': 'OPEN',
      'unread': false,
      'unreadCount': 0,
      'lastMessage': {'body': 'Someone hit your vehicle while it was parked.', 'senderType': 'VISITOR', 'createdAt': _ago(const Duration(minutes: 18))},
      'updatedAt': _ago(const Duration(minutes: 18)),
    },
  ];

  static const _profile = <String, Object?>{
    'showVehicleName': true,
    'showVehicleType': true,
    'showVehiclePhoto': false,
    'showRegistrationNumber': true,
    'showOwnerName': false,
    'showOwnerPhoto': false,
    'showPreferredName': false,
    'allowMessages': true,
    'allowParkingAlerts': true,
    'allowVehicleIssues': true,
    'allowDamageReports': false,
    'allowEmergencyAlerts': true,
  };

  Object? _route(RequestOptions o) {
    final p = o.path;
    if (p == '/api/me' || p.startsWith('/api/auth/get-session')) {
      return {
        'user': {'id': 'u1', 'name': 'Riya Sharma', 'email': 'riya.sharma@example.com', 'hasRealEmail': true},
      };
    }
    if (p == '/api/dashboard/summary') {
      return {
        'vehicleCount': empty ? 0 : 2,
        'activeQrCount': empty ? 0 : 1,
        'unreadMessageCount': empty ? 0 : 2,
        'totalMessageCount': empty ? 0 : 5,
        'recentConversations': empty
            ? []
            : [
                {
                  'id': 'c1',
                  'vehicleId': 'v1',
                  'vehicleName': 'Honda City VX CVT Automatic',
                  'reason': 'LIGHTS_ON',
                  'reasonLabel': 'Lights and doors',
                  'topic': _lightsTopic,
                  'status': 'OPEN',
                  'unread': true,
                  'lastMessageBody': "Your vehicle's lights are on.",
                  'lastMessageAt': _ago(const Duration(minutes: 4)),
                },
              ],
      };
    }
    if (p == '/api/vehicles') return {'vehicles': empty ? [] : _vehicles};
    if (p.startsWith('/api/vehicles/') && p.endsWith('/profile')) {
      final body = o.data is Map ? (o.data as Map).cast<String, Object?>() : const <String, Object?>{};
      return {
        'profile': {
          ..._profile,
          ...body,
        },
      };
    }
    if (p == '/api/auth/update-user') return {'status': true};
    if (p.startsWith('/api/vehicles/')) {
      final id = p.split('/')[3];
      return {'vehicle': _vehicles.firstWhere((v) => v['id'] == id, orElse: () => _vehicles.first)};
    }
    if (p == '/api/messages') return {'conversations': empty ? [] : _conversations, 'nextCursor': null};
    if (p.endsWith('/read')) return {'ok': true};
    if (o.method == 'DELETE') return {'ok': true};
    if (p.startsWith('/api/conversations/')) {
      return {
        'id': 'c1',
        'vehicleId': 'v1',
        'vehicleName': 'Honda City VX CVT Automatic',
        'registrationNumber': 'RJ14 CD 4521',
        'reason': 'LIGHTS_ON',
        'reasonLabel': 'Lights and doors',
        'topic': _lightsTopic,
        'status': 'OPEN',
        'messages': [
          {'senderType': 'VISITOR', 'body': "Your vehicle's lights are on.", 'createdAt': _ago(const Duration(minutes: 12))},
          {'senderType': 'OWNER', 'body': 'Sorry about that, coming now.', 'createdAt': _ago(const Duration(minutes: 9)), 'seen': true},
          {'senderType': 'VISITOR', 'body': 'Thank you!', 'createdAt': _ago(const Duration(minutes: 4))},
        ],
        // The owner replies the server offers: picked from a list, never typed.
        'replyOptions': [
          {
            'id': 'g1',
            'name': 'Owner replies',
            'icon': 'car',
            'color': '#2563EB',
            'priority': 'NORMAL',
            'messages': [
              {'id': 'r1', 'text': 'On my way, 2 minutes.', 'priority': 'NORMAL'},
              {'id': 'r2', 'text': 'Moving it now.', 'priority': 'NORMAL'},
              {'id': 'r3', 'text': 'Thanks for letting me know!', 'priority': 'NORMAL'},
              {'id': 'r4', 'text': 'Sorry about that, coming now.', 'priority': 'NORMAL'},
              {'id': 'r5', 'text': "I'll check it soon.", 'priority': 'NORMAL'},
            ],
          },
        ],
      };
    }
    return <String, Object?>{};
  }

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    if (offline) {
      throw DioException(requestOptions: o, type: DioExceptionType.connectionError);
    }
    return ResponseBody.fromString(jsonEncode(_route(o)), 200, headers: {
      Headers.contentTypeHeader: ['application/json'],
    });
  }

  @override
  void close({bool force = false}) {}
}

class TestAuthController extends AuthController {
  TestAuthController(this._state);
  final AuthState _state;
  @override
  AuthState build() => _state;

  /// Lets tests resolve the session restore at a chosen moment.
  void setStatus(AuthStatus status) =>
      state = AuthState(status: status, user: status == AuthStatus.authenticated ? testUser : null);
}

final testUser = UserProfile(id: 'u1', name: 'Riya Sharma', email: 'riya.sharma@example.com', hasRealEmail: true);

Future<void> loadRealFonts() async {
  final cache = Platform.environment['FLUTTER_ROOT'] ?? r'C:\flutter';
  final dir = '$cache/bin/cache/artifacts/material_fonts';
  Future<void> load(String family, List<String> files) async {
    final loader = FontLoader(family);
    for (final f in files) {
      final file = File('$dir/$f');
      if (file.existsSync()) loader.addFont(Future.value(ByteData.view(file.readAsBytesSync().buffer)));
    }
    await loader.load();
  }

  await load('Roboto', ['roboto-regular.ttf', 'roboto-medium.ttf', 'roboto-bold.ttf']);
  await load('MaterialIcons', ['materialicons-regular.otf']);
}

