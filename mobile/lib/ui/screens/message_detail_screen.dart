import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../../core/api_error.dart';
import '../../models/models.dart';
import '../../providers.dart';
import '../components/components.dart';

/// One-tap replies (fill the box; the owner can edit before sending). Mirrors
/// QUICK_REPLIES in lib/messages/quick-replies.ts on the web.
const kQuickReplies = [
  'On my way, 2 minutes.',
  'Moving it now.',
  'Thanks for letting me know!',
  'Sorry about that, coming now.',
  "I'll check it soon.",
];

/// Message thread. The id comes from a deep link or the list, but it is
/// never trusted: the backend only returns conversations owned by the
/// authenticated session (else 404), and opening marks visitor messages
/// read server-side.
class MessageDetailScreen extends ConsumerStatefulWidget {
  const MessageDetailScreen({super.key, required this.conversationId});

  final String conversationId;

  @override
  ConsumerState<MessageDetailScreen> createState() => _MessageDetailScreenState();
}

class _MessageDetailScreenState extends ConsumerState<MessageDetailScreen> {
  ConversationDetail? _conversation;
  Object? _error;
  bool _sending = false;
  bool _busy = false;
  final _replyController = TextEditingController();
  final _replyFocus = FocusNode();
  final _scroll = ScrollController();
  late final UnreadCountSignal _signal;
  late final AppLifecycleListener _lifecycle;
  Timer? _poll;
  bool _refreshing = false;

  /// Messages already on screen. The thread opens still; only messages that
  /// arrive (or are sent) afterwards slide in.
  int _settledCount = 0;

  /// While the thread is open it stays current without pull-to-refresh: a
  /// push for any conversation, a return to the app, and a light 20 s poll
  /// (which also picks up "Seen" on the owner's replies).
  static const _pollEvery = Duration(seconds: 20);

  @override
  void initState() {
    super.initState();
    _replyController.addListener(() => setState(() {}));
    // Keep the signal itself: ref must not be touched in dispose().
    _signal = ref.read(unreadCountSignalProvider)
      ..addListener(_refreshSilently)
      ..activeConversationId = widget.conversationId;
    _lifecycle = AppLifecycleListener(onResume: _refreshSilently);
    _poll = Timer.periodic(_pollEvery, (_) {
      if (WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed) _refreshSilently();
    });
    _load();
  }

  @override
  void dispose() {
    _poll?.cancel();
    _lifecycle.dispose();
    _signal.removeListener(_refreshSilently);
    if (_signal.activeConversationId == widget.conversationId) _signal.activeConversationId = null;
    _replyController.dispose();
    _replyFocus.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _refreshSilently() => _load(silent: true);

  /// [silent]: a background refresh — errors keep the current thread on
  /// screen, and visitor messages are only re-marked read when new ones came.
  Future<void> _load({bool silent = false}) async {
    if (silent && (_refreshing || _conversation == null)) return;
    _refreshing = true;
    try {
      final repo = ref.read(conversationRepositoryProvider);
      final c = await repo.get(widget.conversationId);
      final before = _conversation?.messages.length ?? 0;
      int visitorCount(ConversationDetail? d) => d?.messages.where((m) => m.senderType == 'VISITOR').length ?? 0;
      // Server-side read state (same rule as the web thread page).
      if (!silent || visitorCount(c) > visitorCount(_conversation)) {
        await repo.markRead(widget.conversationId);
      }
      if (!mounted) return;
      final firstLoad = _conversation == null;
      setState(() {
        _conversation = c;
        _error = null;
        if (firstLoad) _settledCount = c.messages.length;
      });
      WidgetsBinding.instance.addPostFrameCallback((_) => _settledCount = c.messages.length);
      if (!silent || c.messages.length > before) _scrollToEnd();
    } on ApiException catch (e) {
      if (!mounted || silent) return;
      setState(() => _error = e);
    } finally {
      _refreshing = false;
    }
  }

  void _useQuickReply(String text) {
    Haptics.selection();
    _replyController.value = TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
    _replyFocus.requestFocus();
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scroll.hasClients || !mounted) return;
      final end = _scroll.position.maxScrollExtent;
      final duration = Motion.of(context, Motion.medium);
      // Reduced motion → Duration.zero, which animateTo rejects: jump instead.
      if (duration == Duration.zero) {
        _scroll.jumpTo(end);
      } else {
        _scroll.animateTo(end, duration: duration, curve: Curves.easeOut);
      }
    });
  }

  Future<void> _reply() async {
    final body = _replyController.text.trim();
    if (body.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await ref.read(conversationRepositoryProvider).reply(widget.conversationId, body);
      Haptics.sent();
      _replyController.clear();
      await _load();
    } on ApiException catch (e) {
      _toast(e.message, retry: _reply);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _toast(String message, {VoidCallback? retry}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message), action: retry == null ? null : SnackBarAction(label: 'Retry', onPressed: retry)),
    );
  }

  Future<bool> _confirm({
    required String title,
    required String body,
    required String confirm,
    bool destructive = false,
    IconData? icon,
  }) =>
      confirmDialog(context, title: title, message: body, confirmLabel: confirm, destructive: destructive, icon: icon);

  Future<void> _report() async {
    if (!await _confirm(
      title: 'Report this conversation?',
      icon: Icons.flag_outlined,
      body: 'Our team will review it. You can also block the conversation to stop further messages.',
      confirm: 'Report',
    )) {
      return;
    }
    await _run(() => ref.read(conversationRepositoryProvider).report(widget.conversationId), 'Reported. Thank you.');
  }

  Future<void> _block() async {
    if (!await _confirm(
      title: 'Block this conversation?',
      icon: Icons.block_rounded,
      body: 'The visitor won\'t be able to send more messages here, and you won\'t be able to reply.',
      confirm: 'Block',
      destructive: true,
    )) {
      return;
    }
    await _run(() => ref.read(conversationRepositoryProvider).block(widget.conversationId), 'Conversation blocked.');
    await _load();
  }

  Future<void> _delete() async {
    if (!await _confirm(
      title: 'Delete this conversation?',
      icon: Icons.delete_outline_rounded,
      body: 'All messages are permanently deleted, and the visitor\'s link stops working.',
      confirm: 'Delete',
      destructive: true,
    )) {
      return;
    }
    final ok = await _run(() => ref.read(conversationRepositoryProvider).delete(widget.conversationId), 'Conversation deleted.');
    if (ok && mounted) context.pop();
  }

  /// Runs a mutation once (guards double taps), toasting success/failure.
  Future<bool> _run(Future<void> Function() action, String success) async {
    if (_busy) return false;
    setState(() => _busy = true);
    try {
      await action();
      _toast(success);
      return true;
    } on ApiException catch (e) {
      // e.g. 409 "has an open report" — the server's reason is shown as-is.
      _toast(e.message);
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = _conversation;
    final open = c != null && c.status == 'OPEN';
    return Scaffold(
      appBar: AppBar(
        title: Text(c?.reasonLabel ?? 'Conversation', maxLines: 1, overflow: TextOverflow.ellipsis),
        actions: [
          if (c != null)
            PopupMenuButton<String>(
              tooltip: 'Conversation actions',
              icon: const Icon(Icons.more_vert),
              enabled: !_busy,
              onSelected: (action) => switch (action) {
                'report' => _report(),
                'block' => _block(),
                'delete' => _delete(),
                _ => null,
              },
              itemBuilder: (_) => [
                const PopupMenuItem(value: 'report', child: _MenuRow(Icons.flag_outlined, 'Report conversation')),
                if (open) const PopupMenuItem(value: 'block', child: _MenuRow(Icons.block_outlined, 'Block conversation')),
                const PopupMenuItem(value: 'delete', child: _MenuRow(Icons.delete_outline, 'Delete conversation', danger: true)),
              ],
            ),
        ],
      ),
      body: c == null
          ? (_error != null
              ? ScrollableCenter(child: ErrorState(error: _error!, onRetry: _load))
              : const LoadingSkeleton(rows: 3, rowHeight: 64))
          : Column(
              children: [
                _ThreadHeader(conversation: c),
                Expanded(
                  child: RefreshIndicator(
                    onRefresh: _load,
                    child: ListView.builder(
                      controller: _scroll,
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(Space.md, Space.md, Space.md, Space.lg),
                      itemCount: c.messages.length,
                      itemBuilder: (context, i) => EnterMotion(
                        // Messages are append-only, so the index is stable.
                        key: ValueKey(i),
                        animate: i >= _settledCount,
                        child: _Bubble(
                          message: c.messages[i],
                          showSender: i == 0 || c.messages[i - 1].senderType != c.messages[i].senderType,
                          showDate: i == 0 || !_sameDay(c.messages[i - 1].createdAt, c.messages[i].createdAt),
                          // "Seen"/"Delivered" under the owner's latest reply only.
                          showReceipt: i == c.messages.lastIndexWhere((m) => m.senderType == 'OWNER'),
                        ),
                      ),
                    ),
                  ),
                ),
                if (open)
                  _Composer(
                    controller: _replyController,
                    focusNode: _replyFocus,
                    sending: _sending,
                    onSend: _reply,
                    onQuickReply: _useQuickReply,
                  )
                else
                  _ClosedBar(status: c.status),
              ],
            ),
    );
  }

  bool _sameDay(DateTime a, DateTime b) {
    final x = a.toLocal(), y = b.toLocal();
    return x.year == y.year && x.month == y.month && x.day == y.day;
  }
}

class _MenuRow extends StatelessWidget {
  const _MenuRow(this.icon, this.label, {this.danger = false});
  final IconData icon;
  final String label;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final color = danger ? c.danger : c.ink;
    return Row(children: [Icon(icon, size: 20, color: color), const SizedBox(width: Space.sm), Text(label, style: TextStyle(color: color))]);
  }
}

class _ThreadHeader extends StatelessWidget {
  const _ThreadHeader({required this.conversation});
  final ConversationDetail conversation;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final started = conversation.messages.isEmpty ? null : conversation.messages.first.createdAt;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(Layout.side(context), 0, Layout.side(context), Space.sm),
      decoration: BoxDecoration(color: c.background, border: Border(bottom: BorderSide(color: c.border))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Name on its own line (two lines before it is cut), then plate,
          // status and start date, wrapping as the text size grows.
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Icon(Icons.directions_car_outlined, size: 16, color: c.slate),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(conversation.vehicleName, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.bodyMedium?.copyWith(color: c.ink)),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: Space.xs,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (conversation.registrationNumber?.isNotEmpty == true) PlateChip(conversation.registrationNumber!),
              StatusBadge.conversation(conversation.status),
              if (started != null) Text('Started ${DateFormat('d MMM').format(started.toLocal())}', style: t.bodySmall),
            ],
          ),
          const SizedBox(height: 6),
          const PrivacyLabel('Your contact details are hidden from the visitor.'),
        ],
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.message, required this.showSender, required this.showDate, this.showReceipt = false});

  final ConversationMessage message;
  final bool showSender;
  final bool showDate;
  final bool showReceipt;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final mine = message.senderType == 'OWNER';
    final maxWidth = MediaQuery.sizeOf(context).width * 0.8;
    return Column(
      crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start,
      children: [
        if (showDate)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: Space.sm),
            child: Center(
              child: Text(DateFormat('EEE, d MMM').format(message.createdAt.toLocal()), style: t.bodySmall),
            ),
          ),
        if (showSender && !mine)
          Padding(
            padding: const EdgeInsets.only(left: 4, bottom: 4),
            child: Text('Visitor', style: t.labelSmall),
          ),
        Semantics(
          label: '${mine ? 'You' : 'Visitor'}: ${message.body}. ${messageTime(message.createdAt)}',
          excludeSemantics: true,
          child: Container(
            constraints: BoxConstraints(maxWidth: maxWidth),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: mine ? c.primary : c.surface,
              borderRadius: BorderRadius.only(
                topLeft: const Radius.circular(Radii.lg),
                topRight: const Radius.circular(Radii.lg),
                bottomLeft: Radius.circular(mine ? Radii.lg : 4),
                bottomRight: Radius.circular(mine ? 4 : Radii.lg),
              ),
              border: mine ? null : Border.all(color: c.border),
            ),
            child: Text(
              message.body,
              style: t.bodyLarge?.copyWith(fontSize: 15, color: mine ? c.onPrimary : c.ink, height: 1.4),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.only(top: 4, bottom: Space.sm, left: 4, right: 4),
          // Delivered → Seen cross-fades instead of snapping.
          child: AnimatedSwitcher(
            duration: Motion.of(context, Motion.medium),
            layoutBuilder: (current, previous) => Stack(
              alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
              children: [...previous, ?current],
            ),
            // Time, then (on the owner's latest reply) a tick: one for
            // delivered, two in green for seen.
            child: Text.rich(
              key: ValueKey(showReceipt ? message.seen : null),
              TextSpan(
                text: messageTime(message.createdAt),
                children: [
                  if (mine && showReceipt && message.seen != null) ...[
                    const TextSpan(text: '   '),
                    WidgetSpan(
                      alignment: PlaceholderAlignment.middle,
                      child: Icon(
                        message.seen! ? Icons.done_all_rounded : Icons.done_rounded,
                        size: 14,
                        color: message.seen! ? c.success : c.muted,
                      ),
                    ),
                    TextSpan(
                      text: message.seen! ? ' Seen' : ' Delivered',
                      style: message.seen! ? TextStyle(color: c.success, fontWeight: FontWeight.w600) : null,
                    ),
                  ],
                ],
              ),
              style: t.bodySmall?.copyWith(fontSize: 11),
            ),
          ),
        ),
      ],
    );
  }
}

class _Composer extends StatelessWidget {
  const _Composer({
    required this.controller,
    required this.focusNode,
    required this.sending,
    required this.onSend,
    required this.onQuickReply,
  });

  final TextEditingController controller;
  final FocusNode focusNode;
  final bool sending;
  final VoidCallback onSend;
  final ValueChanged<String> onQuickReply;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final canSend = controller.text.trim().isNotEmpty && !sending;
    return Container(
      decoration: BoxDecoration(color: c.surface, border: Border(top: BorderSide(color: c.border))),
      padding: const EdgeInsets.fromLTRB(Space.md, Space.xs + 2, Space.xs, Space.xs + 2),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Quick replies while the box is empty; hidden once typing starts.
            if (controller.text.isEmpty && !sending)
              Semantics(
                container: true,
                label: 'Quick replies',
                child: SizedBox(
                  // 40 at the normal text size; grows with the user's text
                  // scale so the chip labels are never clipped.
                  height: 20 + MediaQuery.textScalerOf(context).scale(20),
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.only(right: Space.sm, bottom: 6),
                    itemCount: kQuickReplies.length,
                    separatorBuilder: (_, __) => const SizedBox(width: Space.xs),
                    itemBuilder: (context, i) => ActionChip(
                      label: Text(kQuickReplies[i]),
                      onPressed: () => onQuickReply(kQuickReplies[i]),
                      visualDensity: VisualDensity.compact,
                      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                ),
              ),
            _input(context, c, canSend),
          ],
        ),
      ),
    );
  }

  Widget _input(BuildContext context, AppColors c, bool canSend) {
    return Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: TextField(
                focusNode: focusNode,
                controller: controller,
                minLines: 1,
                maxLines: 5,
                maxLength: 500,
                textCapitalization: TextCapitalization.sentences,
                textInputAction: TextInputAction.newline,
                decoration: InputDecoration(
                  hintText: 'Reply to the visitor…',
                  counterText: '',
                  filled: true,
                  fillColor: c.surface2,
                  isDense: true,
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.xl), borderSide: BorderSide.none),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.xl), borderSide: BorderSide.none),
                  focusedBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(Radii.xl),
                    borderSide: BorderSide(color: c.primary, width: 1.4),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 4),
            AnimatedSwitcher(
              duration: Motion.of(context, Motion.fast),
              child: sending
                  ? const SizedBox(
                      key: ValueKey('sending'),
                      width: kMinTouch,
                      height: kMinTouch,
                      child: Center(child: SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))),
                    )
                  : IconButton.filled(
                      key: const ValueKey('send'),
                      tooltip: 'Send reply',
                      onPressed: canSend ? onSend : null,
                      icon: const Icon(Icons.send_outlined, size: 20),
                    ),
            ),
          ],
        );
  }
}

class _ClosedBar extends StatelessWidget {
  const _ClosedBar({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(color: c.surface2, border: Border(top: BorderSide(color: c.border))),
      padding: const EdgeInsets.all(Space.md),
      child: SafeArea(
        top: false,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.lock_outline, size: 16, color: c.slate),
            const SizedBox(width: Space.xs),
            Flexible(
              child: Text(
                status == 'BLOCKED' ? 'This conversation is blocked.' : 'This conversation has ended.',
                style: t.bodyMedium,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
