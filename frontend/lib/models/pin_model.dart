const int kMaxPinPhotos = 5;

class PinSummaryModel {
  final String id;
  final double latitude;
  final double longitude;
  final String description;
  final int photoCount;
  final String? coverThumbnailUrl;
  final String authorId;
  final String authorNickname;
  final String? groupId;
  final String? groupName;
  final DateTime createdAt;

  const PinSummaryModel({
    required this.id,
    required this.latitude,
    required this.longitude,
    required this.description,
    required this.photoCount,
    this.coverThumbnailUrl,
    required this.authorId,
    required this.authorNickname,
    this.groupId,
    this.groupName,
    required this.createdAt,
  });

  factory PinSummaryModel.fromJson(Map<String, dynamic> json) {
    final author = json['author'] as Map<String, dynamic>;
    final group = json['group'] as Map<String, dynamic>?;
    return PinSummaryModel(
      id: json['id'] as String,
      latitude: (json['latitude'] as num).toDouble(),
      longitude: (json['longitude'] as num).toDouble(),
      description: json['description'] as String,
      photoCount: (json['photoCount'] as num).toInt(),
      coverThumbnailUrl: json['coverThumbnailUrl'] as String?,
      authorId: author['id'] as String,
      authorNickname: author['nickname'] as String,
      groupId: group?['id'] as String?,
      groupName: group?['name'] as String?,
      createdAt: DateTime.parse(json['createdAt'] as String),
    );
  }
}

class PinPhotoModel {
  final String mediaId;
  final int sortOrder;
  final String thumbnailUrl;
  final String originalUrl;

  const PinPhotoModel({
    required this.mediaId,
    required this.sortOrder,
    required this.thumbnailUrl,
    required this.originalUrl,
  });

  factory PinPhotoModel.fromJson(Map<String, dynamic> json) {
    return PinPhotoModel(
      mediaId: json['mediaId'] as String,
      sortOrder: (json['sortOrder'] as num).toInt(),
      thumbnailUrl: json['thumbnailUrl'] as String,
      originalUrl: json['originalUrl'] as String,
    );
  }
}

class PinDetailModel {
  final String id;
  final double latitude;
  final double longitude;
  final String description;
  final String authorId;
  final String authorNickname;
  final String? groupId;
  final String? groupName;
  final List<PinPhotoModel> photos;
  final DateTime createdAt;

  const PinDetailModel({
    required this.id,
    required this.latitude,
    required this.longitude,
    required this.description,
    required this.authorId,
    required this.authorNickname,
    this.groupId,
    this.groupName,
    required this.photos,
    required this.createdAt,
  });

  factory PinDetailModel.fromJson(Map<String, dynamic> json) {
    final author = json['author'] as Map<String, dynamic>;
    final group = json['group'] as Map<String, dynamic>?;
    final rawPhotos = (json['photos'] as List<dynamic>? ?? [])
        .map((e) => PinPhotoModel.fromJson(e as Map<String, dynamic>))
        .toList();

    return PinDetailModel(
      id: json['id'] as String,
      latitude: (json['latitude'] as num).toDouble(),
      longitude: (json['longitude'] as num).toDouble(),
      description: json['description'] as String,
      authorId: author['id'] as String,
      authorNickname: author['nickname'] as String,
      groupId: group?['id'] as String?,
      groupName: group?['name'] as String?,
      photos: rawPhotos,
      createdAt: DateTime.parse(json['createdAt'] as String),
    );
  }
}

/// Pure validator enforcing the 1..5 photo constraint for a Dohjang pin.
String? validatePinPhotoCount(int count) {
  if (count < 1) {
    return '핀에는 최소 1장의 사진이 필요합니다.';
  }
  if (count > kMaxPinPhotos) {
    return '핀에는 최대 $kMaxPinPhotos장까지만 등록할 수 있습니다.';
  }
  return null;
}
