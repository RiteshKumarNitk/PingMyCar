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

/// Home: vehicle first. Every number comes from the backend (dashboard
/// summary, vehicles, and the conversation list for unread counts per
/// vehicle). Nothing is faked locally.
///
/// Top to bottom: a light greeting; a "Notifications are off" banner when
/// this phone won't show alerts (asked once per launch); the owner's vehicles as navy "stage"
/// cards that swipe sideways (emblem, name, plate, QR status, and the
/// vehicle's scans, last scan and unread messages); round quick controls
/// that act on the vehicle in view; the newest unread message with a Reply
/// button; then the latest conversations.
class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  DashboardSummary? _summary;
  List<Vehicle>? _vehicles;
  Object? _error;

  /// Unread messages per vehicle, from the conversation list. Secondary:
  /// null while loading; if it fails the reading is left out, never shown
  /// as a made-up 0.
  ({Map<String, int> total, Map<String, int> unread, bool partial})? _counts;
  bool _countsFailed = false;

  late final UnreadCountSignal _signal;

  /// The vehicle carousel and the page in view (the quick controls act on
  /// that vehicle).
  final _pages = PageController();
  int _page = 0;

  /// Scrolled past the top: the status bar gets a frosted band so its icons
  /// stay readable over the cards.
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
    _pages.dispose();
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
      final vehicles = results[1] as List<Vehicle>;
      ref.read(unreadBadgeProvider.notifier).state = summary.unreadMessageCount;
      setState(() {
        _summary = summary;
        _vehicles = vehicles;
        _error = null;
        // A vehicle was deleted: stay on a page that still exists.
        if (_page >= vehicles.length) _page = vehicles.isEmpty ? 0 : vehicles.length - 1;
      });
      if (_pages.hasClients && (_pages.page?.round() ?? _page) != _page) _pages.jumpToPage(_page);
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
      return;
    }
    try {
      final counts = await ref.read(conversationRepositoryProvider).countsByVehicle();
      if (!mounted) return;
      setState(() {
        _counts = counts;
        _countsFailed = false;
      });
    } on ApiException {
      if (mounted) setState(() => _countsFailed = true);
    }
  }

  /// Opens a screen on top, and refreshes when the owner comes back (a
  /// vehicle may have been added, edited or turned off there).
  Future<void> _open(String route) async {
    await context.push(route);
    if (mounted) _load();
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final dark = Theme.of(context).brightness == Brightness.dark;
    final top = MediaQuery.paddingOf(context).top;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      // The page runs up under the status bar: dark icons on the light page,
      // light ones in dark mode. The navigation bar is left as it is.
      value: SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: dark ? Brightness.light : Brightness.dark,
        statusBarBrightness: dark ? Brightness.dark : Brightness.light,
      ),
      child: Scaffold(
        body: Stack(
          children: [
            RefreshIndicator(
              onRefresh: _load,
              edgeOffset: top,
              child: _content(context),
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
                        child: ColoredBox(color: c.background.withValues(alpha: 0.88)),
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

  Widget _content(BuildContext context) {
    final s = _summary;
    final vehicles = _vehicles;
    final failed = vehicles == null && _error != null;
    final side = Layout.side(context);
    final focused = vehicles == null || vehicles.isEmpty ? null : vehicles[_page.clamp(0, vehicles.length - 1)];
    final hasVehicles = vehicles != null && vehicles.isNotEmpty;
    final firstId = vehicles != null && vehicles.isNotEmpty ? vehicles.first.id : null;
    // Until the first scan or message, keep the next steps in view.
    final firstSteps =
        s != null && vehicles != null && vehicles.isNotEmpty && s.totalMessageCount == 0 && vehicles.every((v) => v.scanCount == 0);

    Widget gutter(Widget child) => Padding(padding: EdgeInsets.symmetric(horizontal: side), child: child);

    return ListView(
      controller: _scroll,
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.only(bottom: Space.xl + MediaQuery.paddingOf(context).bottom),
      children: [
        gutter(const _Header()),
        const SizedBox(height: Space.lg),
        // Asks once per launch, and stays until this phone shows alerts.
        gutter(const NotificationsOffBanner()),
        if (failed)
          gutter(
            AppCard(
              padding: EdgeInsets.zero,
              child: ErrorState(error: _error!, title: 'Unable to load your dashboard', onRetry: _load),
            ),
          )
        else if (vehicles == null)
          gutter(const _StageSkeleton())
        else if (vehicles.isEmpty)
          gutter(_EmptyStage(onAdd: () => _open('/vehicles/new')))
        else
          _Showroom(
            vehicles: vehicles,
            controller: _pages,
            page: _page,
            side: side,
            unread: _counts?.unread,
            unreadKnown: !_countsFailed,
            onPage: (i) => setState(() => _page = i),
            onOpen: (v) => _open('/vehicles/${v.id}'),
            onMessages: (v) => context.go('/messages?vehicle=${v.id}'),
          ),
        // Shown while loading too (disabled until a vehicle is in view), so
        // the page keeps its shape when the data lands.
        if (!failed && (vehicles == null || hasVehicles)) ...[
          const SizedBox(height: Space.lg),
          gutter(_QuickControls(vehicle: focused, onOpen: _open)),
        ],
        if (s != null && s.unreadMessageCount > 0) ...[
          const SizedBox(height: Space.xl),
          gutter(
            _NewMessageCard(
              unread: s.unreadMessageCount,
              conversation: s.recentConversations.where((x) => x.unread).firstOrNull,
              onReply: (id) => _open('/messages/$id'),
              onOpenAll: () => context.go('/messages'),
            ),
          ),
        ],
        if (firstSteps) ...[
          const SizedBox(height: Space.xl),
          gutter(_GettingStarted(hasVehicle: true, hasScans: false, firstVehicleId: firstId)),
        ] else if (vehicles != null && vehicles.isEmpty) ...[
          const SizedBox(height: Space.xl),
          gutter(const _GettingStarted(hasVehicle: false, hasScans: false)),
        ],
        if (!failed) ..._sections(context, s, focused).map(gutter),
        const SizedBox(height: Space.xl),
        gutter(const PrivacyLabel('Visitors never see your phone number or email.', center: true)),
      ],
    );
  }

  List<Widget> _sections(BuildContext context, DashboardSummary? s, Vehicle? focused) {
    if (s == null) {
      // A skeleton with the footprint of the real section.
      return const [
        SizedBox(height: Space.xl),
        SectionHeader(title: 'Latest conversations'),
        _SectionSkeleton(rows: 2),
      ];
    }
    // A new owner with no vehicle has nothing to read yet: the guide above
    // says what to do, so an empty inbox card would only repeat it.
    if (s.vehicleCount == 0 && s.recentConversations.isEmpty) return const [];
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
            actionLabel: focused == null ? null : 'View QR',
            actionIcon: Icons.qr_code_2_rounded,
            onAction: focused == null ? null : () => _open('/vehicles/${focused.id}/qr'),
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
                  onTap: () => _open('/messages/${s.recentConversations[i].id}'),
                ),
            ],
          ),
        ),
    ];
  }
}

/// The greeting on the light page, with the profile avatar.
class _Header extends ConsumerWidget {
  const _Header();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final auth = ref.watch(authControllerProvider);
    final user = auth.user;
    final first = (user?.hasRealName ?? false) ? user!.name.trim().split(RegExp(r'\s+')).first : '';
    final initial = first.isNotEmpty ? first[0].toUpperCase() : '?';

    return Padding(
      padding: EdgeInsets.only(top: MediaQuery.paddingOf(context).top + Space.sm),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(child: Text(greetingFor(DateTime.now()), style: t.bodyLarge?.copyWith(color: c.slate))),
                    if (auth.isGuest) ...[
                      const SizedBox(width: Space.xs),
                      // Navy with cyan text: cyan is never text on the light page.
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(color: c.navy, borderRadius: BorderRadius.circular(Radii.pill)),
                        child: Text('Demo', style: t.labelSmall?.copyWith(color: c.cyan, letterSpacing: 0.2)),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Semantics(
                  header: true,
                  child: Text(
                    first.isEmpty ? 'Welcome back' : first,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: t.headlineMedium,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: Space.sm),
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
                    decoration: BoxDecoration(shape: BoxShape.circle, color: c.surface, boxShadow: Shadows.raised(context)),
                    child: CircleAvatar(
                      radius: 20,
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
    );
  }
}

/// The vehicle carousel: one navy stage per vehicle, swiped sideways, with
/// page dots under it when there is more than one.
class _Showroom extends StatelessWidget {
  const _Showroom({
    required this.vehicles,
    required this.controller,
    required this.page,
    required this.side,
    required this.unread,
    required this.unreadKnown,
    required this.onPage,
    required this.onOpen,
    required this.onMessages,
  });

  final List<Vehicle> vehicles;
  final PageController controller;
  final int page;
  final double side;

  /// Unread messages per vehicle id; null while loading.
  final Map<String, int>? unread;

  /// False when the counts couldn't be loaded: the reading is left out.
  final bool unreadKnown;
  final ValueChanged<int> onPage;
  final ValueChanged<Vehicle> onOpen;
  final ValueChanged<Vehicle> onMessages;

  @override
  Widget build(BuildContext context) {
    Widget stage(int i, {required bool fill}) {
      final v = vehicles[i];
      final n = unread;
      return Padding(
        padding: EdgeInsets.symmetric(horizontal: side),
        child: _VehicleStage(
          vehicle: v,
          position: i + 1,
          count: vehicles.length,
          unread: n == null ? null : '${n[v.id] ?? 0}',
          showUnread: unreadKnown,
          onOpen: () => onOpen(v),
          onMessages: () => onMessages(v),
          fill: fill,
        ),
      );
    }

    return Column(
      children: [
        Stack(
          children: [
            // The carousel is as tall as its tallest card: invisible copies
            // of the cards size it, so a long name or large text never gets
            // cut off. They don't paint, take taps or reach screen readers.
            for (var i = 0; i < vehicles.length; i++)
              Visibility(
                visible: false,
                maintainSize: true,
                maintainAnimation: true,
                maintainState: true,
                child: stage(i, fill: false),
              ),
            Positioned.fill(
              child: PageView.builder(
                controller: controller,
                itemCount: vehicles.length,
                onPageChanged: onPage,
                physics: vehicles.length > 1 ? null : const NeverScrollableScrollPhysics(),
                itemBuilder: (context, i) => stage(i, fill: true),
              ),
            ),
          ],
        ),
        if (vehicles.length > 1) ...[
          const SizedBox(height: Space.sm),
          _PageDots(count: vehicles.length, index: page),
        ],
      ],
    );
  }
}

/// One vehicle on its navy stage: the lit emblem, name, plate, QR status
/// and kind (tap to open the vehicle), then its readings on glass.
class _VehicleStage extends StatelessWidget {
  const _VehicleStage({
    required this.vehicle,
    required this.position,
    required this.count,
    required this.unread,
    required this.showUnread,
    required this.onOpen,
    required this.onMessages,
    required this.fill,
  });

  final Vehicle vehicle;
  final int position;
  final int count;

  /// This vehicle's unread messages; null while loading.
  final String? unread;
  final bool showUnread;
  final VoidCallback onOpen;
  final VoidCallback onMessages;

  /// Fill the carousel's height, readings at the bottom (on the carousel);
  /// otherwise take the natural height (the copies that size it).
  final bool fill;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final v = vehicle;
    final large = Layout.largeText(context);
    final narrow = MediaQuery.sizeOf(context).width < Layout.compactWidth;
    final raw = v.registrationNumber?.trim() ?? '';
    final plate = raw.isEmpty ? null : raw;
    final scans = v.scanCount;
    final name = Text(v.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.titleLarge?.copyWith(color: c.onNavy));
    final spoken = [
      v.name,
      if (plate != null) 'registration $plate',
      v.qrActive ? 'QR active' : 'QR off',
      if (count > 1) 'vehicle $position of $count',
    ].join(', ');

    final identity = Material(
      type: MaterialType.transparency,
      child: Semantics(
        button: true,
        label: '$spoken. Opens the vehicle.',
        excludeSemantics: true,
        child: InkWell(
          borderRadius: BorderRadius.circular(Radii.xl),
          onTap: onOpen,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Space.xs, Space.xs, Space.xs, Space.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(child: VehicleEmblem(vehicle: v, size: large ? 88 : (narrow ? 104 : 128))),
                const SizedBox(height: Space.sm),
                // The plate sits beside the name when there is room; on small
                // phones and at large text it goes under it, so the name keeps
                // its two lines.
                if (plate != null && !large && !narrow)
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(child: name),
                      const SizedBox(width: Space.sm),
                      Padding(padding: const EdgeInsets.only(top: 3), child: PlateChip(plate)),
                    ],
                  )
                else ...[
                  name,
                  if (plate != null) ...[
                    const SizedBox(height: 6),
                    Align(alignment: AlignmentDirectional.centerStart, child: PlateChip(plate)),
                  ],
                ],
                const SizedBox(height: Space.xs),
                Wrap(
                  spacing: Space.md,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    NavyQrStatus(active: v.qrActive),
                    Text(vehicleKindLabel(v), style: t.bodySmall?.copyWith(color: AppColors.navMuted)),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );

    final readings = GlassPanel(
      child: InstrumentRow(
        onNavy: true,
        // Short labels only, so three fit side by side even on a 320 dp phone.
        minCellWidth: 84,
        readings: [
          Reading(label: scans == 1 ? 'Scan' : 'Scans', value: '$scans'),
          Reading(label: 'Last scan', value: v.lastScanAt == null ? 'None yet' : timeAgo(v.lastScanAt)),
          if (showUnread)
            Reading(
              label: 'Unread',
              value: unread,
              semanticLabel: unread == null ? 'Unread: loading' : 'Unread messages: $unread. Opens messages about ${v.name}.',
              onTap: onMessages,
            ),
        ],
      ),
    );

    return NavyPanel(
      padding: const EdgeInsets.all(Space.sm),
      child: Column(
        mainAxisSize: fill ? MainAxisSize.max : MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          identity,
          if (fill) const Spacer(),
          const SizedBox(height: Space.xs),
          readings,
        ],
      ),
    );
  }
}

/// Which card is in view. Decorative (each card says "vehicle 2 of 3" to
/// screen readers); a count replaces the dots for a long garage.
class _PageDots extends StatelessWidget {
  const _PageDots({required this.count, required this.index});

  final int count;
  final int index;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    if (count > 8) {
      return ExcludeSemantics(child: Text('${index + 1} of $count', style: Theme.of(context).textTheme.bodySmall));
    }
    return ExcludeSemantics(
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          for (var i = 0; i < count; i++)
            AnimatedContainer(
              duration: Motion.of(context, Motion.fast),
              curve: Motion.enter,
              width: i == index ? 18 : 6,
              height: 6,
              margin: const EdgeInsets.symmetric(horizontal: 3),
              decoration: BoxDecoration(
                color: i == index ? c.primary : c.inputBorder,
                borderRadius: BorderRadius.circular(Radii.pill),
              ),
            ),
        ],
      ),
    );
  }
}

/// Placeholder stage while the vehicles load.
class _StageSkeleton extends StatelessWidget {
  const _StageSkeleton();

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final large = Layout.largeText(context);
    final size = large ? 88.0 : (MediaQuery.sizeOf(context).width < Layout.compactWidth ? 104.0 : 128.0);
    Widget bar(double width, double height) => Container(
          width: width,
          height: height,
          decoration: BoxDecoration(color: c.onNavy.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(Radii.sm)),
        );
    return Semantics(
      label: 'Loading your vehicles',
      excludeSemantics: true,
      child: NavyPanel(
        padding: const EdgeInsets.all(Space.sm),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(Space.xs, Space.xs, Space.xs, Space.sm),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Center(
                    child: SizedBox.square(
                      dimension: size,
                      child: Center(
                        child: Container(
                          width: size * 0.56,
                          height: size * 0.56,
                          decoration: BoxDecoration(shape: BoxShape.circle, color: c.onNavy.withValues(alpha: 0.08)),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: Space.sm),
                  bar(180, 20),
                  const SizedBox(height: Space.xs),
                  bar(96, 14),
                ],
              ),
            ),
            const SizedBox(height: Space.xs),
            const GlassPanel(
              child: InstrumentRow(
                onNavy: true,
                minCellWidth: 84,
                readings: [
                  Reading(label: 'Scans', value: null),
                  Reading(label: 'Last scan', value: null),
                  Reading(label: 'Unread', value: null),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// No vehicle yet: an empty stage that says what to do.
class _EmptyStage extends StatelessWidget {
  const _EmptyStage({required this.onAdd});

  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    return NavyPanel(
      child: Column(
        children: [
          VehicleEmblem(icon: Icons.directions_car_outlined, size: Layout.largeText(context) ? 88 : 112),
          const SizedBox(height: Space.md),
          Semantics(
            header: true,
            child: Text('Add your first vehicle', textAlign: TextAlign.center, style: t.titleLarge?.copyWith(color: c.onNavy)),
          ),
          const SizedBox(height: Space.xs),
          Text(
            'Its private QR sticker lets people reach you without seeing your number.',
            textAlign: TextAlign.center,
            style: t.bodyMedium?.copyWith(color: AppColors.navMuted),
          ),
          const SizedBox(height: Space.lg),
          AppButton(label: 'Add vehicle', icon: Icons.add_rounded, onPressed: onAdd),
        ],
      ),
    );
  }
}

/// Round quick controls under the carousel. QR code, Stickers and Messages
/// act on the vehicle in view; Add adds another.
class _QuickControls extends StatelessWidget {
  const _QuickControls({required this.vehicle, required this.onOpen});

  /// The vehicle in view; null while loading (its controls are disabled).
  final Vehicle? vehicle;
  final ValueChanged<String> onOpen;

  @override
  Widget build(BuildContext context) {
    final v = vehicle;
    // Like the tab bar, the labels stop growing at 130% text so all four
    // fit; screen readers get the full labels.
    return MediaQuery.withClampedTextScaling(
      maxScaleFactor: 1.3,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _Control(
            icon: Icons.qr_code_2_rounded,
            label: 'QR code',
            semanticLabel: v == null ? 'QR code' : 'QR code for ${v.name}',
            onTap: v == null ? null : () => onOpen('/vehicles/${v.id}/qr'),
          ),
          _Control(
            icon: Icons.sell_outlined,
            label: 'Stickers',
            semanticLabel: v == null ? 'Stickers' : 'Stickers for ${v.name}',
            onTap: v == null ? null : () => onOpen('/stickers/${v.id}'),
          ),
          _Control(
            icon: Icons.chat_bubble_outline_rounded,
            label: 'Messages',
            semanticLabel: v == null ? 'Messages' : 'Messages about ${v.name}',
            onTap: v == null ? null : () => context.go('/messages?vehicle=${v.id}'),
          ),
          _Control(
            icon: Icons.add_rounded,
            label: 'Add',
            semanticLabel: 'Add vehicle',
            onTap: () => onOpen('/vehicles/new'),
          ),
        ],
      ),
    );
  }
}

class _Control extends StatelessWidget {
  const _Control({required this.icon, required this.label, required this.semanticLabel, required this.onTap});

  final IconData icon;
  final String label;
  final String semanticLabel;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final enabled = onTap != null;
    return Expanded(
      child: Semantics(
        button: true,
        enabled: enabled,
        label: semanticLabel,
        excludeSemantics: true,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(Radii.lg),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 2, vertical: Space.xxs),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 56,
                  height: 56,
                  decoration: BoxDecoration(
                    color: c.surface,
                    shape: BoxShape.circle,
                    border: Border.all(color: c.border),
                    boxShadow: Shadows.raised(context),
                  ),
                  child: Icon(icon, size: 24, color: enabled ? c.primaryInk : c.muted),
                ),
                const SizedBox(height: 6),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(label, maxLines: 1, style: t.labelMedium?.copyWith(color: enabled ? c.ink : c.muted)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The newest unread message, with a Reply button that opens its thread.
/// Cyan edge and ping: something is waiting.
class _NewMessageCard extends StatelessWidget {
  const _NewMessageCard({required this.unread, required this.conversation, required this.onReply, required this.onOpenAll});

  final int unread;

  /// The newest unread conversation, or null when it isn't among the
  /// recent ones the summary sends (then the card opens Messages).
  final ConversationSummary? conversation;
  final ValueChanged<String> onReply;
  final VoidCallback onOpenAll;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final conv = conversation;
    final large = Layout.largeText(context);
    final body = conv?.lastMessageBody?.trim() ?? '';
    final when = conv?.lastMessageAt == null ? '' : timeAgo(conv!.lastMessageAt);
    final button = AppButton(
      label: conv == null ? 'Open messages' : 'Reply',
      semanticLabel: conv == null ? null : 'Reply: ${conv.reasonLabel}, ${conv.vehicleName}',
      icon: conv == null ? Icons.chat_bubble_outline_rounded : Icons.reply_rounded,
      compact: true,
      expand: large,
      onPressed: conv == null ? onOpenAll : () => onReply(conv.id),
    );

    return Semantics(
      container: true,
      child: Container(
        padding: const EdgeInsets.all(Space.md),
        decoration: BoxDecoration(
          color: c.surface,
          borderRadius: BorderRadius.circular(Radii.lg),
          border: Border.all(color: c.cyan, width: 1.5),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                PingDot(count: unread, size: 8),
                const SizedBox(width: Space.xs),
                Expanded(
                  child: Text(
                    unread == 1 ? 'New message' : '$unread new messages',
                    style: t.labelLarge?.copyWith(color: c.comm),
                  ),
                ),
                if (when.isNotEmpty) ...[
                  const SizedBox(width: Space.xs),
                  Text(when, style: t.bodySmall),
                ],
              ],
            ),
            const SizedBox(height: Space.xs),
            if (conv == null)
              Text('Open Messages to read and reply.', style: t.bodyMedium)
            else ...[
              Text(conv.reasonLabel, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.titleMedium),
              if (body.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(body, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.bodyMedium),
              ],
            ],
            const SizedBox(height: Space.sm),
            if (large) ...[
              if (conv != null) ...[
                Text(conv.vehicleName, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.bodySmall),
                const SizedBox(height: Space.xs),
              ],
              button,
            ] else
              Row(
                children: [
                  Expanded(
                    child: conv == null
                        ? const SizedBox.shrink()
                        : Text(conv.vehicleName, maxLines: 1, overflow: TextOverflow.ellipsis, style: t.bodySmall),
                  ),
                  const SizedBox(width: Space.sm),
                  button,
                ],
              ),
          ],
        ),
      ),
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
/// done (with no vehicle yet, the empty stage above has the Add button).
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
