enum MediaItemType { photo, video }

class MediaItemModel {
  final String id;
  final String uploaderId;
  final String? uploaderNickname;
  final String? groupId;
  final MediaItemType mediaType;
  final String mimeType;
  final int sizeBytes;
  final int? durationSec;
  final double? latitude;
  final double? longitude;
  final DateTime? takenAt;
  final DateTime createdAt;
  final String thumbnailUrl;
  final String originalUrl;

  const MediaItemModel({
    required this.id,
    required this.uploaderId,
    this.uploaderNickname,
    this.groupId,
    required this.mediaType,
    required this.mimeType,
    required this.sizeBytes,
    this.durationSec,
    this.latitude,
    this.longitude,
    this.takenAt,
    required this.createdAt,
    required this.thumbnailUrl,
    required this.originalUrl,
  });

  bool get isVideo => mediaType == MediaItemType.video;

  factory MediaItemModel.fromJson(Map<String, dynamic> json) {
    final uploader = json['uploader'] as Map<String, dynamic>?;
    return MediaItemModel(
      id: json['id'] as String,
      uploaderId: json['uploaderId'] as String,
      uploaderNickname: uploader?['nickname'] as String?,
      groupId: json['groupId'] as String?,
      mediaType: (json['mediaType'] as String) == 'VIDEO'
          ? MediaItemType.video
          : MediaItemType.photo,
      mimeType: json['mimeType'] as String,
      sizeBytes: (json['sizeBytes'] as num).toInt(),
      durationSec: (json['durationSec'] as num?)?.toInt(),
      latitude: (json['latitude'] as num?)?.toDouble(),
      longitude: (json['longitude'] as num?)?.toDouble(),
      takenAt: json['takenAt'] != null
          ? DateTime.tryParse(json['takenAt'] as String)
          : null,
      createdAt: DateTime.parse(json['createdAt'] as String),
      thumbnailUrl: json['thumbnailUrl'] as String,
      originalUrl: json['originalUrl'] as String,
    );
  }
}
