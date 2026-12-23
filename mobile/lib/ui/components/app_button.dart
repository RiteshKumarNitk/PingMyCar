import 'package:flutter/material.dart';
import '../theme.dart';

/// primary: filled electric blue — the one main action on a screen.
/// tonal: soft blue fill — a second, still-positive action next to it.
/// secondary: white with a hairline — neutral actions.
/// success / danger: filled green / red. ghost: text only.
enum AppButtonVariant { primary, tonal, secondary, success, danger, ghost }

/// The one button. Consistent height/radius per variant (52 px, or 48 px
/// compact — never below the 48 px touch target); `loading` swaps the icon
/// for a spinner and disables the button, so a mutation can never be
/// submitted twice. `done` briefly shows a ✓ after an action succeeded. The
/// icon ↔ spinner ↔ ✓ swap is a short fade + scale (none for reduced motion).
class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.variant = AppButtonVariant.primary,
    this.loading = false,
    this.expand = true,
    this.compact = false,
    this.semanticLabel,
    this.done = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final AppButtonVariant variant;
  final bool loading;

  /// Full width (default) or intrinsic width.
  final bool expand;

  /// 48px instead of 52px — for secondary rows of actions.
  final bool compact;
  final String? semanticLabel;

  /// Shows a ✓ in place of the icon (the caller resets it after a moment).
  final bool done;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final enabled = onPressed != null && !loading;
    final size = Size(expand ? double.infinity : 64, compact ? kMinTouch : 52);
    // Compact buttons sit in pairs; tighter side padding keeps labels whole at 360px.
    final padding = compact ? const EdgeInsets.symmetric(horizontal: 14) : null;

    final Color spinnerColor = switch (variant) {
      AppButtonVariant.primary => c.onPrimary,
      AppButtonVariant.success || AppButtonVariant.danger => Colors.white,
      _ => c.primaryInk,
    };

    final Widget current = loading
        ? SizedBox(
            key: const ValueKey('loading'),
            width: 18,
            height: 18,
            child: CircularProgressIndicator(strokeWidth: 2, color: spinnerColor),
          )
        : done
            ? const Icon(Icons.check_rounded, key: ValueKey('done'), size: 20)
            : (icon != null ? Icon(icon, key: const ValueKey('icon'), size: 20) : const SizedBox.shrink());
    final hasLeading = loading || done || icon != null;
    final Widget leading = SizedBox.square(
      dimension: 20,
      child: AnimatedSwitcher(
        duration: Motion.of(context, Motion.fast),
        switchInCurve: Motion.enter,
        switchOutCurve: Motion.exit,
        transitionBuilder: (child, a) => FadeTransition(
          opacity: a,
          child: ScaleTransition(scale: Tween<double>(begin: 0.6, end: 1).animate(a), child: child),
        ),
        child: Center(key: current.key, child: current),
      ),
    );

    final child = Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (hasLeading) ...[leading, const SizedBox(width: 10)],
        Flexible(child: Text(label, overflow: TextOverflow.ellipsis, maxLines: 1)),
      ],
    );

    final action = enabled ? onPressed : null;
    final Widget button = switch (variant) {
      AppButtonVariant.primary => FilledButton(
          onPressed: action,
          style: FilledButton.styleFrom(minimumSize: size, padding: padding),
          child: child,
        ),
      AppButtonVariant.tonal => FilledButton(
          onPressed: action,
          style: FilledButton.styleFrom(
            minimumSize: size,
            padding: padding,
            backgroundColor: c.primarySoft,
            foregroundColor: c.primaryInk,
            disabledBackgroundColor: c.surface2,
            disabledForegroundColor: c.muted,
          ),
          child: child,
        ),
      AppButtonVariant.success => FilledButton(
          onPressed: action,
          style: FilledButton.styleFrom(minimumSize: size, padding: padding, backgroundColor: c.success),
          child: child,
        ),
      AppButtonVariant.danger => FilledButton(
          onPressed: action,
          style: FilledButton.styleFrom(minimumSize: size, padding: padding, backgroundColor: c.danger),
          child: child,
        ),
      AppButtonVariant.secondary => OutlinedButton(
          onPressed: action,
          style: OutlinedButton.styleFrom(minimumSize: size, padding: padding),
          child: child,
        ),
      AppButtonVariant.ghost => TextButton(
          onPressed: action,
          style: TextButton.styleFrom(minimumSize: size, padding: padding, foregroundColor: c.slate),
          child: child,
        ),
    };

    return Semantics(
      button: true,
      enabled: enabled,
      label: semanticLabel,
      // While loading, announce it instead of the stale label.
      value: loading ? 'In progress' : null,
      child: button,
    );
  }
}
