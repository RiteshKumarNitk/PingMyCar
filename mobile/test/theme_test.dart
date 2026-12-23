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
        };
        for (final MapEntry(key: label, value: (fg, bg)) in pairs.entries) {
          expect(contrast(fg, bg), greaterThanOrEqualTo(4.5), reason: '$name $label is ${contrast(fg, bg).toStringAsFixed(2)}:1');
        }
      });
    }

    test('the Messages tab badge sits on navy in both themes and stays AA', () {
      expect(contrast(AppColors.dark.onComm, AppColors.dark.comm), greaterThanOrEqualTo(4.5));
      expect(contrast(AppColors.dark.comm, AppColors.light.navy), greaterThanOrEqualTo(3));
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
