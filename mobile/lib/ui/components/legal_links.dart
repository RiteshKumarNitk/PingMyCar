import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/business.dart';
import '../theme.dart';

/// Opens one of the website's legal pages in the browser.
Future<void> openWebPage(String url) => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);

/// Sign-in consent line: age requirement plus Terms and Privacy links. Shown
/// under "Continue with Google" because the first sign-in creates the account.
/// The links are real buttons (48dp targets, screen-reader friendly), not
/// tappable spans.
class LegalConsent extends StatelessWidget {
  const LegalConsent({super.key});

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final c = AppColors.of(context);
    final style = t.bodySmall?.copyWith(color: c.muted);
    final link = TextButton.styleFrom(
      padding: const EdgeInsets.symmetric(horizontal: 6),
      minimumSize: const Size(48, 48),
      textStyle: t.bodySmall?.copyWith(fontWeight: FontWeight.w600, decoration: TextDecoration.underline),
    );
    return Column(
      children: [
        Text(
          'By continuing, you confirm you are ${Business.minimumAge} or older and agree to the',
          textAlign: TextAlign.center,
          style: style,
        ),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            TextButton(style: link, onPressed: () => openWebPage(Business.termsUrl), child: const Text('Terms & Conditions')),
            Text('and', style: style),
            TextButton(style: link, onPressed: () => openWebPage(Business.privacyPolicyUrl), child: const Text('Privacy Policy')),
          ],
        ),
      ],
    );
  }
}
