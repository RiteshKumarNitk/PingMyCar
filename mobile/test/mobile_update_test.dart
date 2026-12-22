// Unit tests for the 2026-12 mobile update: banner suppression for the open
// thread, the Origin header on authenticated Better Auth calls, and the new
// model fields (scan counts, contact profile, "Seen").
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/core/api_client.dart';
import 'package:pingmycar_mobile/models/models.dart';
import 'package:pingmycar_mobile/services/fcm/fcm_service.dart';
import 'package:pingmycar_mobile/ui/screens/message_detail_screen.dart' show kQuickReplies;
import 'package:pingmycar_mobile/ui/stickers/sticker_designs.dart' show StickerCopy;

void main() {
  group('banner for the open conversation', () {
    test('is skipped only for the thread on screen', () {
      expect(isForActiveConversation('/messages/abc-123', 'abc-123'), isTrue);
      expect(isForActiveConversation('/messages/other-1', 'abc-123'), isFalse);
      expect(isForActiveConversation('/messages/abc-123', null), isFalse);
      expect(isForActiveConversation(null, 'abc-123'), isFalse);
    });
  });

  group('authOriginFor', () {
    test('names the API origin for Better Auth paths only', () {
      expect(authOriginFor('/api/auth/update-user', 'https://ping-my-car.vercel.app'), 'https://ping-my-car.vercel.app');
      expect(authOriginFor('/api/auth/sign-out', 'https://ping-my-car.vercel.app/'), 'https://ping-my-car.vercel.app');
      expect(authOriginFor('/api/auth/sign-out', 'http://10.0.2.2:3100'), 'http://10.0.2.2:3100');
      expect(authOriginFor('/api/vehicles', 'https://ping-my-car.vercel.app'), isNull);
      expect(authOriginFor('/api/auth/sign-out', 'not a url'), isNull);
    });
  });

  group('Vehicle scan fields', () {
    test('parse counts, keep only positive per-design numbers, and default safely', () {
      final v = Vehicle.fromJson({
        'id': 'v1',
        'name': 'Car',
        'publicToken': 'T',
        'qrActive': true,
        'scanCount': 7,
        'variantScanCounts': {'square': 5, 'round': 0, 'plate': 'x', 'wide': 2},
        'lastScanAt': '2026-12-20T10:00:00.000Z',
      });
      expect(v.scanCount, 7);
      expect(v.variantScanCounts, {'square': 5, 'wide': 2});
      expect(v.lastScanAt, isNotNull);

      final bare = Vehicle.fromJson({'id': 'v2', 'name': 'Old', 'publicToken': 'U'});
      expect(bare.scanCount, 0);
      expect(bare.variantScanCounts, isEmpty);
      expect(bare.lastScanAt, isNull);
    });
  });

  group('VehicleContactProfile', () {
    test('round-trips every key and changes one at a time', () {
      final p = VehicleContactProfile.fromMap({'showRegistrationNumber': true, 'allowDamageReports': false});
      expect(p.toMap().keys, VehicleContactProfile.keys);
      expect(p.showRegistrationNumber, isTrue);
      expect(p.allowDamageReports, isFalse);
      expect(p.allowMessages, isTrue); // default when missing

      final q = p.copyWithKey('allowMessages', false);
      expect(q.allowMessages, isFalse);
      expect(q.showRegistrationNumber, isTrue);
    });
  });

  group('ConversationMessage.seen', () {
    test('is read when present and null otherwise', () {
      final seen = ConversationMessage.fromJson({'senderType': 'OWNER', 'body': 'Hi', 'createdAt': '2026-12-20T10:00:00.000Z', 'seen': true});
      final unknown = ConversationMessage.fromJson({'senderType': 'VISITOR', 'body': 'Hi', 'createdAt': '2026-12-20T10:00:00.000Z'});
      expect(seen.seen, isTrue);
      expect(unknown.seen, isNull);
    });
  });

  test('copy matches the web (lib/messages/quick-replies.ts, lib/qr/sticker-copy.ts)', () {
    expect(kQuickReplies.first, 'On my way, 2 minutes.');
    expect(kQuickReplies, hasLength(5));
    expect(StickerCopy.headline, 'NEED THE OWNER?');
    expect(StickerCopy.cta, 'SCAN TO MESSAGE');
  });
}
