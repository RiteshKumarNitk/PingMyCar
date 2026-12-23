import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'theme/tokens.dart';

export 'theme/tokens.dart';

/// OwnerPing theme — "premium hybrid automotive" (see [AppColors]): a
/// minimal light UI, or its night-panel dark twin, with deep-navy sections,
/// electric-blue actions and a cyan ping for anything live. Built entirely
/// from tokens; light and dark share one builder, so every component style
/// is defined once.
class AppTheme {
  /// The brand typeface — Inter, a Google Font, bundled in assets/fonts so
  /// it works offline and never calls a font server.
  static const fontFamily = 'Inter';

  static ThemeData light() => _build(AppColors.light, Brightness.light);
  static ThemeData dark() => _build(AppColors.dark, Brightness.dark);

  /// Type hierarchy: Display › Headline › Title › Body › Label › Caption
  /// (bodySmall), Inter throughout — the website's typeface, so both read
  /// the same. Display and headlines are tight and heavy (the "instrument"
  /// voice: numbers, names); body copy is relaxed. Tracking is 0 unless a
  /// style sets it, as on the web: the Material 3 defaults (+0.1 to +0.5)
  /// were made for Roboto and make Inter look loose (ThemeData fills any
  /// null letterSpacing from them). Numbers that line up in columns use
  /// tabular figures at the call site.
  static TextTheme _text(AppColors c) {
    const base = TextStyle(fontFamily: fontFamily, letterSpacing: 0, leadingDistribution: TextLeadingDistribution.even);
    return TextTheme(
      displaySmall: base.copyWith(fontSize: 36, height: 1.1, fontWeight: FontWeight.w700, letterSpacing: -1.0, color: c.ink),
      headlineMedium: base.copyWith(fontSize: 26, height: 1.2, fontWeight: FontWeight.w700, letterSpacing: -0.6, color: c.ink),
      headlineSmall: base.copyWith(fontSize: 21, height: 1.25, fontWeight: FontWeight.w600, letterSpacing: -0.3, color: c.ink),
      titleLarge: base.copyWith(fontSize: 18, height: 1.3, fontWeight: FontWeight.w600, letterSpacing: -0.2, color: c.ink),
      titleMedium: base.copyWith(fontSize: 16, height: 1.35, fontWeight: FontWeight.w600, color: c.ink),
      titleSmall: base.copyWith(fontSize: 14, height: 1.35, fontWeight: FontWeight.w600, color: c.ink),
      bodyLarge: base.copyWith(fontSize: 16, height: 1.5, fontWeight: FontWeight.w400, color: c.ink),
      bodyMedium: base.copyWith(fontSize: 14, height: 1.45, fontWeight: FontWeight.w400, color: c.slate),
      bodySmall: base.copyWith(fontSize: 12, height: 1.4, fontWeight: FontWeight.w400, color: c.muted),
      labelLarge: base.copyWith(fontSize: 15, height: 1.2, fontWeight: FontWeight.w600),
      labelMedium: base.copyWith(fontSize: 13, height: 1.25, fontWeight: FontWeight.w500, color: c.slate),
      labelSmall: base.copyWith(fontSize: 11, height: 1.2, fontWeight: FontWeight.w600, letterSpacing: 0.3, color: c.muted),
    );
  }

  static ThemeData _build(AppColors c, Brightness brightness) {
    final scheme = ColorScheme(
      brightness: brightness,
      primary: c.primary,
      onPrimary: c.onPrimary,
      primaryContainer: c.primarySoft,
      onPrimaryContainer: c.primaryInk,
      secondary: c.comm,
      onSecondary: c.onComm,
      secondaryContainer: c.commSoft,
      onSecondaryContainer: c.comm,
      tertiary: c.navy,
      onTertiary: c.onNavy,
      error: c.danger,
      onError: Colors.white,
      errorContainer: c.dangerSoft,
      onErrorContainer: c.danger,
      surface: c.surface,
      onSurface: c.ink,
      onSurfaceVariant: c.slate,
      surfaceContainerLowest: c.surface,
      surfaceContainerLow: c.surface,
      surfaceContainer: c.surface2,
      surfaceContainerHigh: c.surface2,
      surfaceContainerHighest: c.surface2,
      outline: c.inputBorder,
      outlineVariant: c.border,
      shadow: const Color(0xFF000000),
      scrim: const Color(0xFF000000),
      inverseSurface: c.navy,
      onInverseSurface: c.onNavy,
      inversePrimary: c.accent,
    );
    // Merged onto the platform typography so every style handed to a
    // component theme is complete; the family is Inter throughout.
    final platform = Typography.material2021(platform: defaultTargetPlatform);
    final text = (brightness == Brightness.light ? platform.black : platform.white).merge(_text(c));
    final buttonShape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.md));
    // 52 for primary actions; AppButton's compact size is 48 (= kMinTouch).
    const buttonSize = Size(64, 52);

    OutlineInputBorder inputBorder(Color color, [double width = 1]) => OutlineInputBorder(
          borderRadius: BorderRadius.circular(Radii.md),
          borderSide: BorderSide(color: color, width: width),
        );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      fontFamily: fontFamily,
      textTheme: text,
      scaffoldBackgroundColor: c.background,
      canvasColor: c.background,
      extensions: [c],
      splashFactory: InkRipple.splashFactory,
      visualDensity: VisualDensity.standard,
      materialTapTargetSize: MaterialTapTargetSize.padded,
      pageTransitionsTheme: const PageTransitionsTheme(builders: {
        TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
      }),
      appBarTheme: AppBarTheme(
        backgroundColor: c.background,
        surfaceTintColor: Colors.transparent,
        foregroundColor: c.ink,
        elevation: 0,
        scrolledUnderElevation: 0.5,
        shadowColor: c.border,
        centerTitle: false,
        titleSpacing: Space.page,
        titleTextStyle: text.titleLarge,
      ),
      cardTheme: CardThemeData(
        color: c.surface,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(Radii.lg),
          side: BorderSide(color: c.border),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: c.primary,
          foregroundColor: c.onPrimary,
          disabledBackgroundColor: c.primary.withValues(alpha: 0.4),
          disabledForegroundColor: c.onPrimary.withValues(alpha: 0.7),
          minimumSize: buttonSize,
          padding: const EdgeInsets.symmetric(horizontal: Space.lg),
          textStyle: text.labelLarge,
          shape: buttonShape,
          elevation: 0,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: c.ink,
          backgroundColor: c.surface,
          minimumSize: buttonSize,
          padding: const EdgeInsets.symmetric(horizontal: Space.lg),
          side: BorderSide(color: c.inputBorder),
          textStyle: text.labelLarge,
          shape: buttonShape,
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: c.primaryInk,
          minimumSize: const Size(kMinTouch, kMinTouch),
          textStyle: text.labelLarge?.copyWith(fontSize: 14),
          shape: buttonShape,
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(minimumSize: const Size(kMinTouch, kMinTouch)),
      ),
      // Pill chips (filters, quick replies, vehicle type). Selection is a
      // soft blue fill with blue text — never colour alone: the label stays.
      chipTheme: ChipThemeData(
        backgroundColor: c.surface,
        selectedColor: c.primarySoft,
        disabledColor: c.surface2,
        side: BorderSide(color: c.border),
        shape: const StadiumBorder(),
        showCheckmark: false,
        labelStyle: text.labelMedium?.copyWith(color: c.ink),
        secondaryLabelStyle: text.labelMedium?.copyWith(color: c.primaryInk, fontWeight: FontWeight.w600),
        padding: const EdgeInsets.symmetric(horizontal: Space.xs, vertical: 6),
        iconTheme: IconThemeData(color: c.slate, size: 18),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: c.surface,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
        border: inputBorder(c.inputBorder),
        enabledBorder: inputBorder(c.inputBorder),
        focusedBorder: inputBorder(c.primary, 2),
        errorBorder: inputBorder(c.danger),
        focusedErrorBorder: inputBorder(c.danger, 2),
        disabledBorder: inputBorder(c.border),
        labelStyle: text.bodyMedium,
        floatingLabelStyle: text.bodyMedium?.copyWith(color: c.primaryInk, fontWeight: FontWeight.w500),
        hintStyle: text.bodyMedium?.copyWith(color: c.muted),
        helperStyle: text.bodySmall,
        errorStyle: text.bodySmall?.copyWith(color: c.danger),
        prefixIconColor: c.muted,
        suffixIconColor: c.muted,
      ),
      // The tab dock (PrimaryBottomNavigation) is navy glass in both modes:
      // white active icon on an electric-blue glass pill, electric-blue active
      // label, blue-grey inactive items.
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        shadowColor: Colors.transparent,
        indicatorColor: c.accent.withValues(alpha: 0.2),
        indicatorShape: const StadiumBorder(),
        elevation: 0,
        height: 64,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        iconTheme: WidgetStateProperty.resolveWith(
          (s) => IconThemeData(size: 24, color: s.contains(WidgetState.selected) ? c.onNavy : AppColors.navMuted),
        ),
        labelTextStyle: WidgetStateProperty.resolveWith(
          (s) => text.labelMedium?.copyWith(
            fontSize: 12,
            color: s.contains(WidgetState.selected) ? c.accent : AppColors.navMuted,
            fontWeight: s.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w500,
          ),
        ),
      ),
      // The ping: cyan with navy text, wherever a count appears.
      badgeTheme: BadgeThemeData(
        backgroundColor: c.cyan,
        textColor: c.onCyan,
        textStyle: text.labelSmall?.copyWith(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0),
      ),
      listTileTheme: ListTileThemeData(
        iconColor: c.slate,
        textColor: c.ink,
        minVerticalPadding: 12,
        contentPadding: const EdgeInsets.symmetric(horizontal: Space.md),
        titleTextStyle: text.titleSmall?.copyWith(fontWeight: FontWeight.w500, fontSize: 15),
        subtitleTextStyle: text.bodySmall?.copyWith(color: c.slate, fontSize: 13),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.white : null),
        trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.success : null),
        trackOutlineColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.transparent : null),
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? c.primary : null),
        checkColor: WidgetStatePropertyAll(c.onPrimary),
        side: BorderSide(color: c.inputBorder, width: 1.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(
          backgroundColor: c.surface,
          selectedBackgroundColor: c.primarySoft,
          selectedForegroundColor: c.primaryInk,
          foregroundColor: c.slate,
          side: BorderSide(color: c.border),
          textStyle: text.labelMedium?.copyWith(fontWeight: FontWeight.w600),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: c.navy,
        contentTextStyle: text.bodyMedium?.copyWith(color: c.onNavy),
        actionTextColor: c.accent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(Radii.md + 2),
          side: const BorderSide(color: Glass.edge),
        ),
        insetPadding: const EdgeInsets.fromLTRB(Space.md, 0, Space.md, Space.md),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: c.surface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.xl)),
        titleTextStyle: text.titleLarge,
        contentTextStyle: text.bodyMedium,
        actionsPadding: const EdgeInsets.fromLTRB(Space.md, 0, Space.md, Space.md),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: c.surface,
        surfaceTintColor: Colors.transparent,
        showDragHandle: true,
        dragHandleColor: c.inputBorder,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(Radii.xl))),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: c.surface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(Radii.md + 2),
          side: BorderSide(color: c.border),
        ),
        textStyle: text.bodyLarge?.copyWith(fontSize: 15),
      ),
      tooltipTheme: TooltipThemeData(
        decoration: BoxDecoration(color: c.navy, borderRadius: BorderRadius.circular(Radii.sm)),
        textStyle: text.bodySmall?.copyWith(color: c.onNavy),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(color: c.primaryInk),
      dividerTheme: DividerThemeData(color: c.border, space: 1, thickness: 1),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: c.primary,
        foregroundColor: c.onPrimary,
        // Flat, like every other surface — no heavy drop shadow.
        elevation: 0,
        focusElevation: 0,
        hoverElevation: 0,
        highlightElevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg)),
        extendedTextStyle: text.labelLarge,
      ),
    );
  }
}
