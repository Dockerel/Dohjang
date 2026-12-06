class GroupInviteModel {
  final String token;
  final String deepLink;
  final String webLink;
  final DateTime? expiresAt;

  const GroupInviteModel({
    required this.token,
    required this.deepLink,
    required this.webLink,
    this.expiresAt,
  });

  factory GroupInviteModel.fromJson(Map<String, dynamic> json) {
    return GroupInviteModel(
      token: json['token'] as String,
      deepLink: json['deepLink'] as String,
      webLink: json['webLink'] as String,
      expiresAt: json['expiresAt'] != null
          ? DateTime.tryParse(json['expiresAt'] as String)
          : null,
    );
  }
}

class TripGroupSummary {
  final String id;
  final String name;
  final String? description;
  final DateTime? startDate;
  final DateTime? endDate;
  final int memberCount;
  final int mediaCount;
  final int pinCount;

  const TripGroupSummary({
    required this.id,
    required this.name,
    this.description,
    this.startDate,
    this.endDate,
    required this.memberCount,
    required this.mediaCount,
    required this.pinCount,
  });

  factory TripGroupSummary.fromJson(Map<String, dynamic> json) {
    return TripGroupSummary(
      id: json['id'] as String,
      name: json['name'] as String,
      description: json['description'] as String?,
      startDate: json['startDate'] != null
          ? DateTime.tryParse(json['startDate'] as String)
          : null,
      endDate: json['endDate'] != null
          ? DateTime.tryParse(json['endDate'] as String)
          : null,
      memberCount: (json['memberCount'] as num?)?.toInt() ?? 0,
      mediaCount: (json['mediaCount'] as num?)?.toInt() ?? 0,
      pinCount: (json['pinCount'] as num?)?.toInt() ?? 0,
    );
  }
}

class MemberDirectoryModel {
  final String userId;
  final String nickname;
  final String? avatarUrl;
  final String role;
  final int mediaCount;

  const MemberDirectoryModel({
    required this.userId,
    required this.nickname,
    this.avatarUrl,
    required this.role,
    required this.mediaCount,
  });

  factory MemberDirectoryModel.fromJson(Map<String, dynamic> json) {
    return MemberDirectoryModel(
      userId: json['userId'] as String,
      nickname: json['nickname'] as String,
      avatarUrl: json['avatarUrl'] as String?,
      role: json['role'] as String? ?? 'MEMBER',
      mediaCount: (json['mediaCount'] as num?)?.toInt() ?? 0,
    );
  }
}

class TripGroupDetail {
  final String id;
  final String name;
  final String? description;
  final DateTime? startDate;
  final DateTime? endDate;
  final int totalMediaCount;
  final int totalPinCount;
  final GroupInviteModel? invite;
  final List<MemberDirectoryModel> memberDirectories;

  const TripGroupDetail({
    required this.id,
    required this.name,
    this.description,
    this.startDate,
    this.endDate,
    required this.totalMediaCount,
    required this.totalPinCount,
    this.invite,
    required this.memberDirectories,
  });

  factory TripGroupDetail.fromJson(Map<String, dynamic> json) {
    final dirs = (json['memberDirectories'] as List<dynamic>? ?? [])
        .map((e) => MemberDirectoryModel.fromJson(e as Map<String, dynamic>))
        .toList();

    return TripGroupDetail(
      id: json['id'] as String,
      name: json['name'] as String,
      description: json['description'] as String?,
      startDate: json['startDate'] != null
          ? DateTime.tryParse(json['startDate'] as String)
          : null,
      endDate: json['endDate'] != null
          ? DateTime.tryParse(json['endDate'] as String)
          : null,
      totalMediaCount: (json['totalMediaCount'] as num?)?.toInt() ?? 0,
      totalPinCount: (json['totalPinCount'] as num?)?.toInt() ?? 0,
      invite: json['invite'] != null
          ? GroupInviteModel.fromJson(json['invite'] as Map<String, dynamic>)
          : null,
      memberDirectories: dirs,
    );
  }
}
