import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../providers.dart';
import '../components/components.dart';

/// Profile: the Google identity from the backend session + settings entry
/// points. No phone/OTP settings exist — owners sign in with Google only.
class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  bool _signingOut = false;

  /// Guest: end the demo session and go back to sign-in (no confirmation
  /// needed — there's nothing to lose).
  Future<void> _endDemo() async {
    if (_signingOut) return;
    setState(() => _signingOut = true);
    await ref.read(authControllerProvider.notifier).signOut();
  }

  Future<void> _signOut() async {
    final confirmed = await confirmDialog(
      context,
      title: 'Log out?',
      message: 'You\'ll need to continue with Google again. This device will stop receiving notifications.',
      confirmLabel: 'Log out',
      icon: Icons.logout_rounded,
    );
    if (!confirmed || !mounted || _signingOut) return;
    setState(() => _signingOut = true);
    await ref.read(authControllerProvider.notifier).signOut();
    // The router redirects to sign-in; no need to reset state here.
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final auth = ref.watch(authControllerProvider);
    if (auth.isGuest) return _guest(context);
    final user = auth.user;
    final name = user?.hasRealName == true ? user!.name : 'OwnerPing owner';
    final initial = name.isNotEmpty ? name[0].toUpperCase() : '?';
    final email = user?.email ?? '';

    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(
        padding: Layout.page(context),
        children: [
          // The Google account, on a navy section like Home's overview.
          NavyPanel(
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(2),
                  decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c.cyan.withValues(alpha: 0.7), width: 2)),
                  child: CircleAvatar(
                    radius: 30,
                    backgroundColor: c.primary,
                    foregroundImage: user?.image != null ? NetworkImage(user!.image!) : null,
                    child: Text(initial, style: t.headlineSmall?.copyWith(color: c.onPrimary)),
                  ),
                ),
                const SizedBox(width: Space.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(name, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.titleLarge?.copyWith(color: c.onNavy)),
                      if (email.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(email, maxLines: 2, overflow: TextOverflow.ellipsis, style: t.bodyMedium?.copyWith(color: AppColors.navMuted)),
                      ],
                      const SizedBox(height: Space.sm),
                      _OnNavyPill(icon: Icons.verified_outlined, label: 'Signed in with Google'),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: Space.sm),
          const PrivacyLabel('Your contact details are never shared with visitors.', icon: Icons.shield_outlined),
          const SizedBox(height: Space.xl),
          const SectionHeader(title: 'Settings'),
          ListGroup(
            children: [
              ListRow(
                icon: Icons.badge_outlined,
                title: 'Name & photo',
                subtitle: 'Your name, preferred name and photo',
                onTap: () => context.push('/settings/identity'),
              ),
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
              ListRow(
                icon: Icons.sell_outlined,
                title: 'Stickers',
                subtitle: 'Designs, sizes and printing',
                onTap: () => context.push('/stickers'),
              ),
              ListRow(
                icon: Icons.manage_accounts_outlined,
                title: 'Account',
                subtitle: 'Google account and app info',
                onTap: () => context.push('/settings'),
              ),
            ],
          ),
          const SizedBox(height: Space.xl),
          AppButton(
            label: 'Log out',
            icon: Icons.logout_rounded,
            variant: AppButtonVariant.secondary,
            loading: _signingOut,
            onPressed: _signOut,
          ),
        ],
      ),
    );
  }
}

extension on _ProfileScreenState {
  /// Demo profile: no personal data, nothing editable, a clear way to sign in
  /// for real or leave the demo.
  Widget _guest(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(
        padding: Layout.page(context),
        children: [
          NavyPanel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    IconBadge(Icons.visibility_outlined, size: 52, color: c.cyan, background: c.onNavy.withValues(alpha: 0.10)),
                    const SizedBox(width: Space.md),
                    Expanded(child: Text('Guest / Demo Account', style: t.titleLarge?.copyWith(color: c.onNavy))),
                  ],
                ),
                const SizedBox(height: Space.sm),
                Text(
                  "You're exploring OwnerPing with sample data. Nothing you see belongs to a real owner.",
                  style: t.bodyMedium?.copyWith(color: AppColors.navMuted),
                ),
                const SizedBox(height: Space.md),
                AppButton(label: 'Sign in with Google', icon: Icons.login_rounded, loading: _signingOut, onPressed: _endDemo),
              ],
            ),
          ),
          const SizedBox(height: Space.sm),
          Text(
            'Sign in to add your own vehicles, get your QR stickers and receive messages.',
            textAlign: TextAlign.center,
            style: t.bodySmall,
          ),
          const SizedBox(height: Space.xl),
          const SectionHeader(title: 'Explore'),
          ListGroup(
            children: [
              ListRow(
                icon: Icons.shield_outlined,
                title: 'Privacy',
                subtitle: 'What visitors can and cannot see',
                onTap: () => context.push('/settings/privacy'),
              ),
              ListRow(
                icon: Icons.sell_outlined,
                title: 'Stickers',
                subtitle: 'Designs, sizes and printing',
                onTap: () => context.push('/stickers'),
              ),
              ListRow(
                icon: Icons.info_outline_rounded,
                title: 'About',
                subtitle: 'App info and contact',
                onTap: () => context.push('/settings'),
              ),
            ],
          ),
          const SizedBox(height: Space.xl),
          AppButton(
            label: 'Exit demo',
            icon: Icons.logout_rounded,
            variant: AppButtonVariant.secondary,
            onPressed: _signingOut ? null : _endDemo,
          ),
        ],
      ),
    );
  }
}

/// A small status pill on a navy section (e.g. "Signed in with Google").
class _OnNavyPill extends StatelessWidget {
  const _OnNavyPill({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: c.cyan.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(Radii.pill),
        border: Border.all(color: c.cyan.withValues(alpha: 0.35)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: c.cyan),
          const SizedBox(width: 6),
          Flexible(child: Text(label, style: t.labelMedium?.copyWith(color: c.cyan))),
        ],
      ),
    );
  }
}
