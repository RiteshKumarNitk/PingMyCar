// The shared components the redesign is built from: the confirmation
// dialog, the instrument readings, the vehicle emblem and the tab dock.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/models/models.dart';
import 'package:pingmycar_mobile/ui/components/components.dart';

Widget _app(Widget child, {double textScale = 1}) => MediaQuery(
      data: MediaQueryData(size: const Size(800, 600), textScaler: TextScaler.linear(textScale), disableAnimations: true),
      child: MaterialApp(theme: AppTheme.light(), home: Scaffold(body: child)),
    );

/// A phone-width card: the readings band of a vehicle card on a 360 dp screen.
Widget _card(Widget child) => Align(alignment: Alignment.topCenter, child: SizedBox(width: 318, child: child));

void main() {
  group('confirmDialog', () {
    Future<void> open(WidgetTester tester) async {
      await tester.pumpWidget(_app(Builder(
        builder: (context) => TextButton(
          onPressed: () => confirmDialog(
            context,
            title: 'Delete vehicle?',
            message: 'Its QR stops working.',
            confirmLabel: 'Delete',
            destructive: true,
          ),
          child: const Text('open'),
        ),
      )));
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      expect(find.text('Delete vehicle?'), findsOneWidget);
      expect(find.text('Its QR stops working.'), findsOneWidget);
    }

    testWidgets('names the action; destructive ones are red; it closes on confirm', (tester) async {
      await open(tester);
      final confirm = find.widgetWithText(FilledButton, 'Delete');
      expect(confirm, findsOneWidget);
      // Destructive: the danger colour, and a full-size touch target.
      final style = tester.widget<FilledButton>(confirm).style!;
      expect(style.backgroundColor!.resolve({}), AppColors.light.danger);
      expect(tester.getSize(confirm).height, greaterThanOrEqualTo(kMinTouch));
      await tester.tap(confirm);
      await tester.pumpAndSettle();
      expect(find.text('Delete vehicle?'), findsNothing);
    });

    testWidgets('Cancel means no', (tester) async {
      bool? result;
      await tester.pumpWidget(_app(Builder(
        builder: (context) => TextButton(
          onPressed: () async => result = await confirmDialog(context, title: 'Log out?', message: 'Sure?', confirmLabel: 'Log out'),
          child: const Text('open'),
        ),
      )));
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(result, isFalse);

      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Log out'));
      await tester.pumpAndSettle();
      expect(result, isTrue);
    });
  });

  group('InstrumentRow', () {
    const readings = [
      Reading(label: 'Scans', value: '14'),
      Reading(label: 'Last scan', value: '3h ago'),
      Reading(label: 'Conversations', value: '2'),
    ];

    testWidgets('side by side when there is room', (tester) async {
      await tester.pumpWidget(_app(_card(const InstrumentRow(readings: readings))));
      final scans = tester.getTopLeft(find.text('14'));
      final last = tester.getTopLeft(find.text('3h ago'));
      expect(last.dx, greaterThan(scans.dx));
      expect((last.dy - scans.dy).abs(), lessThan(1));
    });

    testWidgets('stacked as label–value rows at 200% text, nothing cut off', (tester) async {
      await tester.pumpWidget(_app(_card(const InstrumentRow(readings: readings)), textScale: 2));
      expect(tester.takeException(), isNull);
      final scans = tester.getTopLeft(find.text('14'));
      final last = tester.getTopLeft(find.text('3h ago'));
      expect(last.dy, greaterThan(scans.dy));
      expect(find.text('Conversations'), findsOneWidget);
    });

    testWidgets('a reading still loading says so to screen readers', (tester) async {
      await tester.pumpWidget(_app(const InstrumentRow(readings: [Reading(label: 'Scans', value: null)])));
      expect(find.bySemanticsLabel('Scans: loading'), findsOneWidget);
    });
  });

  group('VehicleEmblem', () {
    Vehicle vehicle({required bool qrActive, String type = 'CAR'}) =>
        Vehicle(id: 'v1', name: 'Honda City', type: type, publicToken: 'ABCD1234', qrActive: qrActive);

    // The halo and the satellite, in that order.
    List<double> lights(WidgetTester tester) => tester
        .widgetList<AnimatedOpacity>(find.descendant(of: find.byType(VehicleEmblem), matching: find.byType(AnimatedOpacity)))
        .map((w) => w.opacity)
        .toList();

    testWidgets('lit while the QR is on', (tester) async {
      await tester.pumpWidget(_app(Center(child: VehicleEmblem(vehicle: vehicle(qrActive: true)))));
      expect(lights(tester), [1, 1]);
      expect(find.byIcon(Icons.directions_car_outlined), findsOneWidget);
    });

    testWidgets('dark while the QR is off; the icon follows the vehicle type', (tester) async {
      await tester.pumpWidget(_app(Center(child: VehicleEmblem(vehicle: vehicle(qrActive: false, type: 'SCOOTER')))));
      expect(lights(tester), [0, 0]);
      expect(find.byIcon(Icons.moped_outlined), findsOneWidget);
    });

    testWidgets('without a vehicle it shows the given icon, lit', (tester) async {
      await tester.pumpWidget(_app(const Center(child: VehicleEmblem(icon: Icons.add_rounded))));
      expect(lights(tester), [1, 1]);
      expect(find.byIcon(Icons.add_rounded), findsOneWidget);
    });
  });

  testWidgets('tab dock: four tabs, cyan unread badge, 48 dp targets', (tester) async {
    var selected = 0;
    await tester.pumpWidget(_app(StatefulBuilder(
      builder: (context, setState) => Align(
        alignment: Alignment.bottomCenter,
        child: PrimaryBottomNavigation(selectedIndex: selected, unreadCount: 3, onSelected: (i) => setState(() => selected = i)),
      ),
    )));
    for (final label in ['Home', 'Messages', 'Vehicles', 'Profile']) {
      expect(find.text(label), findsOneWidget);
    }
    final badge = tester.widget<Badge>(find.byType(Badge));
    expect(badge.backgroundColor, AppColors.light.cyan);
    expect(find.text('3'), findsOneWidget);
    await tester.tap(find.text('Vehicles'));
    await tester.pump();
    expect(selected, 2);
    expect(tester.getSize(find.byType(NavigationDestination).first).height, greaterThanOrEqualTo(kMinTouch));
  });
}
