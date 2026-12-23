import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../config.dart';
import '../../core/api_error.dart';
import '../../providers.dart';
import '../components/components.dart';

/// The sign-in surface. Owners: Continue with Google (the only owner
/// sign-in; no OTP, no password, no magic link). Anyone else — e.g. an app
/// reviewer — can Continue as Guest: a server-issued, read-only demo session
/// on sample data, never an owner account.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  bool _loading = false;
  bool _guestLoading = false;
  String? _error;

  Future<void> _continueAsGuest() async {
    setState(() {
      _guestLoading = true;
      _error = null;
    });
    try {
      await ref.read(authControllerProvider.notifier).continueAsGuest();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _guestLoading = false;
        _error = e is ApiException ? e.message : "Couldn't start the demo. Please try again.";
      });
    }
  }

  Future<void> _signIn() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(authControllerProvider.notifier).signInWithGoogle();
    } catch (e) {
      setState(() {
        _loading = false;
        _error = e is ApiException
            ? e.message
            : e is Exception && e.toString().startsWith('Exception: ')
                ? e.toString().substring(11)
                : 'Sign-in failed (${e.runtimeType}). Please try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    final pad = MediaQuery.paddingOf(context);
    final side = Layout.side(context) + Space.xs;
    // Navy above (what OwnerPing does), light below (how to start).
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: constraints.maxHeight),
              child: IntrinsicHeight(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    NavyPanel(
                      borderRadius: const BorderRadius.vertical(bottom: Radius.circular(Radii.xxl)),
                      padding: EdgeInsets.fromLTRB(side, pad.top + Space.lg, side, Space.xl),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const BrandLogo(markSize: 36, inverse: true),
                          const SizedBox(height: Space.xxl),
                          // A headline is large already: it grows with the
                          // text size up to 1.4×, so sign-in stays near.
                          MediaQuery.withClampedTextScaling(
                            maxScaleFactor: 1.4,
                            child: Text(
                              'Get messages about your vehicle without sharing your number.',
                              style: t.headlineMedium?.copyWith(color: c.onNavy),
                            ),
                          ),
                          const SizedBox(height: Space.sm),
                          Text(
                            'People who scan your QR sticker can message you privately. You reply from here.',
                            style: t.bodyLarge?.copyWith(color: AppColors.navMuted),
                          ),
                          // Decorative: left out at large text sizes.
                          if (!Layout.largeText(context)) ...[
                            const SizedBox(height: Space.lg),
                            const _PingPreview(),
                          ],
                        ],
                      ),
                    ),
                    const Spacer(),
                    Padding(
                      padding: EdgeInsets.fromLTRB(side, Space.xl, side, 0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (!AppConfig.googleConfigured) ...[
                            const InfoBanner(
                              "Google sign-in isn't configured for this build. Run:\n"
                              'flutter run --dart-define=PINGMYCAR_GOOGLE_CLIENT_ID=<web-client-id>\n'
                              'See mobile/lib/config.dart for the full setup.',
                              tone: BannerTone.warning,
                              icon: Icons.build_outlined,
                            ),
                            const SizedBox(height: Space.md),
                          ],
                          _GoogleButton(loading: _loading, onPressed: _guestLoading ? () {} : _signIn),
                          const SizedBox(height: Space.xs),
                          // The demo is a quiet text link, not a second big button,
                          // so owners don't land in demo mode by mistake.
                          Center(
                            child: TextButton.icon(
                              onPressed: _loading || _guestLoading ? null : _continueAsGuest,
                              icon: _guestLoading
                                  ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                                  : const Icon(Icons.visibility_outlined, size: 18),
                              label: Text(
                                'Just looking? Explore the demo',
                                semanticsLabel: 'Continue as Guest: explore OwnerPing with demo data, no account needed',
                              ),
                            ),
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: Space.sm),
                            InfoBanner(_error!, tone: BannerTone.danger),
                          ],
                          const SizedBox(height: Space.md),
                          const PrivacyLabel('Your contact details are never shared with visitors.', center: true),
                          const SizedBox(height: Space.sm),
                          const LegalConsent(),
                        ],
                      ),
                    ),
                    const Spacer(),
                    Padding(
                      padding: EdgeInsets.fromLTRB(side, Space.xl, side, Space.lg + pad.bottom),
                      child: Text(
                        "Scanned a sticker? Visitors don't need this app — just send your message from the page that opened.",
                        textAlign: TextAlign.center,
                        style: t.bodySmall,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// What OwnerPing does, in one picture: a sticker's QR on the left, the
/// private message it brings on the right, with the cyan ping. Decorative —
/// the headline above says the same in words.
class _PingPreview extends StatelessWidget {
  const _PingPreview();

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    return ExcludeSemantics(
      child: GlassPanel(
        padding: const EdgeInsets.all(Space.sm),
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.md)),
              child: Icon(Icons.qr_code_2_rounded, size: 34, color: c.navy),
            ),
            const SizedBox(width: Space.sm),
            Expanded(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: Space.sm, vertical: 10),
                decoration: BoxDecoration(
                  color: c.onNavy.withValues(alpha: 0.08),
                  borderRadius: const BorderRadius.only(
                    topLeft: Radius.circular(Radii.sm / 2),
                    topRight: Radius.circular(Radii.lg),
                    bottomLeft: Radius.circular(Radii.lg),
                    bottomRight: Radius.circular(Radii.lg),
                  ),
                  border: Border.all(color: Glass.edge),
                ),
                child: Row(
                  children: [
                    const PingDot(count: 1, size: 8),
                    const SizedBox(width: Space.xs),
                    Expanded(
                      child: Text(
                        'Your lights are on',
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: t.bodyMedium?.copyWith(color: c.onNavy, fontWeight: FontWeight.w500),
                      ),
                    ),
                    const SizedBox(width: Space.xs),
                    Text('now', style: t.bodySmall?.copyWith(color: AppColors.navMuted)),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Primary owner CTA — Google is the only owner sign-in.
class _GoogleButton extends StatelessWidget {
  const _GoogleButton({required this.loading, required this.onPressed});

  final bool loading;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Semantics(
      button: true,
      label: loading ? 'Signing in with Google' : 'Continue with Google',
      excludeSemantics: true,
      child: FilledButton(
        onPressed: loading ? null : onPressed,
        style: FilledButton.styleFrom(
          minimumSize: const Size.fromHeight(56),
          disabledBackgroundColor: c.primary.withValues(alpha: 0.7),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 28,
              height: 28,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(7)),
              child: loading
                  ? SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: c.primaryInk))
                  : const _GoogleG(),
            ),
            const SizedBox(width: Space.sm),
            Flexible(
              // Wraps onto a second line at large text sizes, never cut off.
              child: Text(
                loading ? 'Signing in…' : 'Continue with Google',
                maxLines: 2,
                textAlign: TextAlign.center,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Google's four-color G, drawn inline (no asset dependency).
class _GoogleG extends StatelessWidget {
  const _GoogleG();

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 20,
      height: 20,
      child: CustomPaint(painter: _GoogleGPainter()),
    );
  }
}

class _GoogleGPainter extends CustomPainter {
  // Google brand colors — must stay exact (brand asset, not theme colors).
  static const _blue = Color(0xFF4285F4);
  static const _green = Color(0xFF34A853);
  static const _yellow = Color(0xFFFBBC05);
  static const _red = Color(0xFFEA4335);

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 24;
    final stroke = 4.2 * s;
    final center = Offset(12 * s, 12 * s);
    final rect = Rect.fromCircle(center: center, radius: 9 * s);
    Paint arc(Color color) => Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke;
    double deg(double d) => d * 3.1415926535 / 180;

    // Ring segments (angles clockwise from 3 o'clock), open at the upper right.
    canvas.drawArc(rect, deg(-150), deg(108), false, arc(_red));
    canvas.drawArc(rect, deg(150), deg(60), false, arc(_yellow));
    canvas.drawArc(rect, deg(45), deg(105), false, arc(_green));
    canvas.drawArc(rect, deg(0), deg(46), false, arc(_blue));
    // Blue crossbar from the center to the ring's right edge.
    canvas.drawRect(
      Rect.fromLTRB(12 * s, 12 * s - stroke / 2, 12 * s + 9 * s + stroke / 2, 12 * s + stroke / 2),
      Paint()..color = _blue,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
