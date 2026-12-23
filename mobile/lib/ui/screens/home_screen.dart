import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/api_error.dart';
import '../../models/models.dart';
import '../../providers.dart';
import '../components/components.dart';
import 'home_shell.dart' show unreadBadgeProvider;

/// Home dashboard. Every number comes from the backend (dashboard summary +
/// vehicles) — nothing is faked locally; the only arithmetic is adding up
/// the vehicles' own scan counts for the total.
///
/// Layout: a full-bleed navy hero (greeting + the instrument panel: unread
/// messages, vehicles, live QRs, scans) under the status bar, then the
/// light working area — quick actions, latest conversations, vehicles.
class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  DashboardSummary? _summary;
  List<Vehicle>? _vehicles;
  Object? _error;
  late final UnreadCountSignal _signal;

  /// Scrolled past the top: the status bar gets a frosted navy band so its
  /// white icons stay readable over the light page.
  final _scroll = ScrollController();
  final _scrolled = ValueNotifier<bool>(false);

  @override
  void initState() {
    super.initState();
    _load();
    // FCM foreground pushes bump this signal — refresh then.
    _signal = ref.read(unreadCountSignalProvider)..addListener(_refreshOnPush);
    _scroll.addListener(() => _scrolled.value = _scroll.hasClients && _scroll.offset > 4);
  }

  @override
  void dispose() {
    _signal.removeListener(_refreshOnPush);
    _scroll.dispose();
    _scrolled.dispose();
    super.dispose();
  }

  void _refreshOnPush() {
    if (mounted) _load();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([ref.read(dashboardRepositoryProvider).summary(), ref.read(vehicleRepositoryProvider).list()]);
      if (!mounted) return;
      final summary = results[0] as DashboardSummary;
      ref.read(unreadBadgeProvider.notifier).state = summary.unreadMessageCount;
      setState(() {
        _summary = summary;
        _vehicles = results[1] as List<Vehicle>;
        _error = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      if (_summary != null) {
        // Keep showing what we have; offer a retry instead of a blank screen.
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.message),
            action: SnackBarAction(label: 'Retry', onPressed: _load),
          ),
        );
      }
      setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final top = MediaQuery.paddingOf(context).top;
    // The layout (hero, actions, section headers) renders immediately; only
    // the data areas show skeletons until the backend answers.
    return AnnotatedRegion<SystemUiOverlayStyle>(
      // White status-bar icons: the bar sits on navy (hero or frosted band).
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: Stack(
          children: [
            RefreshIndicator(
              onRefresh: _load,
              edgeOffset: top,
              child: _content(context, _summary),
            ),
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: top,
              child: IgnorePointer(
                child: ValueListenableBuilder<bool>(
                  valueListenable: _scrolled,
                  builder: (context, scrolled, _) => AnimatedOpacity(
                    opacity: scrolled ? 1 : 0,
                    duration: Motion.of(context, Motion.fast),
                    child: ClipRect(
                      child: BackdropFilter(
                        filter: ImageFilter.blur(sigmaX: Glass.blur, sigmaY: Glass.blur),
                        child: ColoredBox(color: c.navy.withValues(alpha: 0.88)),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _content(BuildContext context, DashboardSummary? s) {
    final vehicles = _vehicles ?? const <Vehicle>[];
    // While loading, assume the common case (has vehicles) so the layout
    // keeps its shape when the data lands.
    final hasVehicles = s == null || s.vehicleCount > 0;
    final failed = s == null && _error != null;
    final side = Layout.side(context);

    Widget gutter(Widget child) => Padding(padding: EdgeInsets.symmetric(horizontal: side), child: child);

    return ListView(
      controller: _scroll,
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.only(bottom: Space.xl + MediaQuery.paddingOf(context).bottom),
      children: [
        _Hero(summary: s, vehicles: _vehicles, hasVehicles: hasVehicles),
        const SizedBox(height: Space.lg),
        if (failed)
          gutter(
            AppCard(
              padding: EdgeInsets.zero,
              child: ErrorState(error: _error!, title: 'Unable to load your dashboard', onRetry: _load),
            ),
          )
        else if (!hasVehicles)
          gutter(const _GettingStarted(hasVehicle: false, hasScans: false))
        else ...[
          // Until the first scan, keep the next step in view.
          if (s != null && s.totalMessageCount == 0 && vehicles.isNotEmpty && vehicles.every((v) => v.scanCount == 0)) ...[
            gutter(_GettingStarted(hasVehicle: true, hasScans: false, firstVehicleId: vehicles.first.id)),
            const SizedBox(height: Space.md),
          ],
          gutter(_QuickActions(onAdd: () => context.push('/vehicles/new'), onStickers: () => context.push('/stickers'))),
        ],
        if (!failed) ..._sections(context, s, vehicles, hasVehicles).map(gutter),
        const SizedBox(height: Space.xl),
        gutter(const PrivacyLabel('Visitors never see your phone number or email.', center: true)),
      ],
    );
  }

  List<Widget> _sections(BuildContext context, DashboardSummary? s, List<Vehicle> vehicles, bool hasVehicles) {
    if (s == null) {
      // Skeletons with the footprint of the real sections.
      return const [
        SizedBox(height: Space.xl),
        SectionHeader(title: 'Latest conversations'),
        _SectionSkeleton(rows: 2),
        SizedBox(height: Space.xl),
        SectionHeader(title: 'Your vehicles'),
        _SectionSkeleton(rows: 2),
      ];
    }
    // A new owner with no vehicle has nothing to read yet: the guide above
    // says what to do, so an empty inbox card would only repeat it.
    if (!hasVehicles && s.recentConversations.isEmpty) return const [];
    return [
      const SizedBox(height: Space.xl),
      SectionHeader(
        title: 'Latest conversations',
        actionLabel: s.recentConversations.isEmpty ? null : 'View all',
        onAction: () => context.go('/messages'),
      ),
      if (s.recentConversations.isEmpty)
        AppCard(
          padding: EdgeInsets.zero,
          child: EmptyState(
            icon: Icons.chat_bubble_outline_rounded,
            title: 'No messages yet',
            message: 'When someone scans your QR code, their message will appear here.',
            actionLabel: hasVehicles ? 'View QR' : null,
            actionIcon: Icons.qr_code_2_rounded,
            onAction: hasVehicles && vehicles.isNotEmpty ? () => context.push('/vehicles/${vehicles.first.id}/qr') : null,
          ),
        )
      else
        AppCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              for (var i = 0; i < s.recentConversations.length; i++)
                MessagePreview(
                  conversation: s.recentConversations[i],
                  showDivider: i < s.recentConversations.length - 1,
                  onTap: () => context.push('/messages/${s.recentConversations[i].id}'),
                ),
            ],
          ),
        ),
      if (vehicles.isNotEmpty) ...[
        const SizedBox(height: Space.xl),
        SectionHeader(title: 'Your vehicles', actionLabel: 'Manage', onAction: () => context.go('/vehicles')),
        AppCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              for (var i = 0; i < vehicles.length && i < 3; i++)
                _VehicleRow(vehicle: vehicles[i], showDivider: i < vehicles.length - 1 && i < 2),
            ],
          ),
        ),
      ],
    ];
  }
}

/// The navy hero: brand, greeting, and — once there is a vehicle — the
/// instrument panel. Full-bleed under the status bar, rounded at the bottom
/// like a dashboard cowl.
class _Hero extends ConsumerWidget {
  const _Hero({required this.summary, required this.vehicles, required this.hasVehicles});

  final DashboardSummary? summary;
  final List<Vehicle>? vehicles;
  final bool hasVehicles;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final auth = ref.watch(authControllerProvider);
    final user = auth.user;
    final first = (user?.hasRealName ?? false) ? user!.name.trim().split(RegExp(r'\s+')).first : '';
    final initial = first.isNotEmpty ? first[0].toUpperCase() : '?';
    final side = Layout.side(context);

    return NavyPanel(
      borderRadius: const BorderRadius.vertical(bottom: Radius.circular(Radii.xxl)),
      padding: EdgeInsets.fromLTRB(side, MediaQuery.paddingOf(context).top + Space.xs, side, Space.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const BrandMark(size: 28, inverse: true),
              const SizedBox(width: Space.xs),
              Expanded(
                child: Row(
                  children: [
                    Flexible(child: Text('OwnerPing', style: t.titleSmall?.copyWith(color: c.onNavy, letterSpacing: 0.2))),
                    if (auth.isGuest) ...[
                      const SizedBox(width: Space.xs),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: c.cyan.withValues(alpha: 0.16),
                          borderRadius: BorderRadius.circular(Radii.pill),
                          border: Border.all(color: c.cyan.withValues(alpha: 0.4)),
                        ),
                        child: Text('Demo', style: t.labelSmall?.copyWith(color: c.cyan, letterSpacing: 0.2)),
                      ),
                    ],
                  ],
                ),
              ),
              Semantics(
                button: true,
                label: 'Profile',
                child: InkResponse(
                  radius: kMinTouch / 2,
                  onTap: () => context.go('/profile'),
                  child: SizedBox.square(
                    dimension: kMinTouch,
                    child: Center(
                      child: Container(
                        padding: const EdgeInsets.all(2),
                        decoration: const BoxDecoration(shape: BoxShape.circle, color: Glass.edge),
                        child: CircleAvatar(
                          radius: 17,
                          backgroundColor: c.primary,
                          foregroundImage: user?.image != null ? NetworkImage(user!.image!) : null,
                          child: Text(initial, style: t.titleSmall?.copyWith(color: c.onPrimary)),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: Space.md),
          Text(greetingFor(DateTime.now()), style: t.bodyLarge?.copyWith(color: AppColors.navMuted)),
          const SizedBox(height: 2),
          Semantics(
            header: true,
            child: Text(
              first.isEmpty ? 'Welcome back' : first,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: t.headlineMedium?.copyWith(color: c.onNavy),
            ),
          ),
          if (hasVehicles) ...[
            const SizedBox(height: Space.lg),
            _InstrumentPanel(summary: summary, vehicles: vehicles),
          ] else ...[
            const SizedBox(height: Space.xs),
            Text(
              'Add your vehicle to get its private QR sticker.',
              style: t.bodyMedium?.copyWith(color: AppColors.navMuted),
            ),
          ],
        ],
      ),
    );
  }
}

/// The glass instrument panel: the one reading that needs action (unread
/// messages, with the cyan ping) above the three that say whether the
/// stickers are working. Null values are still loading.
class _InstrumentPanel extends StatelessWidget {
  const _InstrumentPanel({required this.summary, required this.vehicles});

  final DashboardSummary? summary;
  final List<Vehicle>? vehicles;

  @override
  Widget build(BuildContext context) {
    final s = summary;
    final v = vehicles;
    final scans = v?.fold<int>(0, (sum, x) => sum + x.scanCount);
    return GlassPanel(
      child: Material(
        type: MaterialType.transparency,
        child: Column(
          children: [
            _UnreadGauge(unread: s?.unreadMessageCount),
            const Divider(height: 1, thickness: 1, color: Glass.divider),
            InstrumentRow(
              onNavy: true,
              readings: [
                Reading(
                  label: 'Vehicles',
                  value: s == null ? null : '${s.vehicleCount}',
                  onTap: () => context.go('/vehicles'),
                ),
                Reading(
                  label: 'QR active',
                  value: s == null ? null : '${s.activeQrCount} of ${s.vehicleCount}',
                  semanticLabel: s == null ? null : 'QR active: ${s.activeQrCount} of ${s.vehicleCount} vehicles',
                  onTap: () => context.go('/vehicles'),
                ),
                Reading(
                  label: 'Scans',
                  value: scans == null ? null : '$scans',
                  semanticLabel: scans == null ? null : 'Scans: $scans in total',
                  onTap: () => context.go('/vehicles'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Unread messages: the big number, the cyan ping when there is something
/// new, and what to do about it. Opens Messages.
class _UnreadGauge extends StatelessWidget {
  const _UnreadGauge({required this.unread});

  final int? unread;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final n = unread;
    final label = n == 1 ? 'Unread message' : 'Unread messages';
    return Semantics(
      button: true,
      label: n == null ? 'Unread messages: loading' : '$label: $n. Opens Messages.',
      excludeSemantics: true,
      child: InkWell(
        onTap: () => context.go('/messages'),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Space.md, Space.md, Space.sm, Space.md),
          child: Row(
            children: [
              // Big numbers are big already: they grow with the text size,
              // but no further than 1.5×.
              MediaQuery.withClampedTextScaling(
                maxScaleFactor: 1.5,
                child: AnimatedSwitcher(
                  duration: Motion.of(context, Motion.medium),
                  child: n == null
                      ? Container(
                          key: const ValueKey('loading'),
                          width: 34,
                          height: 34,
                          decoration: BoxDecoration(
                            color: c.onNavy.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(Radii.sm),
                          ),
                        )
                      : Text(
                          '$n',
                          key: ValueKey(n),
                          style: t.displaySmall?.copyWith(
                            color: c.onNavy,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                ),
              ),
              const SizedBox(width: Space.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        if ((n ?? 0) > 0) ...[
                          PingDot(count: n!, size: 8),
                          const SizedBox(width: Space.xs),
                        ],
                        Flexible(child: Text(label, style: t.titleSmall?.copyWith(color: c.onNavy))),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      n == null ? 'Checking for new messages' : (n > 0 ? 'Tap to read and reply' : 'No new messages'),
                      style: t.bodySmall?.copyWith(color: AppColors.navMuted),
                    ),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right_rounded, color: AppColors.navMuted),
            ],
          ),
        ),
      ),
    );
  }
}

class _VehicleRow extends StatelessWidget {
  const _VehicleRow({required this.vehicle, required this.showDivider});

  final Vehicle vehicle;
  final bool showDivider;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final scans = vehicle.scanCount;
    return InkWell(
      onTap: () => context.push('/vehicles/${vehicle.id}'),
      child: Container(
        padding: const EdgeInsets.fromLTRB(Space.md, Space.sm, Space.xxs, Space.sm),
        decoration: BoxDecoration(
          border: showDivider ? Border(bottom: BorderSide(color: c.border)) : null,
        ),
        child: Row(
          children: [
            VehicleAvatar(vehicle: vehicle, size: 44),
            const SizedBox(width: Space.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(vehicle.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.titleSmall),
                  const SizedBox(height: 4),
                  Wrap(
                    spacing: Space.xs,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      StatusBadge(vehicle.qrActive ? StatusKind.active : StatusKind.inactive, label: vehicle.qrActive ? 'QR active' : 'QR off'),
                      Text(scans == 1 ? '1 scan' : '$scans scans', style: t.bodySmall),
                    ],
                  ),
                ],
              ),
            ),
            IconButton(
              tooltip: 'QR code for ${vehicle.name}',
              icon: Icon(Icons.qr_code_2_rounded, color: c.primaryInk),
              onPressed: () => context.push('/vehicles/${vehicle.id}/qr'),
            ),
          ],
        ),
      ),
    );
  }
}

/// Add vehicle + Stickers, side by side — stacked on very narrow screens and
/// at large text sizes, so neither label is cut off.
class _QuickActions extends StatelessWidget {
  const _QuickActions({required this.onAdd, required this.onStickers});

  final VoidCallback onAdd;
  final VoidCallback onStickers;

  @override
  Widget build(BuildContext context) {
    final add = AppButton(label: 'Add vehicle', icon: Icons.add_rounded, compact: true, onPressed: onAdd);
    final stickers = AppButton(
      label: 'Stickers',
      semanticLabel: 'Stickers: designs, download and print',
      icon: Icons.sell_outlined,
      compact: true,
      variant: AppButtonVariant.tonal,
      onPressed: onStickers,
    );
    return LayoutBuilder(
      builder: (context, box) {
        // "Add vehicle" with its icon needs about 140 px.
        if (Layout.largeText(context) || (box.maxWidth - Space.sm) / 2 < 140) {
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [add, const SizedBox(height: Space.sm), stickers]);
        }
        return Row(
          children: [
            Expanded(child: add),
            const SizedBox(width: Space.sm),
            Expanded(child: stickers),
          ],
        );
      },
    );
  }
}

/// Card-shaped placeholder for a Home section.
class _SectionSkeleton extends StatelessWidget {
  const _SectionSkeleton({required this.rows});

  final int rows;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Loading',
      liveRegion: true,
      child: AppCard(
        padding: const EdgeInsets.all(Space.md),
        child: Column(
          children: [
            for (var i = 0; i < rows; i++) ...[
              if (i > 0) const SizedBox(height: Space.md),
              const Row(
                children: [
                  SkeletonBox(width: 44, height: 44),
                  SizedBox(width: Space.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [SkeletonBox(width: 150, height: 14, radius: 6), SizedBox(height: 10), SkeletonBox(height: 12, radius: 6)],
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// First-run guide: three steps from sign-in to a working sticker. Shown
/// until the owner's first scan or message; each step links to where it is
/// done.
class _GettingStarted extends StatelessWidget {
  const _GettingStarted({required this.hasVehicle, required this.hasScans, this.firstVehicleId});

  final bool hasVehicle;
  final bool hasScans;
  final String? firstVehicleId;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Get started', style: t.titleMedium),
          const SizedBox(height: 2),
          Text('Three steps and passers-by can reach you, without your number.', style: t.bodySmall),
          const SizedBox(height: Space.sm),
          _Step(
            number: 1,
            done: hasVehicle,
            title: 'Add your vehicle',
            subtitle: 'Creates its private QR code',
            onTap: hasVehicle ? null : () => context.push('/vehicles/new'),
          ),
          _Step(
            number: 2,
            done: hasScans,
            title: 'Put the sticker on it',
            subtitle: 'Pick a design, then print or download',
            onTap: firstVehicleId == null ? null : () => context.push('/stickers/$firstVehicleId'),
          ),
          _Step(
            number: 3,
            done: false,
            title: 'Turn on notifications',
            subtitle: 'So you hear about messages right away',
            onTap: () => context.push('/settings/notifications'),
          ),
          if (!hasVehicle) ...[
            const SizedBox(height: Space.sm),
            AppButton(label: 'Add vehicle', icon: Icons.add_rounded, onPressed: () => context.push('/vehicles/new')),
          ],
        ],
      ),
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({required this.number, required this.done, required this.title, required this.subtitle, this.onTap});

  final int number;
  final bool done;
  final String title;
  final String subtitle;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    return Semantics(
      button: onTap != null,
      label: 'Step $number: $title${done ? ', done' : ''}. $subtitle',
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.md),
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: kMinTouch),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: Space.xs),
            child: Row(
              children: [
                Container(
                  width: 28,
                  height: 28,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: done ? c.success : c.primarySoft, shape: BoxShape.circle),
                  child: done
                      ? Icon(Icons.check_rounded, size: 16, color: c.onPrimary)
                      : Text('$number', style: t.labelLarge?.copyWith(color: c.primaryInk, fontSize: 14)),
                ),
                const SizedBox(width: Space.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: t.titleSmall?.copyWith(
                          decoration: done ? TextDecoration.lineThrough : null,
                          color: done ? c.slate : null,
                        ),
                      ),
                      Text(subtitle, style: t.bodySmall),
                    ],
                  ),
                ),
                if (onTap != null) Icon(Icons.chevron_right_rounded, color: c.muted),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
