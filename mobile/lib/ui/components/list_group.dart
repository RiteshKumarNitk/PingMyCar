import 'package:flutter/material.dart';
import '../theme.dart';
import 'app_card.dart';
import 'surfaces.dart';

/// Rows grouped on one card — settings, links, vehicle shortcuts — split by
/// hairlines that start past the icons.
class ListGroup extends StatelessWidget {
  const ListGroup({super.key, required this.children, this.borderColor});

  final List<Widget> children;
  final Color? borderColor;

  /// Divider inset: row padding + icon badge + gap.
  static const indent = Space.md + 36 + Space.md;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      padding: EdgeInsets.zero,
      borderColor: borderColor,
      child: Column(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const Divider(indent: indent, height: 1),
            children[i],
          ],
        ],
      ),
    );
  }
}

/// A navigation or settings row: icon badge, title, optional subtitle and a
/// chevron (or [trailing]). At least 56 px tall and it grows with the user's
/// text size — titles wrap instead of truncating.
class ListRow extends StatelessWidget {
  const ListRow({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.onTap,
    this.trailing,
    this.danger = false,
    this.iconColor,
    this.iconBackground,
    this.subtitleMaxLines,
    this.semanticLabel,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final VoidCallback? onTap;

  /// Replaces the chevron (e.g. a spinner or an "open in new" icon).
  final Widget? trailing;

  /// Destructive entry (delete, regenerate): red title and icon.
  final bool danger;
  final Color? iconColor;
  final Color? iconBackground;

  /// For one-line subtitles such as links; null lets them wrap.
  final int? subtitleMaxLines;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final Widget? end = trailing ?? (onTap != null ? Icon(Icons.chevron_right_rounded, color: c.muted) : null);
    return Semantics(
      button: onTap != null,
      label: semanticLabel,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Space.md, Space.sm, Space.sm, Space.sm),
            child: Row(
              children: [
                IconBadge(
                  icon,
                  size: 36,
                  color: danger ? c.danger : (iconColor ?? c.primaryInk),
                  background: danger ? c.dangerSoft : (iconBackground ?? c.primarySoft),
                ),
                const SizedBox(width: Space.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(title, style: t.titleSmall?.copyWith(fontSize: 15, color: danger ? c.danger : c.ink)),
                      if (subtitle != null && subtitle!.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          subtitle!,
                          maxLines: subtitleMaxLines,
                          overflow: subtitleMaxLines == null ? null : TextOverflow.ellipsis,
                          style: t.bodySmall?.copyWith(color: c.slate, fontSize: 13),
                        ),
                      ],
                    ],
                  ),
                ),
                if (end != null) ...[const SizedBox(width: Space.xs), end],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
