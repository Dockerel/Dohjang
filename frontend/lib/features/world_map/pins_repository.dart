import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/network/api_client.dart';
import '../../models/pin_model.dart';

final pinsRepositoryProvider = Provider<PinsRepository>((ref) {
  return PinsRepository(ref.watch(apiClientProvider));
});

class PinsRepository {
  final ApiClient _api;

  PinsRepository(this._api);

  Future<List<PinSummaryModel>> listPins({
    String scope = 'ALL',
    String? groupId,
  }) async {
    final res = await _api.dio.get<Map<String, dynamic>>(
      '/pins',
      queryParameters: {
        'scope': scope,
        if (groupId != null) 'groupId': groupId,
      },
    );
    final raw = res.data?['items'] as List<dynamic>? ?? [];
    return raw
        .map((e) => PinSummaryModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<PinDetailModel> getPinDetail(String pinId) async {
    final res = await _api.dio.get<Map<String, dynamic>>('/pins/$pinId');
    return PinDetailModel.fromJson(res.data!);
  }

  Future<PinDetailModel> createPin({
    required double latitude,
    required double longitude,
    required String description,
    required List<String> mediaIds,
    String? groupId,
    DateTime? visitedAt,
  }) async {
    final validationError = validatePinPhotoCount(mediaIds.length);
    if (validationError != null) {
      throw ArgumentError(validationError);
    }

    final res = await _api.dio.post<Map<String, dynamic>>(
      '/pins',
      data: {
        'latitude': latitude,
        'longitude': longitude,
        'description': description,
        'mediaIds': mediaIds,
        if (groupId != null) 'groupId': groupId,
        if (visitedAt != null) 'visitedAt': visitedAt.toIso8601String(),
      },
    );
    return PinDetailModel.fromJson(res.data!);
  }

  Future<void> deletePin(String pinId) async {
    await _api.dio.delete<void>('/pins/$pinId');
  }
}
