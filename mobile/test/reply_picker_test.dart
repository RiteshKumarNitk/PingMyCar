// Owner replies are chosen, never typed: the thread shows the admin's
// predefined replies as one sideways row of chips that can be hidden, sends
// only the chosen reply's id, and marks urgent conversations. Runs against a backend that follows the real
// /api/conversations/:id contract (replyOptions, topic).
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/core/api_client.dart';
import 'package:pingmycar_mobile/models/models.dart';
import 'package:pingmycar_mobile/providers.dart';
import 'package:pingmycar_mobile/ui/router.dart';
import 'package:pingmycar_mobile/ui/theme.dart';

import 'support/fakes.dart';

class _ThreadBackend implements HttpClientAdapter {
  _ThreadBackend({this.withOptions = true});
  final bool withOptions;
  final posts = <(String, Object?)>[];

  Map<String, Object?> _thread() => {
        'id': 'c1',
        'vehicleId': 'v1',
        'vehicleName': 'Honda City',
        'reason': 'URGENT',
        'reasonLabel': 'Emergency',
        'topic': {'label': 'Emergency', 'icon': 'siren', 'color': '#DC2626', 'priority': 'EMERGENCY'},
        'status': 'OPEN',
        'messages': [
          {'senderType': 'VISITOR', 'body': 'Please move your car immediately.', 'createdAt': DateTime.now().toUtc().toIso8601String()},
        ],
        if (withOptions)
          'replyOptions': [
            {
              'id': 'g1',
              'name': 'Owner replies',
              'icon': 'car',
              'color': '#2563EB',
              'priority': 'NORMAL',
              'messages': [
                {'id': 'r1', 'text': 'On my way, 2 minutes.', 'priority': 'NORMAL'},
                {'id': 'r2', 'text': 'Moving it now.', 'priority': 'NORMAL'},
                {'id': 'r3', 'text': "I can't come right now. Please wait a little, I'm on my way soon.", 'priority': 'NORMAL'},
              ],
            },
          ],
      };

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    Object? body = const {'ok': true};
    if (options.method == 'GET' && options.path == '/api/conversations/c1') body = _thread();
    if (options.method == 'POST') posts.add((options.path, options.data));
    return ResponseBody.fromString(jsonEncode(body), options.method == 'POST' ? 201 : 200, headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    });
  }

  @override
  void close({bool force = false}) {}
}

Future<void> frames(WidgetTester tester, int n) async {
  for (var i = 0; i < n; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _openThread(WidgetTester tester, _ThreadBackend backend, {Size size = const Size(390, 844), double textScale = 1}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  final api = ApiClient(tokenStore: FakeTokenStore());
  api.raw.httpClientAdapter = backend;
  final container = ProviderContainer(overrides: [
    tokenStoreProvider.overrideWithValue(FakeTokenStore()),
    apiClientProvider.overrideWithValue(api),
    authControllerProvider.overrideWith(() => TestAuthController(AuthState(status: AuthStatus.authenticated, user: testUser))),
  ]);
  addTearDown(container.dispose);
  final router = container.read(routerProvider);
  await tester.pumpWidget(UncontrolledProviderScope(
    container: container,
    child: MaterialApp.router(theme: AppTheme.light(), routerConfig: router),
  ));
  await frames(tester, 20);
  router.go('/messages/c1');
  await frames(tester, 15);
}

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await loadRealFonts();
  });

  test('reply options and topic are read from the thread; older servers give none', () {
    final withOptions = ConversationDetail.fromJson(_ThreadBackend()._thread().cast<String, dynamic>());
    expect(withOptions.replyOptions.single.options.map((o) => o.text),
        ['On my way, 2 minutes.', 'Moving it now.', "I can't come right now. Please wait a little, I'm on my way soon."]);
    expect(withOptions.topic!.isUrgent, isTrue);
    expect(withOptions.reasonLabel, 'Emergency');

    final old = ConversationDetail.fromJson(_ThreadBackend(withOptions: false)._thread().cast<String, dynamic>()
      ..remove('topic')
      ..remove('reasonLabel'));
    expect(old.replyOptions, isEmpty);
    expect(old.topic!.isUrgent, isFalse);
    expect(old.reasonLabel, 'Urgent'); // the fixed reason's label
  });

  testWidgets('the owner picks a reply and only its id is sent', (tester) async {
    final backend = _ThreadBackend();
    await _openThread(tester, backend);

    expect(find.byType(TextField), findsNothing, reason: 'no free-text reply box');
    expect(find.text('Emergency'), findsWidgets, reason: 'the urgent badge and the title');
    final send = find.widgetWithIcon(IconButton, Icons.send_rounded);
    expect(find.byTooltip('Send reply'), findsOneWidget, reason: 'the round button is named for screen readers');
    expect(tester.widget<IconButton>(send).onPressed, isNull, reason: 'nothing chosen yet');

    await tester.tap(find.widgetWithText(ChoiceChip, 'Moving it now.'));
    await frames(tester, 3);
    expect(tester.widget<IconButton>(send).onPressed, isNotNull);

    await tester.tap(send);
    await frames(tester, 10);
    final reply = backend.posts.where((p) => p.$1 == '/api/conversations/c1/reply').single;
    expect(reply.$2, {'messageId': 'r2'});
  });

  testWidgets('the suggestions sit in one row, can be hidden, and come back from the reply bar', (tester) async {
    await _openThread(tester, _ThreadBackend());
    final first = find.widgetWithText(ChoiceChip, 'On my way, 2 minutes.');
    final long = find.byWidgetPredicate((w) => w is ChoiceChip && w.label is ConstrainedBox);
    expect(find.text('Suggested replies'), findsOneWidget);
    expect(long, findsNWidgets(3));
    for (final chip in tester.widgetList(long)) {
      expect(tester.getTopLeft(find.byWidget(chip)).dy, tester.getTopLeft(first).dy, reason: 'one row, never wrapped');
    }
    expect(find.text('Pick a reply above'), findsOneWidget);

    // The long reply is shortened in its chip and shown in full once chosen.
    const longText = "I can't come right now. Please wait a little, I'm on my way soon.";
    // Further chips are reached by scrolling the row sideways, as on a phone.
    await tester.ensureVisible(find.widgetWithText(ChoiceChip, longText));
    await frames(tester, 3);
    await tester.tap(find.widgetWithText(ChoiceChip, longText));
    await frames(tester, 3);
    expect(find.text(longText), findsNWidgets(2), reason: 'chip and reply bar');

    await tester.tap(find.text('Hide'));
    await frames(tester, 5);
    expect(find.byType(ChoiceChip), findsNothing);
    expect(find.text('Suggested replies'), findsNothing);
    expect(find.text(longText), findsOneWidget, reason: 'the chosen reply stays in the bar');
    expect(tester.widget<IconButton>(find.widgetWithIcon(IconButton, Icons.send_rounded)).onPressed, isNotNull);

    await tester.tap(find.text(longText));
    await frames(tester, 5);
    expect(find.byType(ChoiceChip), findsNWidgets(3), reason: 'tapping the bar shows them again');
  });

  testWidgets('the reply bar fits a 320 dp phone at 200 % text', (tester) async {
    await _openThread(tester, _ThreadBackend(), size: const Size(320, 640), textScale: 2);
    expect(tester.takeException(), isNull);
    expect(find.text('Suggested replies'), findsOneWidget);
    await tester.ensureVisible(find.widgetWithText(ChoiceChip, 'Moving it now.'));
    await frames(tester, 3);
    await tester.tap(find.widgetWithText(ChoiceChip, 'Moving it now.'));
    await frames(tester, 3);
    await tester.tap(find.text('Hide'));
    await frames(tester, 5);
    expect(tester.takeException(), isNull);
    expect(find.text('Moving it now.'), findsOneWidget);
  });

  testWidgets('with no replies offered the box says so instead of a text field', (tester) async {
    await _openThread(tester, _ThreadBackend(withOptions: false));
    expect(find.byType(TextField), findsNothing);
    expect(find.textContaining('No replies are available right now'), findsOneWidget);
  });
}
