import 'package:flutter/material.dart';
import '../../models/models.dart';
import '../theme.dart';
import 'format.dart';
import 'instruments.dart';
import 'status_badge.dart';

IconData vehicleTypeIcon(String? type) => switch (type) {
      'BIKE' => Icons.two_wheeler_outlined,
      'SCOOTER' => Icons.moped_outlined,
      'TRUCK' => Icons.local_shipping_outlined,
      'VAN' => Icons.airport_shuttle_outlined,
      _ => Icons.directions_car_outlined,
    };

/// Vehicle photo, or a type icon on a soft blue tile.
class VehicleAvatar extends StatelessWidget {
  const VehicleAvatar({super.key, required this.vehicle, this.size = 56});

  final Vehicle vehicle;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final radius = BorderRadius.circular(size * 0.28);
    final fallback = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: c.primarySoft, borderRadius: radius),
      child: Icon(vehicleTypeIcon(vehicle.type), color: c.primaryInk, size: size * 0.5),
    );
    final url = vehicle.photoUrl;
    if (url == null || url.isEmpty) return fallback;
    return ClipRRect(
      borderRadius: radius,
      child: Image.network(
        url,
        width: size,
        height: size,
        fit: BoxFit.cover,
        semanticLabel: vehicle.name,
        errorBuilder: (_, __, ___) => fallback,
      ),
    );
  }
}

/// Registration number styled like a number plate — the same chip as the
/// website's PlateChip (components/vehicles/PlateChip.tsx): Inter semibold,
/// capitals, wide tracking, tabular digits, 6px corners, hairline border.
class PlateChip extends StatelessWidget {
  const PlateChip(this.registration, {super.key});
  final String registration;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Semantics(
      label: 'Registration $registration',
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        decoration: BoxDecoration(
          color: c.surface2,
          borderRadius: BorderRadius.circular(6),
          border: Border.all(color: c.ink.withValues(alpha: 0.15)),
        ),
        child: Text(
          registration.toUpperCase(),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: c.ink,
                fontSize: 12,
                letterSpacing: 1.44, // 0.12em, as on the web
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
        ),
      ),
    );
  }
}

/// Garage card: who the vehicle is (photo, name, plate, QR status), whether
/// its sticker is working (scans, last scan, conversations — real counts
/// only, a count that isn't known is left out rather than shown as 0), and
/// three quick actions. Tapping the top half opens the vehicle.
class VehicleCard extends StatelessWidget {
  const VehicleCard({
    super.key,
    required this.vehicle,
    required this.onView,
    required this.onQr,
    required this.onMessages,
    required this.onEdit,
    this.conversationCount,
    this.unreadCount = 0,
    this.countIsPartial = false,
  });

  final Vehicle vehicle;
  final VoidCallback onView;
  final VoidCallback onQr;
  final VoidCallback onMessages;
  final VoidCallback onEdit;

  /// Null when unknown (don't show a misleading 0).
  final int? conversationCount;
  final int unreadCount;

  /// True when the count only covers the most recent conversations.
  final bool countIsPartial;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final count = conversationCount;
    final scans = vehicle.scanCount;
    final plate = vehicle.registrationNumber;

    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: c.border),
        boxShadow: Shadows.card(context),
      ),
      clipBehavior: Clip.antiAlias,
      child: Material(
        type: MaterialType.transparency,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              button: true,
              label: 'Open ${vehicle.name}',
              child: InkWell(
                onTap: onView,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Space.md, Space.md, Space.xs, Space.sm),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      VehicleAvatar(vehicle: vehicle, size: 52),
                      const SizedBox(width: Space.sm),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              vehicle.name,
                              maxLines: Layout.largeText(context) ? 3 : 2,
                              overflow: TextOverflow.ellipsis,
                              style: t.titleMedium,
                            ),
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: Space.xs,
                              runSpacing: 6,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                if (plate != null && plate.isNotEmpty)
                                  PlateChip(plate)
                                else
                                  Text(vehicle.typeLabel, style: t.bodySmall),
                                StatusBadge(
                                  vehicle.qrActive ? StatusKind.active : StatusKind.inactive,
                                  label: vehicle.qrActive ? 'QR active' : 'QR off',
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      Icon(Icons.chevron_right_rounded, color: c.muted),
                    ],
                  ),
                ),
              ),
            ),
            // The readings band runs edge to edge (like an instrument strip),
            // which also gives three readings room on a 360 dp phone.
            ColoredBox(
              color: c.surface2,
              child: InstrumentRow(
                readings: [
                  Reading(label: scans == 1 ? 'Scan' : 'Scans', value: '$scans'),
                  Reading(
                    label: 'Last scan',
                    value: vehicle.lastScanAt == null ? 'None yet' : timeAgo(vehicle.lastScanAt),
                  ),
                  if (count != null)
                    Reading(
                      label: count == 1 ? 'Conversation' : 'Conversations',
                      value: '$count${countIsPartial ? '+' : ''}',
                    ),
                ],
              ),
            ),
            // Like the tab bar, the action labels stop growing at 130% text so
            // the three always fit; the screen reader reads them in full.
            MediaQuery.withClampedTextScaling(
              maxScaleFactor: 1.3,
              child: Row(
                children: [
                  _Action(icon: Icons.qr_code_2_rounded, label: 'QR code', onTap: onQr),
                  _divider(c),
                  _Action(icon: Icons.chat_bubble_outline_rounded, label: 'Messages', onTap: onMessages, badge: unreadCount),
                  _divider(c),
                  _Action(icon: Icons.edit_outlined, label: 'Edit', onTap: onEdit),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _divider(AppColors c) => Container(width: 1, height: 28, color: c.border);
}

class _Action extends StatelessWidget {
  const _Action({required this.icon, required this.label, required this.onTap, this.badge = 0});

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  /// Unread count shown on the icon (cyan, like the tab badge).
  final int badge;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Expanded(
      child: Semantics(
        button: true,
        label: badge > 0 ? '$label, $badge unread' : label,
        excludeSemantics: true,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: kMinTouch + 4),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Badge(
                    isLabelVisible: badge > 0,
                    label: Text(badge > 99 ? '99+' : '$badge'),
                    child: Icon(icon, size: 20, color: c.slate),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(fontSize: 12),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
