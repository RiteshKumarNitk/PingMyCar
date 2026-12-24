import 'package:flutter/material.dart';
import '../theme.dart';

enum BannerTone { info, success, warning, danger }

/// An inline notice on a page: icon, optional title and a sentence or two,
/// tinted by tone (paused QR, a failed save, print instructions). Errors are
/// announced to screen readers when they appear.
class InfoBanner extends StatelessWidget {
  const InfoBanner(this.message, {super.key, this.tone = BannerTone.info, this.icon, this.title, this.action});

  final String message;
  final BannerTone tone;
  final IconData? icon;
  final String? title;

  /// Optional button under the text (e.g. "Turn on notifications").
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final (Color fg, Color bg, IconData fallback) = switch (tone) {
      BannerTone.info => (c.primaryInk, c.primarySoft, Icons.info_outline_rounded),
      BannerTone.success => (c.success, c.successSoft, Icons.check_circle_outline_rounded),
      BannerTone.warning => (c.warning, c.warningSoft, Icons.pause_circle_outline_rounded),
      BannerTone.danger => (c.danger, c.dangerSoft, Icons.error_outline_rounded),
    };
    // Info text stays ink for easy reading; the other tones carry their
    // colour in the text too (all AA on their tint).
    final textColor = tone == BannerTone.info ? c.ink : fg;
    return Semantics(
      container: true,
      liveRegion: tone == BannerTone.danger,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(Space.sm),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(Radii.md + 2)),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 1),
              child: Icon(icon ?? fallback, size: 18, color: fg),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (title != null) ...[
                    Text(title!, style: t.titleSmall?.copyWith(color: fg)),
                    const SizedBox(height: 2),
                  ],
                  Text(message, style: t.bodyMedium?.copyWith(color: textColor, fontSize: 13.5, height: 1.4)),
                  if (action != null) ...[
                    const SizedBox(height: Space.sm),
                    action!,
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
