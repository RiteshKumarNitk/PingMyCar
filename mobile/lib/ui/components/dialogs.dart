import 'package:flutter/material.dart';
import '../theme.dart';
import 'surfaces.dart';

/// The one confirmation dialog. It says what will happen in plain words,
/// names the action on its button ("Delete", not "OK"), and returns true
/// only when the owner confirms — Cancel, a tap outside or Back all mean
/// no. Destructive actions get the danger colour.
Future<bool> confirmDialog(
  BuildContext context, {
  required String title,
  required String message,
  required String confirmLabel,
  String cancelLabel = 'Cancel',
  IconData? icon,
  bool destructive = false,
}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (context) {
      final c = AppColors.of(context);
      return AlertDialog(
        // Long text at large font sizes scrolls; the buttons stay in view.
        scrollable: true,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            IconBadge(
              icon ?? (destructive ? Icons.warning_amber_rounded : Icons.help_outline_rounded),
              size: 44,
              color: destructive ? c.danger : c.primaryInk,
              background: destructive ? c.dangerSoft : c.primarySoft,
            ),
            const SizedBox(height: Space.md),
            Text(title),
          ],
        ),
        content: Text(message),
        actions: [
          TextButton(
            style: TextButton.styleFrom(foregroundColor: c.slate),
            onPressed: () => Navigator.pop(context, false),
            child: Text(cancelLabel),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: destructive ? c.danger : c.primary,
              foregroundColor: Colors.white,
              minimumSize: const Size(96, kMinTouch),
            ),
            onPressed: () => Navigator.pop(context, true),
            child: Text(confirmLabel),
          ),
        ],
      );
    },
  );
  return ok == true;
}
