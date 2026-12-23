import 'package:flutter/material.dart';
import '../theme.dart';

/// One reading on an [InstrumentRow]: a short value over its label.
class Reading {
  const Reading({required this.label, required this.value, this.onTap, this.semanticLabel});

  final String label;

  /// Null while loading: a placeholder bar of the same height.
  final String? value;
  final VoidCallback? onTap;

  /// Defaults to "label: value".
  final String? semanticLabel;
}

/// A dashboard strip of readings, like the dials on an instrument cluster:
/// equal cells split by hairlines, values in tabular figures so they line
/// up. On navy ([onNavy]) it reads white on glass; on a page, ink on an
/// inset panel. When the cells would be too narrow for the user's text size
/// (a small phone, large text), the readings stack as label–value rows
/// instead of truncating.
class InstrumentRow extends StatelessWidget {
  const InstrumentRow({super.key, required this.readings, this.onNavy = false, this.minCellWidth = 96});

  final List<Reading> readings;
  final bool onNavy;

  /// Narrowest cell (at 100% text) before the readings stack. The default
  /// fits a value like "3h ago" or a label like "Conversations"; rows with
  /// only short labels ("Scans", "Unread") can go lower.
  final double minCellWidth;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final divider = onNavy ? Glass.divider : c.border;
    final scale = MediaQuery.textScalerOf(context).scale(14) / 14;
    return Material(
      type: MaterialType.transparency,
      child: LayoutBuilder(
        builder: (context, box) {
          // Room for the value and the label, at this text size.
          final stacked = box.maxWidth / readings.length < minCellWidth * scale;
          if (stacked) {
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (var i = 0; i < readings.length; i++) ...[
                  if (i > 0) Divider(height: 1, thickness: 1, color: divider),
                  _StackedReading(readings[i], onNavy: onNavy),
                ],
              ],
            );
          }
          return IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (var i = 0; i < readings.length; i++) ...[
                  if (i > 0) VerticalDivider(width: 1, thickness: 1, color: divider),
                  Expanded(child: _Cell(readings[i], onNavy: onNavy)),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}

TextStyle? _valueStyle(BuildContext context, bool onNavy, double size) {
  final c = AppColors.of(context);
  return Theme.of(context).textTheme.titleLarge?.copyWith(
        fontSize: size,
        fontWeight: FontWeight.w700,
        height: 1.15,
        letterSpacing: -0.3,
        color: onNavy ? c.onNavy : c.ink,
        fontFeatures: const [FontFeature.tabularFigures()],
      );
}

Widget _placeholder(BuildContext context, bool onNavy) {
  final c = AppColors.of(context);
  return Container(
    width: 30,
    height: 18,
    margin: const EdgeInsets.symmetric(vertical: 2),
    decoration: BoxDecoration(
      color: onNavy ? c.onNavy.withValues(alpha: 0.14) : c.skeleton,
      borderRadius: BorderRadius.circular(Radii.sm),
    ),
  );
}

class _Cell extends StatelessWidget {
  const _Cell(this.reading, {required this.onNavy});

  final Reading reading;
  final bool onNavy;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final r = reading;
    return Semantics(
      button: r.onTap != null,
      label: r.semanticLabel ?? (r.value == null ? '${r.label}: loading' : '${r.label}: ${r.value}'),
      excludeSemantics: true,
      child: InkWell(
        onTap: r.onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: kMinTouch + 8),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Space.sm, Space.sm, Space.xs, Space.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (r.value == null)
                  _placeholder(context, onNavy)
                else
                  // Short readings ("14", "3h ago"); a long one ("None yet" in
                  // a narrow cell) shrinks to fit rather than being cut off.
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: AlignmentDirectional.centerStart,
                    child: Text(r.value!, maxLines: 1, softWrap: false, style: _valueStyle(context, onNavy, 20)),
                  ),
                const SizedBox(height: 2),
                Text(
                  r.label,
                  maxLines: 2,
                  style: t.bodySmall?.copyWith(color: onNavy ? AppColors.navMuted : c.slate),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _StackedReading extends StatelessWidget {
  const _StackedReading(this.reading, {required this.onNavy});

  final Reading reading;
  final bool onNavy;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final r = reading;
    return Semantics(
      button: r.onTap != null,
      label: r.semanticLabel ?? (r.value == null ? '${r.label}: loading' : '${r.label}: ${r.value}'),
      excludeSemantics: true,
      child: InkWell(
        onTap: r.onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: kMinTouch),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: Space.md, vertical: Space.xs),
            child: Row(
              children: [
                Expanded(child: Text(r.label, style: t.bodyMedium?.copyWith(color: onNavy ? AppColors.navMuted : c.slate))),
                const SizedBox(width: Space.sm),
                if (r.value == null) _placeholder(context, onNavy) else Text(r.value!, style: _valueStyle(context, onNavy, 17)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
