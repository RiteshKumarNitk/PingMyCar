import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/api_error.dart';
import '../../models/models.dart';
import '../../providers.dart';
import '../components/components.dart';
import 'qr_actions.dart';

class VehicleDetailScreen extends ConsumerStatefulWidget {
  const VehicleDetailScreen({super.key, required this.vehicleId});

  final String vehicleId;

  @override
  ConsumerState<VehicleDetailScreen> createState() => _VehicleDetailScreenState();
}

class _VehicleDetailScreenState extends ConsumerState<VehicleDetailScreen> {
  Vehicle? _vehicle;
  String? _authHeader;
  Object? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final v = await ref.read(vehicleRepositoryProvider).get(widget.vehicleId);
      final token = await ref.read(tokenStoreProvider).readSessionToken();
      if (!mounted) return;
      setState(() {
        _vehicle = v;
        _authHeader = token == null ? null : 'Bearer $token';
        _error = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e);
    }
  }

  void _toast(String message) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _toggleQr(bool activate) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final v = await ref.read(vehicleRepositoryProvider).update(widget.vehicleId, qrActive: activate);
      if (!mounted) return;
      setState(() => _vehicle = v);
      _toast(activate ? 'QR turned on — visitors can message you.' : 'QR turned off — new messages are paused.');
    } on ApiException catch (e) {
      _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _regenerate() async {
    final c = AppColors.of(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Generate a new QR?'),
        content: const Text('Old stickers stop working and need to be reprinted. Use this if a sticker was shared by mistake.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: c.danger),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Regenerate'),
          ),
        ],
      ),
    );
    if (confirmed != true || _busy) return;
    setState(() => _busy = true);
    try {
      final v = await ref.read(vehicleRepositoryProvider).update(widget.vehicleId, regenerateToken: true);
      if (!mounted) return;
      setState(() => _vehicle = v);
      _toast('New QR generated — reprint your sticker.');
      context.pushReplacement('/vehicles/${v.id}/qr');
    } on ApiException catch (e) {
      _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = _vehicle;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Vehicle'),
        actions: [
          if (v != null)
            IconButton(
              tooltip: 'Edit vehicle',
              icon: const Icon(Icons.edit_outlined),
              onPressed: () async {
                await context.push('/vehicles/${v.id}/edit');
                if (mounted) _load();
              },
            ),
          const SizedBox(width: Space.xs),
        ],
      ),
      body: v == null
          ? (_error != null
              ? ScrollableCenter(child: ErrorState(error: _error!, onRetry: _load))
              : const LoadingSkeleton(rows: 3, rowHeight: 120))
          : RefreshIndicator(onRefresh: _load, child: _content(context, v)),
    );
  }

  Widget _content(BuildContext context, Vehicle v) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final actions = QrActions(ref, context);
    final qrSize = (MediaQuery.sizeOf(context).width - 2 * Space.page - 2 * Space.lg).clamp(150.0, 200.0);
    const divider = Divider(indent: Space.md, endIndent: Space.md);

    // Layout, top to bottom: who/what → is it working (status + scans) →
    // the sticker (main job) → everyday links → rarely-used danger zone.
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(Space.page, Space.xs, Space.page, Space.xxl),
      children: [
        Row(
          children: [
            VehicleAvatar(vehicle: v, size: 64),
            const SizedBox(width: Space.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(v.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.headlineSmall),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: Space.xs,
                    runSpacing: Space.xs,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      if (v.registrationNumber?.isNotEmpty == true) PlateChip(v.registrationNumber!),
                      Text(
                        [v.typeLabel, if (v.color?.isNotEmpty == true) v.color!].join(' · '),
                        style: t.bodySmall,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: Space.lg),
        _StatusCard(vehicle: v, busy: _busy, onToggle: _toggleQr),
        const SizedBox(height: Space.lg),
        Center(child: QrPreviewCard(vehicle: v, authHeader: _authHeader, qrSize: qrSize.toDouble(), showIdentity: false)),
        const SizedBox(height: Space.md),
        AppButton(
          label: 'Get stickers',
          semanticLabel: 'Get stickers: choose a design, download or print',
          icon: Icons.sell_outlined,
          onPressed: () => context.push('/stickers/${v.id}'),
        ),
        const SizedBox(height: Space.sm),
        Row(
          children: [
            Expanded(
              child: AppButton(
                label: 'View QR',
                icon: Icons.qr_code_2_outlined,
                compact: true,
                variant: AppButtonVariant.secondary,
                onPressed: () => context.push('/vehicles/${v.id}/qr'),
              ),
            ),
            const SizedBox(width: Space.sm),
            Expanded(
              child: AppButton(
                label: 'Download',
                semanticLabel: 'Download QR image',
                icon: Icons.download_outlined,
                compact: true,
                variant: AppButtonVariant.secondary,
                onPressed: () => actions.download(v),
              ),
            ),
          ],
        ),
        const SizedBox(height: Space.xl),
        AppCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              ListTile(
                leading: Icon(Icons.chat_bubble_outline, color: c.comm),
                title: const Text('Messages'),
                subtitle: const Text('Conversations about this vehicle'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.go('/messages?vehicle=${v.id}'),
              ),
              divider,
              ListTile(
                leading: const Icon(Icons.visibility_outlined),
                title: const Text('What visitors see'),
                subtitle: const Text('Details shown and message types allowed'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/vehicles/${v.id}/visitors'),
              ),
              divider,
              ListTile(
                leading: const Icon(Icons.edit_outlined),
                title: const Text('Edit vehicle'),
                subtitle: const Text('Name, type, registration, color'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () async {
                  await context.push('/vehicles/${v.id}/edit');
                  if (mounted) _load();
                },
              ),
            ],
          ),
        ),
        if (v.variantScanCounts.isNotEmpty) ...[
          const SizedBox(height: Space.xl),
          Text('Scans by sticker', style: t.titleMedium),
          const SizedBox(height: Space.xs),
          _ScanBreakdown(counts: v.variantScanCounts),
        ],
        const SizedBox(height: Space.xxl),
        Text('Danger zone', style: t.titleMedium?.copyWith(color: c.danger)),
        const SizedBox(height: Space.xs),
        AppCard(
          padding: EdgeInsets.zero,
          borderColor: c.danger.withValues(alpha: 0.35),
          child: ListTile(
            leading: Icon(Icons.autorenew_outlined, color: c.danger),
            title: Text('Regenerate QR', style: TextStyle(color: c.danger)),
            subtitle: const Text('Old stickers stop working. Only if a sticker was shared by mistake.'),
            trailing: _busy
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.chevron_right),
            onTap: _busy ? null : _regenerate,
          ),
        ),
      ],
    );
  }
}

/// Is the sticker working? The on/off switch and how often it's scanned, in
/// one place at the top.
class _StatusCard extends StatelessWidget {
  const _StatusCard({required this.vehicle, required this.busy, required this.onToggle});

  final Vehicle vehicle;
  final bool busy;
  final ValueChanged<bool> onToggle;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final on = vehicle.qrActive;
    final scans = vehicle.scanCount;
    final scanLine = scans == 0
        ? 'Not scanned yet'
        : '$scans ${scans == 1 ? 'scan' : 'scans'}${vehicle.lastScanAt != null ? ' · last ${timeAgo(vehicle.lastScanAt)}' : ''}';
    return AppCard(
      color: on ? c.successSoft : c.surface2,
      borderColor: on ? c.success.withValues(alpha: 0.35) : c.border,
      padding: const EdgeInsets.fromLTRB(Space.md, Space.sm, Space.xs, Space.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(on ? Icons.check_circle_outline : Icons.pause_circle_outline, color: on ? c.success : c.slate),
              const SizedBox(width: Space.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(on ? 'Accepting messages' : 'Messages paused', style: t.titleSmall),
                    Text(
                      on ? 'Anyone who scans your sticker can message you.' : 'Your QR shows "no longer active".',
                      style: t.bodySmall,
                    ),
                  ],
                ),
              ),
              Semantics(
                label: 'Accept messages',
                child: Switch(value: on, onChanged: busy ? null : onToggle),
              ),
            ],
          ),
          const Divider(height: Space.lg),
          Row(
            children: [
              Icon(Icons.qr_code_scanner, size: 18, color: c.primaryInk),
              const SizedBox(width: Space.sm),
              Expanded(child: Text(scanLine, style: t.bodyMedium)),
            ],
          ),
        ],
      ),
    );
  }
}

/// Which sticker designs actually get scanned (only stickers printed with a
/// design tag are counted).
class _ScanBreakdown extends StatelessWidget {
  const _ScanBreakdown({required this.counts});

  final Map<String, int> counts;

  static const _labels = {
    'square': 'Window vinyl',
    'wide': 'Bumper strip',
    'plate': 'License-plate',
    'round': 'Round badge',
    'arrow': 'Arrow badge',
  };

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final entries = counts.entries.toList()..sort((a, b) => b.value.compareTo(a.value));
    final max = entries.first.value;
    return AppCard(
      child: Column(
        children: [
          for (final e in entries)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Semantics(
                label: '${_labels[e.key] ?? e.key}: ${e.value} scans',
                excludeSemantics: true,
                child: Row(
                  children: [
                    SizedBox(width: 110, child: Text(_labels[e.key] ?? e.key, style: t.bodyMedium)),
                    Expanded(
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(4),
                        child: LinearProgressIndicator(
                          value: max == 0 ? 0 : e.value / max,
                          minHeight: 8,
                          backgroundColor: c.surface2,
                          color: c.primary,
                        ),
                      ),
                    ),
                    const SizedBox(width: Space.sm),
                    SizedBox(width: 32, child: Text('${e.value}', textAlign: TextAlign.right, style: t.labelLarge)),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
