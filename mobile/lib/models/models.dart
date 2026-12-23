/// Models mapped to the backend's actual API responses (see /api routes).
/// Backend data stays authoritative; the app only renders what it sends.
library;

class UserProfile {
  UserProfile({required this.id, required this.name, required this.email, this.image, this.preferredName, this.hasRealEmail = true});

  final String id;
  final String name;
  final String email;
  final String? image;
  final String? preferredName;
  /// False when the account has a placeholder email (phone-signup accounts).
  final bool hasRealEmail;

  factory UserProfile.fromJson(Map<String, dynamic> j) => UserProfile(
        id: j['id'] as String,
        name: (j['name'] as String?) ?? '',
        email: (j['email'] as String?) ?? '',
        image: j['image'] as String?,
        preferredName: j['preferredName'] as String?,
        hasRealEmail: j['hasRealEmail'] as bool? ?? true,
      );

  /// Placeholder names (phone-number accounts) render better blank.
  bool get hasRealName => name.trim().isNotEmpty;
}

class Vehicle {
  Vehicle({
    required this.id,
    required this.name,
    this.type,
    this.registrationNumber,
    this.color,
    required this.publicToken,
    required this.qrActive,
    this.photoUrl,
    this.conversationCount = 0,
    this.scanCount = 0,
    this.variantScanCounts = const {},
    this.lastScanAt,
  });

  final String id;
  final String name;
  final String? type; // CAR | BIKE | SCOOTER | TRUCK | VAN | OTHER
  final String? registrationNumber;
  final String? color;
  final String publicToken;
  final bool qrActive;
  final String? photoUrl;
  final int conversationCount;
  /// Times a visitor opened the vehicle's page (any sticker or link).
  final int scanCount;
  /// Scans per sticker design ("square", "wide", "plate", "round", "arrow").
  /// Only stickers printed with a design tag are counted here.
  final Map<String, int> variantScanCounts;
  final DateTime? lastScanAt;

  static const typeLabels = {
    'CAR': 'Car',
    'BIKE': 'Motorcycle',
    'SCOOTER': 'Scooter',
    'TRUCK': 'Truck',
    'VAN': 'Van',
    'OTHER': 'Other',
  };

  String get typeLabel => typeLabels[type] ?? 'Vehicle';

  factory Vehicle.fromJson(Map<String, dynamic> j) => Vehicle(
        id: j['id'] as String,
        name: j['name'] as String,
        type: j['type'] as String?,
        registrationNumber: j['registrationNumber'] as String?,
        color: j['color'] as String?,
        publicToken: j['publicToken'] as String,
        qrActive: (j['qrActive'] as bool?) ?? true,
        photoUrl: j['photoUrl'] as String?,
        conversationCount: (j['_count']?['conversations'] as num?)?.toInt() ?? 0,
        scanCount: (j['scanCount'] as num?)?.toInt() ?? 0,
        variantScanCounts: {
          if (j['variantScanCounts'] is Map)
            for (final e in (j['variantScanCounts'] as Map).entries)
              if (e.value is num && (e.value as num) > 0) '${e.key}': (e.value as num).toInt(),
        },
        lastScanAt: j['lastScanAt'] is String ? DateTime.tryParse(j['lastScanAt'] as String)?.toLocal() : null,
      );
}

/// What visitors see on the vehicle's public page, and which message types
/// they may send. Mirrors the web's contact profile (VehicleProfile).
class VehicleContactProfile {
  const VehicleContactProfile({
    this.showVehicleName = true,
    this.showVehicleType = true,
    this.showVehiclePhoto = false,
    this.showRegistrationNumber = false,
    this.showOwnerName = false,
    this.showOwnerPhoto = false,
    this.showPreferredName = false,
    this.allowMessages = true,
    this.allowParkingAlerts = true,
    this.allowVehicleIssues = true,
    this.allowDamageReports = true,
    this.allowEmergencyAlerts = true,
  });

  final bool showVehicleName;
  final bool showVehicleType;
  final bool showVehiclePhoto;
  final bool showRegistrationNumber;
  final bool showOwnerName;
  final bool showOwnerPhoto;
  final bool showPreferredName;
  final bool allowMessages;
  final bool allowParkingAlerts;
  final bool allowVehicleIssues;
  final bool allowDamageReports;
  final bool allowEmergencyAlerts;

  static const keys = [
    'showVehicleName',
    'showVehicleType',
    'showVehiclePhoto',
    'showRegistrationNumber',
    'showOwnerName',
    'showOwnerPhoto',
    'showPreferredName',
    'allowMessages',
    'allowParkingAlerts',
    'allowVehicleIssues',
    'allowDamageReports',
    'allowEmergencyAlerts',
  ];

  Map<String, bool> toMap() => {
        'showVehicleName': showVehicleName,
        'showVehicleType': showVehicleType,
        'showVehiclePhoto': showVehiclePhoto,
        'showRegistrationNumber': showRegistrationNumber,
        'showOwnerName': showOwnerName,
        'showOwnerPhoto': showOwnerPhoto,
        'showPreferredName': showPreferredName,
        'allowMessages': allowMessages,
        'allowParkingAlerts': allowParkingAlerts,
        'allowVehicleIssues': allowVehicleIssues,
        'allowDamageReports': allowDamageReports,
        'allowEmergencyAlerts': allowEmergencyAlerts,
      };

  factory VehicleContactProfile.fromMap(Map<String, dynamic> j) {
    bool b(String k, bool d) => j[k] is bool ? j[k] as bool : d;
    return VehicleContactProfile(
      showVehicleName: b('showVehicleName', true),
      showVehicleType: b('showVehicleType', true),
      showVehiclePhoto: b('showVehiclePhoto', false),
      showRegistrationNumber: b('showRegistrationNumber', false),
      showOwnerName: b('showOwnerName', false),
      showOwnerPhoto: b('showOwnerPhoto', false),
      showPreferredName: b('showPreferredName', false),
      allowMessages: b('allowMessages', true),
      allowParkingAlerts: b('allowParkingAlerts', true),
      allowVehicleIssues: b('allowVehicleIssues', true),
      allowDamageReports: b('allowDamageReports', true),
      allowEmergencyAlerts: b('allowEmergencyAlerts', true),
    );
  }

  VehicleContactProfile copyWithKey(String key, bool value) =>
      VehicleContactProfile.fromMap({...toMap(), key: value});
}

class ConversationSummary {
  ConversationSummary({
    required this.id,
    required this.vehicleId,
    required this.vehicleName,
    required this.reason,
    required this.reasonLabel,
    required this.status,
    this.unread = false,
    this.unreadCount = 0,
    this.lastMessageBody,
    this.lastMessageAt,
  });

  final String id;
  final String vehicleId;
  final String vehicleName;
  final String reason;
  final String reasonLabel;
  final String status; // OPEN | CLOSED | BLOCKED
  final bool unread;
  final int unreadCount;
  final String? lastMessageBody;
  final DateTime? lastMessageAt;

  factory ConversationSummary.fromListJson(Map<String, dynamic> j) => ConversationSummary(
        id: j['id'] as String,
        vehicleId: j['vehicleId'] as String,
        vehicleName: j['vehicleName'] as String,
        reason: j['reason'] as String,
        reasonLabel: _reasonLabel(j['reason'] as String),
        status: j['status'] as String,
        unread: (j['unread'] as bool?) ?? false,
        unreadCount: (j['unreadCount'] as num?)?.toInt() ?? 0,
        lastMessageBody: j['lastMessage']?['body'] as String?,
        lastMessageAt: _date(j['lastMessage']?['createdAt'] ?? j['updatedAt']),
      );

  factory ConversationSummary.fromRecentJson(Map<String, dynamic> j) => ConversationSummary(
        id: j['id'] as String,
        vehicleId: j['vehicleId'] as String,
        vehicleName: j['vehicleName'] as String,
        reason: j['reason'] as String,
        reasonLabel: (j['reasonLabel'] as String?) ?? _reasonLabel(j['reason'] as String),
        status: j['status'] as String,
        unread: (j['unread'] as bool?) ?? false,
        lastMessageBody: j['lastMessageBody'] as String?,
        lastMessageAt: _date(j['lastMessageAt']),
      );

  static const _labels = {
    'LIGHTS_ON': 'Lights are on',
    'MOVE_VEHICLE': 'Please move the vehicle',
    'DOOR_OPEN': 'Door/window appears open',
    'VEHICLE_ISSUE': 'Vehicle issue',
    'DAMAGE': 'Possible damage',
    'SECURITY': 'Security concern',
    'URGENT': 'Urgent',
    'OTHER': 'Other',
  };

  static String _reasonLabel(String id) => _labels[id] ?? id;
}

class ConversationMessage {
  ConversationMessage({required this.senderType, required this.body, required this.createdAt, this.seen});

  final String senderType; // VISITOR | OWNER
  final String body;
  final DateTime createdAt;
  /// Owner replies only: whether the visitor has opened it. Null when the
  /// server doesn't say (older servers, or visitor messages).
  final bool? seen;

  factory ConversationMessage.fromJson(Map<String, dynamic> j) => ConversationMessage(
        senderType: j['senderType'] as String,
        body: j['body'] as String,
        createdAt: DateTime.parse(j['createdAt'] as String).toLocal(),
        seen: j['seen'] as bool?,
      );
}

class ConversationDetail {
  ConversationDetail({
    required this.id,
    required this.vehicleId,
    required this.vehicleName,
    required this.reason,
    required this.reasonLabel,
    required this.status,
    required this.messages,
    this.registrationNumber,
  });

  final String id;
  final String vehicleId;
  final String vehicleName;
  final String reason;
  final String reasonLabel;
  final String status;
  final List<ConversationMessage> messages;

  /// The vehicle's plate, for the thread header. Additive in the API
  /// (2026-12-23), so older servers simply omit it.
  final String? registrationNumber;

  factory ConversationDetail.fromJson(Map<String, dynamic> j) => ConversationDetail(
        id: j['id'] as String,
        vehicleId: j['vehicleId'] as String,
        vehicleName: j['vehicleName'] as String,
        reason: j['reason'] as String,
        reasonLabel: ConversationSummary._reasonLabel(j['reason'] as String),
        status: j['status'] as String,
        messages: (j['messages'] as List).map((m) => ConversationMessage.fromJson(m)).toList(),
        registrationNumber: j['registrationNumber'] as String?,
      );
}

class DashboardSummary {
  DashboardSummary({
    required this.vehicleCount,
    required this.activeQrCount,
    required this.unreadMessageCount,
    required this.totalMessageCount,
    required this.recentConversations,
  });

  final int vehicleCount;
  final int activeQrCount;
  final int unreadMessageCount;
  final int totalMessageCount;
  final List<ConversationSummary> recentConversations;

  factory DashboardSummary.fromJson(Map<String, dynamic> j) => DashboardSummary(
        vehicleCount: (j['vehicleCount'] as num).toInt(),
        activeQrCount: (j['activeQrCount'] as num).toInt(),
        unreadMessageCount: (j['unreadMessageCount'] as num).toInt(),
        totalMessageCount: (j['totalMessageCount'] as num).toInt(),
        recentConversations: (j['recentConversations'] as List? ?? [])
            .map((c) => ConversationSummary.fromRecentJson(c))
            .toList(),
      );
}

DateTime? _date(dynamic v) {
  if (v is String) return DateTime.parse(v).toLocal();
  return null;
}
