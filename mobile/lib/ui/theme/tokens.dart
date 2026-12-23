import 'dart:math' as math;

import 'package:flutter/material.dart';

/// OwnerPing design tokens — the ONLY place colors, spacing, radii, layout
/// and elevation are defined. Screens read them through [AppColors.of] /
/// Theme.of(context); no screen hardcodes a color.
///
/// The system is "premium hybrid automotive": a minimal light UI (cool
/// off-white page, white cards, ink text) with deep-navy sections for
/// overviews and chrome (Home's vehicle stages, the profile header, sign-in, the
/// floating tab dock), electric blue #2563EB for actions and selection, and
/// cyan #20C5C5 for the "ping" — anything live or unread. Navy sections glow
/// softly (blue top-right, cyan bottom-left) and hold frosted glass panels.
///
/// Roles: green is reserved for success/active status, amber for warnings,
/// red for errors and destructive actions. Brand blue, teal, amber and red
/// are the website's values; the neutrals follow the app palette (#F4F7FB
/// page, #172033 text, #0B1730 navy) — within a few RGB units of the web's.
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.navy,
    required this.navyTop,
    required this.onNavy,
    required this.primary,
    required this.onPrimary,
    required this.primaryInk,
    required this.primarySoft,
    required this.accent,
    required this.cyan,
    required this.comm,
    required this.commSoft,
    required this.success,
    required this.successSoft,
    required this.warning,
    required this.warningSoft,
    required this.danger,
    required this.dangerSoft,
    required this.background,
    required this.surface,
    required this.surface2,
    required this.border,
    required this.inputBorder,
    required this.ink,
    required this.slate,
    required this.muted,
    required this.skeleton,
  });

  /// Deep navy — premium sections, the tab dock, snackbars. Same in both
  /// themes: it is the brand's chrome, not a page colour.
  final Color navy;

  /// Logo-tile glow — the lit corner of every navy gradient.
  final Color navyTop;
  final Color onNavy;

  /// Electric blue — filled buttons, selection, focus.
  final Color primary;

  /// Text/icons on [primary] (white, AA or better).
  final Color onPrimary;

  /// Blue for text, links and icons on page surfaces (AA contrast).
  final Color primaryInk;
  final Color primarySoft;

  /// Electric blue for text and active states ON NAVY (tab labels, links on navy).
  final Color accent;

  /// The "ping": live dots, unread counts, ripples, glows. A fill or a mark,
  /// never body text on a light surface (it is too light there) — put navy
  /// text on it ([onCyan]), or use [comm] for teal text.
  final Color cyan;

  /// Communication text and icons: the AA-safe teal of the same hue as
  /// [cyan] (dark teal on light pages, light teal on dark ones).
  final Color comm;
  final Color commSoft;

  final Color success;
  final Color successSoft;
  final Color warning;
  final Color warningSoft;
  final Color danger;
  final Color dangerSoft;

  final Color background;

  /// Cards and sheets (white on the light theme).
  final Color surface;

  /// Inset panels, skeleton base, segmented tracks.
  final Color surface2;
  final Color border;
  final Color inputBorder;

  /// Text: primary ink, secondary slate, tertiary muted.
  final Color ink;
  final Color slate;
  final Color muted;
  final Color skeleton;

  /// Inactive items on navy (tab labels, glass captions) — ≥5:1 on navy,
  /// even where the dock's glass lets light content show through.
  static const navMuted = Color(0xFFA3B1CC);

  /// Text on a [comm] fill: white on the light theme's dark teal, navy on
  /// the dark theme's light teal — AA either way.
  Color get onComm => comm.computeLuminance() > 0.3 ? navy : Colors.white;

  /// Text on a [cyan] fill (unread counts, the tab badge): navy, 8:1.
  Color get onCyan => navy;

  /// Navy section fill: lit at the top-left like the logo tile, settling
  /// into deep navy.
  LinearGradient get navyGradient => LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color.lerp(navyTop, navy, 0.2)!, navy],
      );

  /// The website's brand values (app/globals.css) for blue, teal, amber and
  /// red; neutrals from the app palette. See the colour table in
  /// docs/DEVELOPMENT_GUIDE.md.
  static const light = AppColors(
    navy: Color(0xFF0B1730),
    navyTop: Color(0xFF1A3A6E),
    onNavy: Color(0xFFFFFFFF),
    primary: Color(0xFF2563EB),
    onPrimary: Color(0xFFFFFFFF),
    primaryInk: Color(0xFF1D4ED8),
    primarySoft: Color(0xFFE1F0FF),
    accent: Color(0xFF6EA8FF),
    cyan: Color(0xFF20C5C5),
    comm: Color(0xFF007980),
    commSoft: Color(0xFFDAF7F8),
    success: Color(0xFF137D41),
    successSoft: Color(0xFFD9FAE3),
    warning: Color(0xFF985B0B),
    warningSoft: Color(0xFFFFF2CE),
    danger: Color(0xFFCC2827),
    dangerSoft: Color(0xFFFFE9E6),
    background: Color(0xFFF4F7FB),
    surface: Color(0xFFFFFFFF),
    surface2: Color(0xFFECF1F7),
    border: Color(0xFFDEE3EA),
    inputBorder: Color(0xFFCED5DD),
    ink: Color(0xFF172033),
    slate: Color(0xFF4A5568),
    muted: Color(0xFF586474),
    skeleton: Color(0xFFE3E8F0),
  );

  /// Night panel: navy-black page, raised navy surfaces, light text.
  static const dark = AppColors(
    navy: Color(0xFF0B1730),
    navyTop: Color(0xFF1A3A6E),
    onNavy: Color(0xFFFFFFFF),
    primary: Color(0xFF2563EB),
    onPrimary: Color(0xFFFFFFFF),
    primaryInk: Color(0xFF8AB4FF),
    primarySoft: Color(0xFF15264A),
    accent: Color(0xFF7CB4FF),
    cyan: Color(0xFF20C5C5),
    comm: Color(0xFF5ECBCB),
    commSoft: Color(0xFF082C30),
    success: Color(0xFF4CCB7E),
    successSoft: Color(0xFF10291C),
    warning: Color(0xFFF0B54A),
    warningSoft: Color(0xFF2D2310),
    danger: Color(0xFFF2766E),
    dangerSoft: Color(0xFF331719),
    background: Color(0xFF070E1E),
    surface: Color(0xFF0F1A31),
    surface2: Color(0xFF16233F),
    border: Color(0xFF213155),
    inputBorder: Color(0xFF2C3D63),
    ink: Color(0xFFE8EDF5),
    slate: Color(0xFFAAB5C6),
    muted: Color(0xFF7F8BA0),
    skeleton: Color(0xFF1B2742),
  );

  static AppColors of(BuildContext context) => Theme.of(context).extension<AppColors>()!;

  @override
  AppColors copyWith() => this;

  @override
  AppColors lerp(ThemeExtension<AppColors>? other, double t) {
    if (other is! AppColors) return this;
    Color l(Color a, Color b) => Color.lerp(a, b, t)!;
    return AppColors(
      navy: l(navy, other.navy),
      navyTop: l(navyTop, other.navyTop),
      onNavy: l(onNavy, other.onNavy),
      primary: l(primary, other.primary),
      onPrimary: l(onPrimary, other.onPrimary),
      primaryInk: l(primaryInk, other.primaryInk),
      primarySoft: l(primarySoft, other.primarySoft),
      accent: l(accent, other.accent),
      cyan: l(cyan, other.cyan),
      comm: l(comm, other.comm),
      commSoft: l(commSoft, other.commSoft),
      success: l(success, other.success),
      successSoft: l(successSoft, other.successSoft),
      warning: l(warning, other.warning),
      warningSoft: l(warningSoft, other.warningSoft),
      danger: l(danger, other.danger),
      dangerSoft: l(dangerSoft, other.dangerSoft),
      background: l(background, other.background),
      surface: l(surface, other.surface),
      surface2: l(surface2, other.surface2),
      border: l(border, other.border),
      inputBorder: l(inputBorder, other.inputBorder),
      ink: l(ink, other.ink),
      slate: l(slate, other.slate),
      muted: l(muted, other.muted),
      skeleton: l(skeleton, other.skeleton),
    );
  }
}

/// Frosted glass on navy (the readings on Home's vehicle stages, the tab dock): a faint
/// white fill, a hairline edge and a backdrop blur. Navy is the same in both
/// themes, so these are too.
abstract final class Glass {
  static const fill = Color(0x14FFFFFF); // 8% white
  static const edge = Color(0x26FFFFFF); // 15% white
  static const divider = Color(0x1FFFFFFF); // 12% white
  static const double blur = 16;
}

/// 4-pt spacing scale.
abstract final class Space {
  static const xxs = 4.0;
  static const xs = 8.0;
  static const sm = 12.0;
  static const md = 16.0;
  static const lg = 20.0;
  static const xl = 24.0;
  static const xxl = 32.0;

  /// Default horizontal page gutter (see [Layout.gutter] for the responsive one).
  static const page = 20.0;
}

/// Corner radii, by rank: the bigger the surface, the rounder.
abstract final class Radii {
  static const sm = 8.0;
  static const md = 10.0; // buttons, inputs — the website's rounded-[10px]
  static const lg = 16.0; // cards, glass panels
  static const xl = 24.0; // dialogs, sheets, the QR card, the tab dock
  static const xxl = 28.0; // navy sections
  static const pill = 999.0;
}

/// Minimum touch target (Material/WCAG).
const double kMinTouch = 48;

/// Responsive page layout. Three width classes — compact (< 360, small
/// phones), regular, expanded (≥ 600: tablets, foldables, landscape) — set
/// the gutter; on expanded screens content stays a readable column, centred.
abstract final class Layout {
  static const compactWidth = 360.0;
  static const expandedWidth = 600.0;
  static const maxContentWidth = 640.0;

  static double gutter(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    if (w < compactWidth) return Space.md;
    if (w >= expandedWidth) return Space.xl;
    return Space.page;
  }

  /// Side padding that keeps content within [maxContentWidth], centred.
  static double side(BuildContext context) =>
      math.max(gutter(context), (MediaQuery.sizeOf(context).width - maxContentWidth) / 2);

  /// Padding for a scrolling page. The bottom adds the inherited bottom
  /// padding — the floating tab dock on tab screens, the system gesture bar
  /// elsewhere — so the last item can always scroll clear of both.
  static EdgeInsets page(BuildContext context, {double top = Space.xs, double bottom = Space.xxl}) {
    final s = side(context);
    return EdgeInsets.fromLTRB(s, top, s, bottom + MediaQuery.paddingOf(context).bottom);
  }

  /// The user's text size is 130% or more: rows that sit side by side at
  /// the default size stack instead of truncating.
  static bool largeText(BuildContext context) => MediaQuery.textScalerOf(context).scale(10) >= 13;
}

abstract final class Shadows {
  /// Flat cards: the hairline border carries the separation, as on the
  /// website's .surface — a card uses a border or a shadow, never both.
  /// Kept as a hook so every card can be lifted again in one place.
  static List<BoxShadow> card(BuildContext context) => const [];

  /// Things that float over the page: the QR card, the visitor preview.
  static List<BoxShadow> raised(BuildContext context) => Theme.of(context).brightness == Brightness.dark
      ? const []
      : const [BoxShadow(color: Color(0x1A152033), blurRadius: 16, offset: Offset(0, 6), spreadRadius: -6)];

  /// The floating tab dock and the light-page navy sections.
  static const navy = [BoxShadow(color: Color(0x380B1730), blurRadius: 24, offset: Offset(0, 10), spreadRadius: -8)];
}

/// Fast, professional motion; collapses to zero when the OS asks for
/// reduced motion.
abstract final class Motion {
  static const fast = Duration(milliseconds: 150);
  static const medium = Duration(milliseconds: 220);

  /// Largest reveal (success moments). Nothing in the app runs longer,
  /// except the one-off "new item" highlight fade and the ping.
  static const slow = Duration(milliseconds: 320);

  /// The cyan ping ripple around the unread count — once, when there is
  /// something new.
  static const ping = Duration(milliseconds: 1200);

  /// Things arriving ease out; things leaving ease in (and go faster).
  static const Curve enter = Curves.easeOutCubic;
  static const Curve exit = Curves.easeInCubic;

  /// List entrance: gap between items, and how many items get a delay.
  static const staggerStep = Duration(milliseconds: 35);
  static const maxStagger = 6;

  static Duration of(BuildContext context, Duration d) =>
      MediaQuery.maybeDisableAnimationsOf(context) == true ? Duration.zero : d;
}

/// QR rendering colors — fixed in both themes. A QR must stay dark-on-light
/// with high contrast to scan reliably, so it never follows dark mode.
abstract final class QrColors {
  static const paper = Color(0xFFFFFFFF);
  static const ink = Color(0xFF152033);
  static const placeholder = Color(0xFF7B8698);
}
