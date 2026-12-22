import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/api_error.dart';
import '../../models/models.dart';
import '../../providers.dart';
import '../components/components.dart';

/// "What visitors see": the vehicle's contact profile (same settings as the
/// web's contact profile page). A live preview of the visitor page sits on
/// top; every switch saves on its own and rolls back if the save fails.
///
/// Display rules match lib/publicVehicleView.ts on the server: the preferred
/// name wins over the real name, and a name that was never set is never
/// shown, whatever the switch says.
class ContactProfileScreen extends ConsumerStatefulWidget {
  const ContactProfileScreen({super.key, required this.vehicleId});

  final String vehicleId;

  @override
  ConsumerState<ContactProfileScreen> createState() => _ContactProfileScreenState();
}

class _ContactProfileScreenState extends ConsumerState<ContactProfileScreen> {
  Vehicle? _vehicle;
  VehicleContactProfile? _profile;
  Object? _error;
  final _saving = <String>{};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final repo = ref.read(vehicleRepositoryProvider);
      final results = await Future.wait([repo.get(widget.vehicleId), repo.getProfile(widget.vehicleId)]);
      if (!mounted) return;
      setState(() {
        _vehicle = results[0] as Vehicle;
        _profile = results[1] as VehicleContactProfile;
        _error = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e);
    }
  }

  Future<void> _set(String key, bool value) async {
    final before = _profile;
    if (before == null || _saving.contains(key)) return;
    setState(() {
      _profile = before.copyWithKey(key, value);
      _saving.add(key);
    });
    try {
      final saved = await ref.read(vehicleRepositoryProvider).updateProfile(widget.vehicleId, {key: value});
      if (!mounted) return;
      setState(() => _profile = saved);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _profile = before.copyWithKey(key, before.toMap()[key]!));
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _saving.remove(key));
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = _vehicle;
    final p = _profile;
    return Scaffold(
      appBar: AppBar(title: const Text('What visitors see')),
      body: v == null || p == null
          ? (_error != null
              ? ScrollableCenter(child: ErrorState(error: _error!, onRetry: _load))
              : const LoadingSkeleton(rows: 4, rowHeight: 64))
          : RefreshIndicator(onRefresh: _load, child: _content(context, v, p)),
    );
  }

  Widget _content(BuildContext context, Vehicle v, VehicleContactProfile p) {
    final t = Theme.of(context).textTheme;
    final user = ref.watch(authControllerProvider).user;
    final realName = user?.hasRealName == true ? user!.name : null;
    final preferred = (user?.preferredName?.trim().isNotEmpty ?? false) ? user!.preferredName!.trim() : null;
    final photo = (user?.image?.isNotEmpty ?? false) ? user!.image : null;

    Widget toggle(String key, String title, String subtitle, {bool enabled = true, String? disabledReason}) {
      final value = p.toMap()[key]!;
      return SwitchListTile(
        value: enabled && value,
        onChanged: !enabled || _saving.contains(key) ? null : (next) => _set(key, next),
        title: Text(title),
        subtitle: Text(enabled ? subtitle : (disabledReason ?? subtitle)),
      );
    }

    const divider = Divider(indent: Space.md, endIndent: Space.md);
    final messagesOn = p.allowMessages;

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(Space.page, Space.xs, Space.page, Space.xxl),
      children: [
        _VisitorPreview(
          vehicle: v,
          profile: p,
          ownerName: p.showPreferredName && preferred != null
              ? preferred
              : p.showOwnerName && realName != null
                  ? realName
                  : null,
          ownerPhoto: p.showOwnerPhoto ? photo : null,
        ),
        const SizedBox(height: Space.sm),
        const PrivacyLabel('Your phone number and email are never shown, whatever you choose here.', icon: Icons.shield_outlined),
        const SizedBox(height: Space.xl),
        Text('Show on your page', style: t.titleMedium),
        const SizedBox(height: Space.xs),
        AppCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              toggle('showVehicleName', 'Vehicle name', v.name),
              divider,
              toggle('showVehicleType', 'Vehicle type', v.typeLabel),
              divider,
              toggle(
                'showRegistrationNumber',
                'Registration number',
                v.registrationNumber ?? '',
                enabled: v.registrationNumber?.isNotEmpty == true,
                disabledReason: 'Add a registration number to the vehicle first.',
              ),
              divider,
              toggle(
                'showVehiclePhoto',
                'Vehicle photo',
                'Helps visitors confirm it\'s the right vehicle',
                enabled: v.photoUrl?.isNotEmpty == true,
                disabledReason: 'Add a vehicle photo on the website first.',
              ),
              divider,
              toggle(
                'showPreferredName',
                'Preferred name',
                preferred ?? '',
                enabled: preferred != null,
                disabledReason: 'Add a preferred name in Profile > Name & photo first.',
              ),
              divider,
              toggle(
                'showOwnerName',
                'Your name',
                p.showPreferredName && preferred != null ? 'Your preferred name is shown instead' : (realName ?? ''),
                enabled: realName != null,
                disabledReason: 'Add your name in Profile > Name & photo first.',
              ),
              divider,
              toggle(
                'showOwnerPhoto',
                'Your photo',
                'Your profile photo',
                enabled: photo != null,
                disabledReason: 'No profile photo on your account.',
              ),
            ],
          ),
        ),
        const SizedBox(height: Space.xl),
        Text('Visitors can send', style: t.titleMedium),
        const SizedBox(height: Space.xs),
        AppCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              toggle('allowMessages', 'Messages', 'Turn off to stop all new messages from this page'),
              divider,
              toggle('allowParkingAlerts', 'Parking alerts', 'Blocking a vehicle, parked badly',
                  enabled: messagesOn, disabledReason: 'Turn on Messages first.'),
              divider,
              toggle('allowVehicleIssues', 'Vehicle issues', 'Lights on, window open, flat tyre',
                  enabled: messagesOn, disabledReason: 'Turn on Messages first.'),
              divider,
              toggle('allowDamageReports', 'Damage reports', 'Someone saw your vehicle get damaged',
                  enabled: messagesOn, disabledReason: 'Turn on Messages first.'),
              divider,
              toggle('allowEmergencyAlerts', 'Emergencies', 'Urgent safety problems',
                  enabled: messagesOn, disabledReason: 'Turn on Messages first.'),
            ],
          ),
        ),
        if (!v.qrActive) ...[
          const SizedBox(height: Space.md),
          Text(
            'This vehicle\'s QR is turned off, so visitors see "This QR is no longer active" instead of this page.',
            style: t.bodySmall,
          ),
        ],
        const SizedBox(height: Space.lg),
        TextButton.icon(
          onPressed: () => context.push('/vehicles/${v.id}/qr'),
          icon: const Icon(Icons.qr_code_2_outlined),
          label: const Text('View this vehicle\'s QR'),
        ),
      ],
    );
  }
}

/// A compact mock of the public page a visitor opens after scanning.
class _VisitorPreview extends StatelessWidget {
  const _VisitorPreview({required this.vehicle, required this.profile, this.ownerName, this.ownerPhoto});

  final Vehicle vehicle;
  final VehicleContactProfile profile;
  final String? ownerName;
  final String? ownerPhoto;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final p = profile;
    final types = [
      if (p.allowParkingAlerts) 'Parking',
      if (p.allowVehicleIssues) 'Vehicle issue',
      if (p.allowDamageReports) 'Damage',
      if (p.allowEmergencyAlerts) 'Emergency',
    ];
    final details = [
      if (p.showVehicleType) vehicle.typeLabel,
      if (p.showRegistrationNumber && vehicle.registrationNumber?.isNotEmpty == true) vehicle.registrationNumber!,
    ];

    return Semantics(
      container: true,
      label: 'Preview of the page visitors see',
      child: Container(
        decoration: BoxDecoration(
          color: c.surface,
          borderRadius: BorderRadius.circular(Radii.xl),
          border: Border.all(color: c.border),
          boxShadow: Shadows.raised(context),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              color: c.navy,
              padding: const EdgeInsets.symmetric(horizontal: Space.md, vertical: Space.sm),
              child: Row(
                children: [
                  Icon(Icons.visibility_outlined, size: 16, color: c.accent),
                  const SizedBox(width: 6),
                  Text('Visitor view', style: t.labelMedium?.copyWith(color: c.onNavy)),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(Space.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    p.showVehicleName ? vehicle.name : 'A vehicle on OwnerPing',
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: t.titleLarge,
                  ),
                  if (details.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(details.join(' · '), style: t.bodyMedium?.copyWith(color: c.slate)),
                  ],
                  if (ownerName != null || ownerPhoto != null) ...[
                    const SizedBox(height: Space.sm),
                    Row(
                      children: [
                        CircleAvatar(
                          radius: 14,
                          backgroundColor: c.primarySoft,
                          foregroundImage: ownerPhoto != null ? NetworkImage(ownerPhoto!) : null,
                          child: Icon(Icons.person_outline, size: 16, color: c.primaryInk),
                        ),
                        const SizedBox(width: Space.xs),
                        Text(ownerName ?? 'Owner', style: t.bodyMedium),
                      ],
                    ),
                  ],
                  const SizedBox(height: Space.md),
                  if (!p.allowMessages)
                    Text('Messages are turned off for this vehicle.', style: t.bodyMedium?.copyWith(color: c.danger))
                  else ...[
                    Text('Send a private message', style: t.labelLarge),
                    const SizedBox(height: Space.xs),
                    Wrap(
                      spacing: Space.xs,
                      runSpacing: Space.xs,
                      children: [
                        for (final label in types.isEmpty ? ['General message'] : types)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: c.primarySoft,
                              borderRadius: BorderRadius.circular(Radii.xl),
                            ),
                            child: Text(label, style: t.labelMedium?.copyWith(color: c.primaryInk)),
                          ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
