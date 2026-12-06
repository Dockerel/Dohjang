class UserModel {
  final String id;
  final String nickname;
  final String? avatarUrl;
  final UserStats? stats;

  const UserModel({
    required this.id,
    required this.nickname,
    this.avatarUrl,
    this.stats,
  });

  factory UserModel.fromJson(Map<String, dynamic> json) {
    return UserModel(
      id: json['id'] as String,
      nickname: json['nickname'] as String,
      avatarUrl: json['avatarUrl'] as String?,
      stats: json['stats'] != null
          ? UserStats.fromJson(json['stats'] as Map<String, dynamic>)
          : null,
    );
  }
}

class UserStats {
  final int groupCount;
  final int pinCount;
  final int mediaCount;

  const UserStats({
    required this.groupCount,
    required this.pinCount,
    required this.mediaCount,
  });

  factory UserStats.fromJson(Map<String, dynamic> json) {
    return UserStats(
      groupCount: (json['groupCount'] as num?)?.toInt() ?? 0,
      pinCount: (json['pinCount'] as num?)?.toInt() ?? 0,
      mediaCount: (json['mediaCount'] as num?)?.toInt() ?? 0,
    );
  }
}
