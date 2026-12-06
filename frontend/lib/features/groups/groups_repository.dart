import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/network/api_client.dart';
import '../../models/group_model.dart';

final groupsRepositoryProvider = Provider<GroupsRepository>((ref) {
  return GroupsRepository(ref.watch(apiClientProvider));
});

final myGroupsProvider = FutureProvider<List<TripGroupSummary>>((ref) {
  return ref.watch(groupsRepositoryProvider).listMyGroups();
});

final groupDetailProvider =
    FutureProvider.family<TripGroupDetail, String>((ref, groupId) {
  return ref.watch(groupsRepositoryProvider).getGroupDetail(groupId);
});

class GroupsRepository {
  final ApiClient _api;

  GroupsRepository(this._api);

  Future<List<TripGroupSummary>> listMyGroups() async {
    final res = await _api.dio.get<List<dynamic>>('/groups');
    final raw = res.data ?? [];
    return raw
        .map((e) => TripGroupSummary.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<TripGroupDetail> getGroupDetail(String groupId) async {
    final res =
        await _api.dio.get<Map<String, dynamic>>('/groups/$groupId');
    return TripGroupDetail.fromJson(res.data!);
  }

  Future<Map<String, dynamic>> createGroup({
    required String name,
    String? description,
    DateTime? startDate,
    DateTime? endDate,
  }) async {
    final res = await _api.dio.post<Map<String, dynamic>>(
      '/groups',
      data: {
        'name': name,
        if (description != null && description.isNotEmpty)
          'description': description,
        if (startDate != null)
          'startDate': startDate.toIso8601String().split('T').first,
        if (endDate != null)
          'endDate': endDate.toIso8601String().split('T').first,
      },
    );
    return res.data!;
  }

  Future<GroupInviteModel> createInvite(String groupId) async {
    final res =
        await _api.dio.post<Map<String, dynamic>>('/groups/$groupId/invites');
    return GroupInviteModel.fromJson(res.data!);
  }

  Future<Map<String, dynamic>> previewInvite(String token) async {
    final res =
        await _api.dio.get<Map<String, dynamic>>('/invites/$token');
    return res.data!;
  }

  Future<String> joinByInvite(String token) async {
    final res =
        await _api.dio.post<Map<String, dynamic>>('/invites/$token/join');
    return res.data!['groupId'] as String;
  }
}
