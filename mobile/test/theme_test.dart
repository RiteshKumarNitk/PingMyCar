import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/ui/components/components.dart';

/// WCAG contrast ratio of two opaque colours.
double contrast(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  final hi = la > lb ? la : lb;
  final lo = la > lb ? lb : la;
  return (hi + 0.05) / (lo + 0.05);
}

void main() {
  group('colours match the website and stay readable', () {
    test('brand blue, teal and warning are the website values', () {
      expect(AppColors.light.primary, const Color(0xFF2563EB));
      expect(AppColors.dark.primary, const Color(0xFF2563EB));
      expect(AppColors.light.comm, const Color(0xFF007980));
      expect(AppColors.dark.comm, const Color(0xFF5ECBCB));
      expect(AppColors.light.warning, const Color(0xFF985B0B));
    });

    for (final (name, c) in [('light', AppColors.light), ('dark', AppColors.dark)]) {
      test('$name: text pairs meet WCAG AA (4.5:1)', () {
        final pairs = {
          'ink on background': (c.ink, c.background),
          'ink on surface': (c.ink, c.surface),
          'slate on surface': (c.slate, c.surface),
          'muted on surface': (c.muted, c.surface),
          'primaryInk on surface': (c.primaryInk, c.surface),
          'onPrimary on primary': (c.onPrimary, c.primary),
          'onComm on comm (unread counts)': (c.onComm, c.comm),
          'comm on commSoft': (c.comm, c.commSoft),
          'success on successSoft': (c.success, c.successSoft),
          'warning on warningSoft': (c.warning, c.warningSoft),
          'danger on dangerSoft': (c.danger, c.dangerSoft),
          'primaryInk on primarySoft (tonal buttons)': (c.primaryInk, c.primarySoft),
          'slate on surface2 (reading labels)': (c.slate, c.surface2),
          'ink on surface2 (reading values)': (c.ink, c.surface2),
          'onCyan on cyan (unread badges)': (c.onCyan, c.cyan),
          'onNavy on navy (navy sections)': (c.onNavy, c.navy),
          'navMuted on navy (secondary text on navy)': (AppColors.navMuted, c.navy),
          'cyan on navy (pills on navy)': (c.cyan, c.navy),
        };
        for (final MapEntry(key: label, value: (fg, bg)) in pairs.entries) {
          expect(contrast(fg, bg), greaterThanOrEqualTo(4.5), reason: '$name $label is ${contrast(fg, bg).toStringAsFixed(2)}:1');
        }
      });
    }

    test('the redesign palette is exact', () {
      final c = AppColors.light;
      expect(c.navy, const Color(0xFF0B1730));
      expect(c.primary, const Color(0xFF2563EB));
      expect(c.cyan, const Color(0xFF20C5C5));
      expect(c.background, const Color(0xFFF4F7FB));
      expect(c.surface, const Color(0xFFFFFFFF));
      expect(c.ink, const Color(0xFF172033));
      // Navy sections and the cyan accent are the same in dark mode.
      expect(AppColors.dark.navy, c.navy);
      expect(AppColors.dark.cyan, c.cyan);
    });

    test('cyan is a fill, never text on a light surface', () {
      // 2.1:1 on white: badges and dots only, with navy text on them.
      expect(contrast(AppColors.light.cyan, AppColors.light.surface), lessThan(3));
      expect(contrast(AppColors.light.onCyan, AppColors.light.cyan), greaterThanOrEqualTo(4.5));
    });

    test('the tab dock (navy glass) keeps labels and the cyan badge readable', () {
      for (final page in [AppColors.light.background, AppColors.dark.background]) {
        // Worst case: 90% navy over the page behind it.
        final dock = Color.alphaBlend(AppColors.light.navy.withValues(alpha: 0.9), page);
        expect(contrast(AppColors.navMuted, dock), greaterThanOrEqualTo(4.5));
        expect(contrast(Colors.white, dock), greaterThanOrEqualTo(4.5));
        // The badge as a graphic against the dock (WCAG 1.4.11: 3:1).
        expect(contrast(AppColors.light.cyan, dock), greaterThanOrEqualTo(3));
      }
    });
  });

  test('Inter is the typeface in both themes', () {
    for (final theme in [AppTheme.light(), AppTheme.dark()]) {
      final t = theme.textTheme;
      for (final style in [t.displaySmall, t.titleLarge, t.bodyMedium, t.labelLarge, t.labelSmall]) {
        expect(style?.fontFamily, 'Inter');
      }
      // Body text is untracked, as on the web — not Material's Roboto tracking.
      for (final style in [t.bodyLarge, t.bodyMedium, t.bodySmall, t.titleMedium, t.labelMedium]) {
        expect(style?.letterSpacing, 0);
      }
    }
  });

  testWidgets('PlateChip: capitals, tabular digits, Inter 12 px — as on the website', (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.light(),
      home: const Scaffold(body: Center(child: PlateChip('rj14 cd 4521'))),
    ));
    final text = tester.widget<Text>(find.text('RJ14 CD 4521'));
    expect(text.style?.fontFamily, 'Inter');
    expect(text.style?.fontSize, 12);
    expect(text.style?.fontFeatures, contains(const FontFeature.tabularFigures()));
    expect(find.bySemanticsLabel('Registration rj14 cd 4521'), findsOneWidget);
  });
}
