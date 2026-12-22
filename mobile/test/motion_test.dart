import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/ui/components/components.dart';

Widget _app(Widget child, {bool reduced = false}) => MaterialApp(
      theme: ThemeData(extensions: const [AppColors.light]),
      home: MediaQuery(
        data: MediaQueryData(disableAnimations: reduced),
        child: Scaffold(body: Center(child: child)),
      ),
    );

double _opacityOf(WidgetTester tester, Finder f) {
  final o = find.ancestor(of: f, matching: find.byType(Opacity));
  if (o.evaluate().isEmpty) return 1;
  return tester.widget<Opacity>(o.first).opacity;
}

double _scaleOf(WidgetTester tester) {
  final t = tester.widget<ScaleTransition>(find.byType(ScaleTransition).first);
  return t.scale.value;
}

void main() {
  group('EnterMotion', () {
    testWidgets('fades in once, within the medium duration', (tester) async {
      await tester.pumpWidget(_app(const EnterMotion(child: Text('hi'))));
      expect(_opacityOf(tester, find.text('hi')), 0);
      await tester.pump(Motion.medium);
      expect(_opacityOf(tester, find.text('hi')), 1);
      await tester.pumpAndSettle();
    });

    testWidgets('staggers by index and caps the delay', (tester) async {
      await tester.pumpWidget(_app(const Column(children: [
        EnterMotion(index: 0, child: Text('a')),
        EnterMotion(index: 3, child: Text('b')),
        EnterMotion(index: 50, child: Text('c')),
      ])));
      await tester.pump(const Duration(milliseconds: 100));
      expect(_opacityOf(tester, find.text('a')), greaterThan(0));
      // 3 × 35 ms delay: not started yet at 100 ms.
      expect(_opacityOf(tester, find.text('b')), 0);
      await tester.pump(Motion.staggerStep * Motion.maxStagger + Motion.medium);
      expect(_opacityOf(tester, find.text('c')), 1, reason: 'delay is capped at maxStagger steps');
      await tester.pumpAndSettle();
    });

    testWidgets('animate: false and reduced motion render the final state at once', (tester) async {
      await tester.pumpWidget(_app(const EnterMotion(animate: false, child: Text('x'))));
      expect(find.byType(Opacity), findsNothing);
      await tester.pumpWidget(_app(const EnterMotion(child: Text('y')), reduced: true));
      expect(find.byType(Opacity), findsNothing);
    });

    testWidgets('content is tappable while it enters', (tester) async {
      var taps = 0;
      await tester.pumpWidget(_app(EnterMotion(child: TextButton(onPressed: () => taps++, child: const Text('tap')))));
      await tester.tap(find.text('tap'), warnIfMissed: false);
      expect(taps, 1);
      await tester.pumpAndSettle();
    });
  });

  group('PopOnIncrease', () {
    testWidgets('pops when the value goes up, not down or on first build', (tester) async {
      await tester.pumpWidget(_app(const PopOnIncrease(value: 1, child: Text('1'))));
      expect(_scaleOf(tester), 1);

      await tester.pumpWidget(_app(const PopOnIncrease(value: 2, child: Text('2'))));
      await tester.pump(const Duration(milliseconds: 120));
      expect(_scaleOf(tester), greaterThan(1.05));
      await tester.pumpAndSettle();
      expect(_scaleOf(tester), 1);

      await tester.pumpWidget(_app(const PopOnIncrease(value: 0, child: Text('0'))));
      await tester.pump(const Duration(milliseconds: 120));
      expect(_scaleOf(tester), 1);
    });

    testWidgets('stays still for reduced motion', (tester) async {
      await tester.pumpWidget(_app(const PopOnIncrease(value: 1, child: Text('1')), reduced: true));
      await tester.pumpWidget(_app(const PopOnIncrease(value: 5, child: Text('5')), reduced: true));
      await tester.pump(const Duration(milliseconds: 120));
      expect(_scaleOf(tester), 1);
    });
  });

  group('FlashHighlight', () {
    Finder overlay() => find.byWidgetPredicate(
          (w) => w is DecoratedBox && w.position == DecorationPosition.foreground,
        );

    testWidgets('washes over the child on a new trigger, then clears', (tester) async {
      await tester.pumpWidget(_app(const FlashHighlight(trigger: null, child: Text('card'))));
      expect(overlay(), findsNothing);

      await tester.pumpWidget(_app(const FlashHighlight(trigger: 1, child: Text('card'))));
      await tester.pump(const Duration(milliseconds: 50));
      expect(overlay(), findsOneWidget);

      await tester.pump(FlashHighlight.duration);
      expect(overlay(), findsNothing);
    });

    testWidgets('no wash for reduced motion', (tester) async {
      await tester.pumpWidget(_app(const FlashHighlight(trigger: 1, child: Text('card')), reduced: true));
      await tester.pump(const Duration(milliseconds: 50));
      expect(overlay(), findsNothing);
    });
  });

  group('AppButton states', () {
    testWidgets('icon → spinner → ✓ swap, and done keeps it enabled', (tester) async {
      Widget button({bool loading = false, bool done = false}) => _app(SizedBox(
            width: 240,
            child: AppButton(label: 'Download', icon: Icons.download_outlined, loading: loading, done: done, onPressed: () {}),
          ));

      await tester.pumpWidget(button());
      expect(find.byIcon(Icons.download_outlined), findsOneWidget);

      await tester.pumpWidget(button(loading: true));
      // The spinner never settles: pump past the swap instead.
      await tester.pump(Motion.fast * 2);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.byIcon(Icons.download_outlined), findsNothing);

      await tester.pumpWidget(button(done: true));
      await tester.pumpAndSettle();
      expect(find.byIcon(Icons.check_rounded), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsNothing);
      expect(tester.widget<FilledButton>(find.byType(FilledButton)).onPressed, isNotNull);
    });
  });
}
