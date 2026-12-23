import 'package:flutter/material.dart';
import '../splash/splash_painters.dart' show PingRipplePainter;
import '../theme.dart';

/// A premium navy section — the overview headers (Home, Profile, sign-in).
/// Deep-navy gradient lit by a soft electric-blue glow at the top right and
/// a faint cyan one at the bottom left, so the glass panels on it have light
/// to catch. Text on it uses [AppColors.onNavy]; navy is the same in both
/// themes (in dark mode a hairline edge keeps it apart from the page).
class NavyPanel extends StatelessWidget {
  const NavyPanel({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(Space.lg),
    this.borderRadius = const BorderRadius.all(Radius.circular(Radii.xxl)),
    this.shadow = true,
    this.edge = true,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final BorderRadius borderRadius;

  /// A soft navy shadow under the section (light theme only).
  final bool shadow;

  /// The dark-theme hairline edge. Off for a navy band inside a card, whose
  /// own border already frames it.
  final bool edge;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      decoration: BoxDecoration(borderRadius: borderRadius, boxShadow: shadow && !dark ? Shadows.navy : null),
      foregroundDecoration: dark && edge ? BoxDecoration(borderRadius: borderRadius, border: Border.all(color: Glass.divider)) : null,
      child: ClipRRect(
        borderRadius: borderRadius,
        child: DecoratedBox(
          decoration: BoxDecoration(gradient: c.navyGradient),
          child: Stack(
            children: [
              Positioned.fill(child: IgnorePointer(child: _Glows(c))),
              Padding(padding: padding, child: child),
            ],
          ),
        ),
      ),
    );
  }
}

/// Decorative light on a navy section — never content.
class _Glows extends StatelessWidget {
  const _Glows(this.c);

  final AppColors c;

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        DecoratedBox(
          decoration: BoxDecoration(
            gradient: RadialGradient(
              center: const Alignment(1.0, -1.0),
              radius: 1.15,
              colors: [c.primary.withValues(alpha: 0.42), c.primary.withValues(alpha: 0)],
            ),
          ),
        ),
        DecoratedBox(
          decoration: BoxDecoration(
            gradient: RadialGradient(
              center: const Alignment(-1.0, 1.1),
              radius: 0.95,
              colors: [c.cyan.withValues(alpha: 0.16), c.cyan.withValues(alpha: 0)],
            ),
          ),
        ),
      ],
    );
  }
}

/// Frosted glass on a [NavyPanel]: a faint white sheen (brighter at the
/// top, like light on a windscreen) and a hairline edge. The panel behind
/// is a smooth gradient, so a backdrop blur would add cost but no visible
/// frosting; the tab dock, which floats over real content, blurs for real.
class GlassPanel extends StatelessWidget {
  const GlassPanel({super.key, required this.child, this.padding = EdgeInsets.zero, this.radius = Radii.lg});

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final r = BorderRadius.circular(radius);
    return Container(
      decoration: BoxDecoration(
        borderRadius: r,
        border: Border.all(color: Glass.edge),
        gradient: const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0x1FFFFFFF), Glass.fill],
        ),
      ),
      padding: padding,
      child: child,
    );
  }
}

/// An icon on a tinted rounded square — list rows, empty and error states,
/// dialogs. Soft blue unless a tone is given. Decorative: hidden from
/// screen readers (the text next to it says what it means).
class IconBadge extends StatelessWidget {
  const IconBadge(this.icon, {super.key, this.color, this.background, this.size = 40});

  final IconData icon;
  final Color? color;
  final Color? background;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: background ?? c.primarySoft, borderRadius: BorderRadius.circular(size * 0.3)),
        child: Icon(icon, size: size * 0.5, color: color ?? c.primaryInk),
      ),
    );
  }
}

/// The ping: a cyan dot that sends out a ripple — once when it first shows
/// a non-zero [count], and again whenever [count] goes up (a new message).
/// It never loops, and it is still when the OS asks for reduced motion.
class PingDot extends StatefulWidget {
  const PingDot({super.key, required this.count, this.size = 10, this.color});

  final int count;
  final double size;

  /// Defaults to [AppColors.cyan].
  final Color? color;

  @override
  State<PingDot> createState() => _PingDotState();
}

class _PingDotState extends State<PingDot> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(vsync: this, duration: Motion.ping);
  bool _started = false;

  bool get _reduced => MediaQuery.maybeDisableAnimationsOf(context) == true;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (widget.count > 0 && !_reduced) _controller.forward(from: 0);
  }

  @override
  void didUpdateWidget(PingDot old) {
    super.didUpdateWidget(old);
    if (widget.count > old.count && !_reduced) _controller.forward(from: 0);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? AppColors.of(context).cyan;
    return ExcludeSemantics(
      child: SizedBox.square(
        dimension: widget.size,
        child: CustomPaint(
          // The ripple may grow past the dot; nothing clips it but the section.
          painter: _RipplePainter(_controller, color, widget.size),
          child: DecoratedBox(decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
        ),
      ),
    );
  }
}

class _RipplePainter extends CustomPainter {
  _RipplePainter(this.animation, this.color, this.size) : super(repaint: animation);

  final Animation<double> animation;
  final Color color;
  final double size;

  @override
  void paint(Canvas canvas, Size s) {
    final t = animation.value;
    if (t <= 0 || t >= 1) return;
    PingRipplePainter(progress: t, color: color, baseRadius: size).paint(canvas, s);
  }

  @override
  bool shouldRepaint(_RipplePainter old) => old.color != color || old.size != size;
}
