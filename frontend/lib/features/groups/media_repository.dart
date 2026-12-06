import 'dart:io';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:gal/gal.dart';
import 'package:path_provider/path_provider.dart';
import '../../core/network/api_client.dart';
import '../../models/media_model.dart';

final mediaRepositoryProvider = Provider<MediaRepository>((ref) {
  return MediaRepository(ref.watch(apiClientProvider));
});

class PendingPhotoUpload {
  final String filename;
  final Uint8List bytes;
  final String mimeType;
  final MediaItemType mediaType;
  final double? latitude;
  final double? longitude;
  final DateTime? takenAt;

  const PendingPhotoUpload({
    required this.filename,
    required this.bytes,
    required this.mimeType,
    this.mediaType = MediaItemType.photo,
    this.latitude,
    this.longitude,
    this.takenAt,
  });
}

class MediaRepository {
  final ApiClient _api;

  MediaRepository(this._api);

  Future<List<MediaItemModel>> listGroupMedia({
    required String groupId,
    String? uploaderId,
    MediaItemType? mediaType,
  }) async {
    final res = await _api.dio.get<Map<String, dynamic>>(
      '/groups/$groupId/media',
      queryParameters: {
        if (uploaderId != null) 'uploaderId': uploaderId,
        if (mediaType != null)
          'mediaType': mediaType == MediaItemType.video ? 'VIDEO' : 'PHOTO',
      },
    );
    final raw = res.data?['items'] as List<dynamic>? ?? [];
    return raw
        .map((e) => MediaItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<MediaItemModel>> uploadPhotos({
    String? groupId,
    required List<PendingPhotoUpload> files,
  }) async {
    final presignRes = await _api.dio.post<Map<String, dynamic>>(
      '/media/presign',
      data: {
        if (groupId != null) 'groupId': groupId,
        'files': files
            .map(
              (f) => {
                'filename': f.filename,
                'mimeType': f.mimeType,
                'sizeBytes': f.bytes.length,
              },
            )
            .toList(),
      },
    );

    final uploads = presignRes.data!['uploads'] as List<dynamic>;
    final completeItems = <Map<String, dynamic>>[];

    for (var i = 0; i < files.length; i++) {
      final file = files[i];
      final target = uploads[i] as Map<String, dynamic>;
      await _api.uploadBytesToPresignedUrl(
        presignedUrl: target['uploadUrl'] as String,
        bytes: file.bytes,
        contentType: file.mimeType,
      );
      completeItems.add({
        'originalKey': target['originalKey'],
        'mediaType': file.mediaType == MediaItemType.video ? 'VIDEO' : 'PHOTO',
        'mimeType': file.mimeType,
        'sizeBytes': file.bytes.length,
        if (file.latitude != null) 'latitude': file.latitude,
        if (file.longitude != null) 'longitude': file.longitude,
        if (file.takenAt != null) 'takenAt': file.takenAt!.toIso8601String(),
      });
    }

    final completeRes = await _api.dio.post<Map<String, dynamic>>(
      '/media/complete',
      data: {
        if (groupId != null) 'groupId': groupId,
        'items': completeItems,
      },
    );

    final created = completeRes.data?['items'] as List<dynamic>? ?? [];
    return created
        .map((e) => MediaItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<int> saveOriginalsToGallery({
    required String groupId,
    required List<String> mediaIds,
  }) async {
    final res = await _api.dio.post<Map<String, dynamic>>(
      '/groups/$groupId/media/download-urls',
      data: {'mediaIds': mediaIds},
    );
    final downloads = res.data?['downloads'] as List<dynamic>? ?? [];
    final tempDir = await getTemporaryDirectory();
    final downloadDio = Dio();

    var saved = 0;
    for (final entry in downloads) {
      final map = entry as Map<String, dynamic>;
      final url = map['downloadUrl'] as String;
      final isVideo = (map['mediaType'] as String) == 'VIDEO';
      final ext = isVideo ? 'mp4' : 'jpg';
      final tempFile = File('${tempDir.path}/dohjang_${map['mediaId']}.$ext');
      await downloadDio.download(url, tempFile.path);
      if (isVideo) {
        await Gal.putVideo(tempFile.path);
      } else {
        await Gal.putImage(tempFile.path);
      }
      if (await tempFile.exists()) {
        await tempFile.delete();
      }
      saved++;
    }
    return saved;
  }
}
