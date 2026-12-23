import 'dart:math' as math;
import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import '../theme.dart';
import 'motion.dart';

class NavDestinationSpec {
  const NavDestinationSpec(this.path, this.icon, this.selectedIcon, this.label);
  final String path;
  final IconData icon;
  final IconData selectedIcon;
  final String label;
}

/// Four-tab owner navigation — Home, Messages, Vehicles, Profile — as a
/// floating navy-glass dock: inset from the screen edges, rounded, and
/// frosted, so the page scrolls softly underneath it (HomeShell extends its
/// body behind the dock; tab screens add [MediaQuery] bottom padding, see
/// [Layout.page]). Outlined icons when inactive, filled on an electric-blue
/// glass pill when active; Messages carries the cyan unread count. On wide
/// screens the dock stays phone-width, centred.
class PrimaryBottomNavigation extends StatelessWidget {
  const PrimaryBottomNavigation({
    super.key,
    required this.selectedIndex,
    required this.onSelected,
    this.unreadCount = 0,
  });

  static const destinations = [
    NavDestinationSpec('/home', Icons.home_outlined, Icons.home_rounded, 'Home'),
    NavDestinationSpec('/messages', Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded, 'Messages'),
    NavDestinationSpec('/vehicles', Icons.directions_car_outlined, Icons.directions_car_rounded, 'Vehicles'),
    NavDestinationSpec('/profile', Icons.person_outline_rounded, Icons.person_rounded, 'Profile'),
  ];

  /// Gap between the dock and the screen edges.
  static const margin = 12.0;
  static const maxWidth = 520.0;

  final int selectedIndex;
  final ValueChanged<int> onSelected;
  final int unreadCount;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final radius = BorderRadius.circular(Radii.xl);
    // Sits above the system gesture bar (or a 12 px margin without one).
    final bottom = math.max(margin, MediaQuery.paddingOf(context).bottom + 4);
    // The page fades out under the dock instead of showing through the gap
    // below it.
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          stops: const [0, 0.6, 1],
          colors: [c.background.withValues(alpha: 0), c.background.withValues(alpha: 0.85), c.background],
        ),
      ),
      child: Padding(
        padding: EdgeInsets.fromLTRB(margin, 0, margin, bottom),
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: maxWidth),
            child: DecoratedBox(
              decoration: BoxDecoration(borderRadius: radius, boxShadow: Shadows.navy),
              child: ClipRRect(
                borderRadius: radius,
                child: BackdropFilter(
                  filter: ImageFilter.blur(sigmaX: 20, sigmaY: 20),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: c.navy.withValues(alpha: 0.9),
                      borderRadius: radius,
                      border: Border.all(color: Glass.edge),
                    ),
                    // The dock handles the safe area itself (margin above).
                    child: MediaQuery.removePadding(
                      context: context,
                      removeBottom: true,
                      child: NavigationBar(
                        selectedIndex: selectedIndex,
                        onDestinationSelected: onSelected,
                        animationDuration: Motion.of(context, Motion.medium),
                        destinations: [
                          for (final d in destinations)
                            NavigationDestination(
                              tooltip: '',
                              icon: _withBadge(d, Icon(d.icon), c),
                              selectedIcon: _withBadge(d, Icon(d.selectedIcon), c),
                              label: d.label,
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _withBadge(NavDestinationSpec d, Widget icon, AppColors c) {
    if (d.path != '/messages') return icon;
    // Always in the tree (label hidden at 0) so a new message can pop it.
    return PopOnIncrease(
      value: unreadCount,
      child: Badge(
        isLabelVisible: unreadCount > 0,
        label: Text(unreadCount > 99 ? '99+' : '$unreadCount'),
        backgroundColor: c.cyan,
        textColor: c.onCyan,
        child: icon,
      ),
    );
  }
}
