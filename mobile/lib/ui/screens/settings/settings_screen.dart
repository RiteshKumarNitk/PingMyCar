import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/business.dart';
import '../../../providers.dart';
import '../../components/components.dart';

/// Account: the Google identity (read-only), settings, help & support (email
/// and call), the legal pages, account deletion and app info. Every business
/// detail comes from core/business.dart (generated from config/business.json).
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  static final _website = Uri.parse(Business.developerUrl);
  static final _email = Uri.parse('mailto:${Business.supportEmail}');
  static final _phone = Uri.parse('tel:${Business.phoneE164}');

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final auth = ref.watch(authControllerProvider);
    final user = auth.user;
    final guest = auth.isGuest;

    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: ListView(
        padding: Layout.page(context),
        children: [
          AppCard(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                IconBadge(guest ? Icons.visibility_outlined : Icons.account_circle_outlined, size: 44),
                const SizedBox(width: Space.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(guest ? 'Demo account' : 'Google account', style: t.labelMedium?.copyWith(color: c.slate)),
                      const SizedBox(height: 2),
                      Text(guest ? 'Guest / Demo Account' : (user?.hasRealName == true ? user!.name : 'Signed in'), style: t.titleMedium),
                      if (!guest && (user?.email ?? '').isNotEmpty) Text(user!.email, style: t.bodyMedium),
                      const SizedBox(height: Space.sm),
                      Text(
                        guest
                            ? 'You are exploring OwnerPing with sample data. Sign in with Google to use it with your own vehicles.'
                            : 'You sign in with Google. OwnerPing never shows your name, email or phone number to visitors unless you choose to show your name on a vehicle page.',
                        style: t.bodySmall,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: Space.md),
          ListGroup(
            children: [
              if (!guest)
                ListRow(
                  icon: Icons.notifications_outlined,
                  title: 'Notifications',
                  subtitle: 'New message alerts on this device',
                  onTap: () => context.push('/settings/notifications'),
                ),
              ListRow(
                icon: Icons.shield_outlined,
                title: 'Privacy',
                subtitle: 'What visitors can and cannot see',
                onTap: () => context.push('/settings/privacy'),
              ),
            ],
          ),
          if (!guest) ...[
            const SizedBox(height: Space.md),
            ListGroup(
              children: [
                ListRow(
                  icon: Icons.delete_forever_outlined,
                  title: 'Delete account',
                  subtitle: 'Permanently delete your account and data',
                  danger: true,
                  onTap: () => context.push('/settings/delete-account'),
                ),
              ],
            ),
          ],
          const SizedBox(height: Space.lg),
          const SectionHeader(title: 'Help & Support'),
          ListGroup(
            children: [
              ListRow(
                icon: Icons.mail_outline_rounded,
                title: 'Email support',
                subtitle: '${Business.supportEmail}, reply within ${Business.supportReplyBusinessDays} business day',
                trailing: const SizedBox.shrink(),
                onTap: () => launchUrl(_email),
              ),
              ListRow(
                icon: Icons.call_outlined,
                title: 'Call support',
                subtitle: Business.phoneDisplay,
                trailing: const SizedBox.shrink(),
                onTap: () => launchUrl(_phone),
              ),
            ],
          ),
          const SizedBox(height: Space.lg),
          const SectionHeader(title: 'Legal'),
          ListGroup(
            children: [
              ListRow(
                icon: Icons.privacy_tip_outlined,
                title: 'Privacy Policy',
                trailing: Icon(Icons.open_in_new_rounded, size: 18, color: c.muted),
                onTap: () => openWebPage(Business.privacyPolicyUrl),
              ),
              ListRow(
                icon: Icons.description_outlined,
                title: 'Terms & Conditions',
                trailing: Icon(Icons.open_in_new_rounded, size: 18, color: c.muted),
                onTap: () => openWebPage(Business.termsUrl),
              ),
              ListRow(
                icon: Icons.language_rounded,
                title: 'Developed by ${Business.developerBrand}',
                subtitle: Uri.parse(Business.developerUrl).host,
                trailing: Icon(Icons.open_in_new_rounded, size: 18, color: c.muted),
                onTap: () => launchUrl(_website, mode: LaunchMode.externalApplication),
              ),
            ],
          ),
          const SizedBox(height: Space.xl),
          Center(child: Text('${Business.productName} version 0.1.0', style: t.bodySmall)),
          const SizedBox(height: 2),
          Center(
            child: Text(
              'Operated by ${Business.operatorName} (${Business.developerBrand})',
              textAlign: TextAlign.center,
              style: t.bodySmall,
            ),
          ),
        ],
      ),
    );
  }
}
