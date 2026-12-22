import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../theme.dart';

/// Small, purpose-built motion pieces. Every one of them:
/// - uses the [Motion] tokens (short, ease-out on enter),
/// - renders its final state at once when the OS asks for reduced motion,
/// - never blocks input (content is laid out and tappable from frame one).
/// Never wrap a scannable QR in any of these.

bool _reduced(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) == true;

/// Fades a child in while it rises [offset] px, once, when it is first
/// built. [index] staggers list items: item i waits i × [Motion.staggerStep];
/// items past [Motion.maxStagger] don't wait. Set [animate] to false for
/// items that were already on screen (e.g. after a refresh), so only new
/// content moves. One controller, no timers: the delay is an [Interval].
class EnterMotion extends StatefulWidget {
  const EnterMotion({
    super.key,
    required this.child,
    this.index = 0,
    this.animate = true,
    this.offset = 8,
    this.duration = Motion.medium,
  });

  final Widget child;
  final int index;
  final bool animate;
  final double offset;
  final Duration duration;

  @override
  State<EnterMotion> createState() => _EnterMotionState();
}

class _EnterMotionState extends State<EnterMotion> with SingleTickerProviderStateMixin {
  AnimationController? _controller;
  Animation<double>? _t;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Decided once, on the first build only: rebuilds and later widget
    // changes never restart the entrance.
    if (_controller != null || !widget.animate || _reduced(context)) return;
    final steps = widget.index.clamp(0, Motion.maxStagger);
    final delay = Motion.staggerStep * steps;
    final total = delay + widget.duration;
    final controller = AnimationController(vsync: this, duration: total);
    _controller = controller;
    _t = CurvedAnimation(
      parent: controller,
      curve: Interval(delay.inMicroseconds / total.inMicroseconds, 1, curve: Motion.enter),
    );
    controller.forward();
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = _t;
    if (t == null) return widget.child;
    return AnimatedBuilder(
      animation: t,
      child: widget.child,
      builder: (context, child) => Opacity(
        opacity: t.value,
        child: Transform.translate(offset: Offset(0, widget.offset * (1 - t.value)), child: child),
      ),
    );
  }
}

/// Pops its child (scale 1 → 1.2 → 1) whenever [value] goes up, e.g. an
/// unread badge getting a new message. Decreases and first build are still.
class PopOnIncrease extends StatefulWidget {
  const PopOnIncrease({super.key, required this.value, required this.child});

  final int value;
  final Widget child;

  @override
  State<PopOnIncrease> createState() => _PopOnIncreaseState();
}

class _PopOnIncreaseState extends State<PopOnIncrease> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(vsync: this, duration: Motion.slow);
  late final Animation<double> _scale = TweenSequence<double>([
    TweenSequenceItem(tween: Tween<double>(begin: 1, end: 1.2).chain(CurveTween(curve: Motion.enter)), weight: 40),
    TweenSequenceItem(tween: Tween<double>(begin: 1.2, end: 1).chain(CurveTween(curve: Curves.easeInOutCubic)), weight: 60),
  ]).animate(_controller);

  @override
  void didUpdateWidget(PopOnIncrease old) {
    super.didUpdateWidget(old);
    if (widget.value > old.value && !_reduced(context)) _controller.forward(from: 0);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ScaleTransition(scale: _scale, child: widget.child);
}

/// Washes a soft [color] over its child that fades out over ~1 s, each time
/// [trigger] changes to a new non-null value (and on first build if it
/// starts non-null). Used to point at a conversation that just arrived.
class FlashHighlight extends StatefulWidget {
  const FlashHighlight({super.key, required this.trigger, required this.child, this.radius = Radii.lg, this.color});

  final Object? trigger;
  final Widget child;
  final double radius;

  /// Defaults to the "ping" communication color.
  final Color? color;

  static const duration = Duration(milliseconds: 1100);

  @override
  State<FlashHighlight> createState() => _FlashHighlightState();
}

class _FlashHighlightState extends State<FlashHighlight> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(vsync: this, duration: FlashHighlight.duration, value: 1);
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (widget.trigger != null) _play();
  }

  @override
  void didUpdateWidget(FlashHighlight old) {
    super.didUpdateWidget(old);
    if (widget.trigger != null && widget.trigger != old.trigger) _play();
  }

  void _play() {
    if (_reduced(context)) return;
    _controller.forward(from: 0);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? AppColors.of(context).comm;
    return AnimatedBuilder(
      animation: _controller,
      child: widget.child,
      builder: (context, child) {
        final a = 1 - Curves.easeInCubic.transform(_controller.value);
        if (a <= 0) return child!;
        return DecoratedBox(
          position: DecorationPosition.foreground,
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.14 * a),
            borderRadius: BorderRadius.circular(widget.radius),
          ),
          child: child,
        );
      },
    );
  }
}

/// Tactile feedback at the few moments that deserve it. The OS decides
/// whether haptics are on; failures (no vibrator, tests) are ignored.
abstract final class Haptics {
  /// Picking an option (sticker design, filter).
  static void selection() => HapticFeedback.selectionClick().ignore();

  /// A message left the device.
  static void sent() => HapticFeedback.lightImpact().ignore();

  /// Confirming something destructive.
  static void destructive() => HapticFeedback.mediumImpact().ignore();
}
