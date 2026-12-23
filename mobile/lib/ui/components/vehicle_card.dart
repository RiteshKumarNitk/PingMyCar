import 'dart:math' as math;

import 'package:flutter/material.dart';
import '../../models/models.dart';
import '../theme.dart';
import 'format.dart';
import 'instruments.dart';
import 'surfaces.dart';

IconData vehicleTypeIcon(String? type) => switch (type) {
      'BIKE' => Icons.two_wheeler_outlined,
      'SCOOTER' => Icons.moped_outlined,
      'TRUCK' => Icons.local_shipping_outlined,
      'VAN' => Icons.airport_shuttle_outlined,
      _ => Icons.directions_car_outlined,
    };

/// "Silver car", or just "Car" without a colour.
String vehicleKindLabel(Vehicle v) {
  final colour = v.color?.trim() ?? '';
  if (colour.isEmpty) return v.typeLabel;
  return '${colour[0].toUpperCase()}${colour.substring(1)} ${v.typeLabel.toLowerCase()}';
}

/// The vehicle on a navy stage: its photo, or its type icon on a lit blue
/// disc, inside a soft cyan halo and a hairline orbit carrying one cyan
/// "satellite" (the live QR). While the QR is off the light is out (no halo
/// or satellite, a dim disc); switching it on fades the light back in.
/// Decorative: the name and status beside it carry the meaning.
class VehicleEmblem extends StatelessWidget {
  const VehicleEmblem({super.key, this.vehicle, this.icon, this.size = 120, this.lit})
      : assert(vehicle != null || icon != null, 'Give a vehicle or an icon');

  /// The vehicle to show: its photo or type icon, and its QR state.
  final Vehicle? vehicle;

  /// Without a vehicle (an empty garage): this icon, lit.
  final IconData? icon;
  final double size;

  /// Defaults to the vehicle's QR state (lit when there is no vehicle).
  final bool? lit;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final on = lit ?? vehicle?.qrActive ?? true;
    final duration = Motion.of(context, Motion.slow);
    final disc = size * 0.56;
    final orbit = size * 0.78;
    final dot = math.max(6.0, size * 0.065);
    // The satellite rides the orbit at 45°, top right.
    final offset = orbit / 2 * math.sqrt1_2;
    final url = vehicle?.photoUrl;

    return ExcludeSemantics(
      child: SizedBox.square(
        dimension: size,
        child: Stack(
          alignment: Alignment.center,
          clipBehavior: Clip.none,
          children: [
            AnimatedOpacity(
              opacity: on ? 1 : 0,
              duration: duration,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  // Brightest at the disc's rim (56% of the radius), fading
                  // out just past the orbit.
                  gradient: RadialGradient(
                    colors: [c.cyan.withValues(alpha: 0.34), c.cyan.withValues(alpha: 0.13), c.cyan.withValues(alpha: 0)],
                    stops: const [0.5, 0.76, 1],
                  ),
                ),
                child: const SizedBox.expand(),
              ),
            ),
            AnimatedContainer(
              duration: duration,
              width: orbit,
              height: orbit,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: on ? c.cyan.withValues(alpha: 0.45) : Glass.edge, width: 1.2),
              ),
            ),
            Positioned(
              left: size / 2 + offset - dot / 2,
              top: size / 2 - offset - dot / 2,
              child: AnimatedOpacity(
                opacity: on ? 1 : 0,
                duration: duration,
                child: Container(
                  width: dot,
                  height: dot,
                  decoration: BoxDecoration(
                    color: c.cyan,
                    shape: BoxShape.circle,
                    boxShadow: [BoxShadow(color: c.cyan.withValues(alpha: 0.6), blurRadius: dot)],
                  ),
                ),
              ),
            ),
            AnimatedContainer(
              duration: duration,
              width: disc,
              height: disc,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: on ? [c.primary, Color.lerp(c.primary, c.navy, 0.6)!] : [const Color(0xFF26324D), c.navy],
                ),
                boxShadow: [BoxShadow(color: c.primary.withValues(alpha: on ? 0.5 : 0), blurRadius: size * 0.18)],
              ),
              // In front, so a photo never hides the rim.
              foregroundDecoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: Colors.white.withValues(alpha: on ? 0.3 : 0.12)),
              ),
              child: ClipOval(
                child: url != null && url.isNotEmpty
                    ? Image.network(url, fit: BoxFit.cover, errorBuilder: (_, __, ___) => _glyph(on, disc))
                    : _glyph(on, disc),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _glyph(bool on, double disc) => Center(
        child: Icon(icon ?? vehicleTypeIcon(vehicle?.type), size: disc * 0.46, color: on ? Colors.white : AppColors.navMuted),
      );
}

/// QR status on navy: a cyan live dot and "QR active", or a hollow dot and
/// "QR off".
class NavyQrStatus extends StatelessWidget {
  const NavyQrStatus({super.key, required this.active});

  final bool active;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 8,
          height: 8,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: active ? c.cyan : null,
            border: active ? null : Border.all(color: AppColors.navMuted, width: 1.5),
          ),
        ),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            active ? 'QR active' : 'QR off',
            style: Theme.of(context).textTheme.labelMedium?.copyWith(color: active ? c.onNavy : AppColors.navMuted),
          ),
        ),
      ],
    );
  }
}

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

/// Garage card: who the vehicle is (emblem, name, plate, QR status) on a
/// navy band, whether its sticker is working (scans, last scan,
/// conversations — real counts only, a count that isn't known is left out
/// rather than shown as 0), and three quick actions. Tapping the navy band
/// opens the vehicle.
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
    final large = Layout.largeText(context);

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
            NavyPanel(
              borderRadius: BorderRadius.zero,
              shadow: false,
              edge: false,
              padding: EdgeInsets.zero,
              // Its own Material: ink on the card's would sit under the navy.
              child: Material(
                type: MaterialType.transparency,
                child: Semantics(
                  button: true,
                  label: 'Open ${vehicle.name}',
                  child: InkWell(
                    onTap: onView,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(Space.sm, Space.sm, Space.xs, Space.sm),
                      child: Row(
                        children: [
                          VehicleEmblem(vehicle: vehicle, size: large ? 64 : 76),
                          const SizedBox(width: Space.xs),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  vehicle.name,
                                  maxLines: large ? 3 : 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: t.titleMedium?.copyWith(color: c.onNavy),
                                ),
                                const SizedBox(height: 6),
                                Wrap(
                                  spacing: Space.sm,
                                  runSpacing: 6,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    if (plate != null && plate.isNotEmpty)
                                      PlateChip(plate)
                                    else
                                      Text(vehicle.typeLabel, style: t.bodySmall?.copyWith(color: AppColors.navMuted)),
                                    NavyQrStatus(active: vehicle.qrActive),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          const Icon(Icons.chevron_right_rounded, color: AppColors.navMuted),
                        ],
                      ),
                    ),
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
