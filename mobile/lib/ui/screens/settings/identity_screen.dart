import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/api_error.dart';
import '../../../providers.dart';
import '../../components/components.dart';

/// Name, preferred name and photo link: the same fields as the web Settings
/// page. Visitors only see them on vehicles whose contact profile switches
/// them on ("What visitors see").
class IdentityScreen extends ConsumerStatefulWidget {
  const IdentityScreen({super.key});

  @override
  ConsumerState<IdentityScreen> createState() => _IdentityScreenState();
}

class _IdentityScreenState extends ConsumerState<IdentityScreen> {
  final _form = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _preferred;
  late final TextEditingController _photo;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final user = ref.read(authControllerProvider).user;
    _name = TextEditingController(text: user?.hasRealName == true ? user!.name : '');
    _preferred = TextEditingController(text: user?.preferredName ?? '');
    _photo = TextEditingController(text: user?.image ?? '');
  }

  @override
  void dispose() {
    _name.dispose();
    _preferred.dispose();
    _photo.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_saving || !(_form.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    setState(() => _saving = true);
    try {
      await ref.read(authControllerProvider.notifier).updateIdentity(
            name: _name.text.trim(),
            preferredName: _preferred.text.trim(),
            image: _photo.text.trim(),
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Saved.')));
      Navigator.of(context).maybePop();
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Name & photo')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(Space.page, Space.sm, Space.page, Space.xxl),
          children: [
            Text(
              'Visitors only see these on vehicles where you turn them on in "What visitors see".',
              style: t.bodyMedium,
            ),
            const SizedBox(height: Space.lg),
            AppTextField(
              label: 'Your name',
              controller: _name,
              textCapitalization: TextCapitalization.words,
              textInputAction: TextInputAction.next,
              maxLength: 80,
              autofillHints: const [AutofillHints.name],
              validator: (v) => (v == null || v.trim().isEmpty) ? 'Enter your name.' : null,
            ),
            const SizedBox(height: Space.md),
            AppTextField(
              label: 'Preferred name',
              optional: true,
              hint: 'e.g. a nickname visitors can use',
              controller: _preferred,
              textCapitalization: TextCapitalization.words,
              textInputAction: TextInputAction.next,
              maxLength: 40,
            ),
            const SizedBox(height: Space.md),
            AppTextField(
              label: 'Photo link',
              optional: true,
              hint: 'https://…',
              helper: 'A full https:// link to a photo. Leave empty to remove it.',
              controller: _photo,
              keyboardType: TextInputType.url,
              textInputAction: TextInputAction.done,
              onFieldSubmitted: (_) => _save(),
              validator: (v) {
                final s = v?.trim() ?? '';
                if (s.isEmpty) return null;
                final uri = Uri.tryParse(s);
                return uri != null && uri.scheme == 'https' && uri.host.isNotEmpty ? null : 'Use a full https:// link.';
              },
            ),
            const SizedBox(height: Space.xl),
            AppButton(label: 'Save', icon: Icons.check, loading: _saving, onPressed: _save),
            const SizedBox(height: Space.md),
            const PrivacyLabel('Your phone number and email are never shown to visitors.', icon: Icons.shield_outlined),
          ],
        ),
      ),
    );
  }
}
