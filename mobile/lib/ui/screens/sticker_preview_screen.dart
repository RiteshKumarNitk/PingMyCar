import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:printing/printing.dart';
import 'package:share_plus/share_plus.dart';
import '../../config.dart';
import '../../core/api_error.dart';
import '../../providers.dart';
import '../components/components.dart';
import '../stickers/sticker_designs.dart';
import '../stickers/sticker_print_pdf.dart';

/// A4 print preview.
///
/// With a [design] (Print in the sticker designer) the sheet holds only that
/// sticker at its real size, built on the device from the same vector
/// painter as the preview (600 dpi). Without one it shows the backend's
/// vector A4 sheet. Either way the app previews, prints and shares the PDF.
class StickerPreviewScreen extends ConsumerStatefulWidget {
  const StickerPreviewScreen({super.key, required this.vehicleId, this.design});

  final String vehicleId;

  /// Print only this design.
  final StickerVariant? design;

  @override
  ConsumerState<StickerPreviewScreen> createState() => _StickerPreviewScreenState();
}

class _StickerPreviewScreenState extends ConsumerState<StickerPreviewScreen> {
  bool _sharing = false;
  Future<Uint8List>? _pdf;

  String get _fileName =>
      widget.design == null ? 'ownerping-sticker-a4.pdf' : 'ownerping-sticker-${widget.design!.name}-a4.pdf';

  /// Built once per screen: PdfPreview and Share reuse the same bytes.
  Future<Uint8List> _fetchPdf() => _pdf ??= _buildPdf();

  Future<Uint8List> _buildPdf() async {
    final fontFamily = Theme.of(context).textTheme.bodyMedium?.fontFamily;
    try {
      final repo = ref.read(vehicleRepositoryProvider);
      final vehicle = await repo.get(widget.vehicleId);
      final design = widget.design;
      if (design != null) {
        final png = await renderStickerPng(
          variant: design,
          publicUrl: '${AppConfig.apiBaseUrl}/v/${vehicle.publicToken}',
          vehicleType: vehicle.type,
          fontFamily: fontFamily,
          dpi: 600,
        );
        return await buildSingleStickerPdf(variant: design, stickerPng: Uint8List.fromList(png), vehicleName: vehicle.name);
      }
      final file = await repo.downloadStickerPdf(vehicle.id, vehicle.publicToken);
      return await file.readAsBytes();
    } on ApiException catch (e) {
      _pdf = null; // let a retry fetch again
      throw Exception(e.message);
    }
  }

  Future<void> _share() async {
    if (_sharing) return;
    setState(() => _sharing = true);
    try {
      final bytes = await _fetchPdf();
      final dir = await getTemporaryDirectory();
      final path = '${dir.path}/$_fileName';
      await File(path).writeAsBytes(bytes, flush: true);
      await Share.shareXFiles([XFile(path)]);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => _sharing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.design == null ? 'Print stickers' : 'Print ${kStickerSpecs[widget.design]!.label.toLowerCase()}'),
        actions: [
          _sharing
              ? const Padding(
                  padding: EdgeInsets.all(14),
                  child: SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)),
                )
              : IconButton(tooltip: 'Share PDF', icon: const Icon(Icons.ios_share_outlined), onPressed: _share),
          const SizedBox(width: Space.xs),
        ],
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            margin: EdgeInsets.fromLTRB(Layout.side(context), 0, Layout.side(context), Space.sm),
            padding: const EdgeInsets.all(Space.sm),
            decoration: BoxDecoration(color: c.primarySoft, borderRadius: BorderRadius.circular(Radii.md)),
            child: Row(
              children: [
                Icon(Icons.straighten_outlined, size: 18, color: c.primaryInk),
                const SizedBox(width: Space.xs),
                Expanded(
                  child: Text(
                    widget.design == null
                        ? 'Print at 100% / Actual size on A4, then cut along the crop marks.'
                        : 'Only this sticker prints, at ${kStickerSpecs[widget.design]!.sizeLabel}. Print at 100% / Actual size on A4, then cut along the crop marks.',
                    style: t.bodySmall?.copyWith(color: c.ink),
                  ),
                ),
              ],
            ),
          ),
          // PdfPreview renders the PDF and offers system print. The sheet
          // already carries crop marks and instructions.
          Expanded(
            child: PdfPreview(
              canChangePageFormat: false,
              canChangeOrientation: false,
              canDebug: false,
              build: (format) => _fetchPdf(),
              pdfFileName: _fileName,
              loadingWidget: const Center(child: CircularProgressIndicator()),
              onError: (context, error) => ErrorState(
                error: ApiException(ApiErrorKind.unknown, error.toString().replaceFirst('Exception: ', '')),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
