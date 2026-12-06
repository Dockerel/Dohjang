import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../config/env.dart';
import '../storage/token_store.dart';

final tokenStoreProvider = Provider<TokenStore>((ref) => SecureTokenStore());

final apiClientProvider = Provider<ApiClient>((ref) {
  final store = ref.watch(tokenStoreProvider);
  return ApiClient(baseUrl: AppEnv.apiBaseUrl, tokenStore: store);
});

class ApiClient {
  final Dio dio;
  final TokenStore tokenStore;

  ApiClient({
    required String baseUrl,
    required this.tokenStore,
  }) : dio = Dio(
          BaseOptions(
            baseUrl: baseUrl,
            connectTimeout: const Duration(seconds: 15),
            receiveTimeout: const Duration(seconds: 30),
            headers: {'Content-Type': 'application/json'},
          ),
        ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await tokenStore.getAccessToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          if (err.response?.statusCode == 401 &&
              err.requestOptions.extra['_retried'] != true &&
              !err.requestOptions.path.startsWith('/auth/')) {
            final refreshed = await _tryRefresh();
            if (refreshed) {
              final opts = err.requestOptions;
              opts.extra['_retried'] = true;
              final newToken = await tokenStore.getAccessToken();
              opts.headers['Authorization'] = 'Bearer $newToken';
              try {
                final retryResp = await dio.fetch(opts);
                return handler.resolve(retryResp);
              } catch (retryErr) {
                return handler.next(err);
              }
            }
          }
          handler.next(err);
        },
      ),
    );
  }

  Future<bool> _tryRefresh() async {
    final refreshToken = await tokenStore.getRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) return false;
    try {
      final freshDio = Dio(BaseOptions(baseUrl: dio.options.baseUrl));
      final res = await freshDio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );
      final data = res.data;
      if (data == null) return false;
      await tokenStore.saveTokens(
        accessToken: data['accessToken'] as String,
        refreshToken: data['refreshToken'] as String,
      );
      return true;
    } catch (_) {
      await tokenStore.clear();
      return false;
    }
  }

  Future<void> uploadBytesToPresignedUrl({
    required String presignedUrl,
    required Uint8List bytes,
    required String contentType,
    ProgressCallback? onSendProgress,
  }) async {
    final uploadDio = Dio();
    await uploadDio.put<void>(
      presignedUrl,
      data: Stream.fromIterable([bytes]),
      options: Options(
        headers: {
          'Content-Type': contentType,
          'Content-Length': bytes.length,
        },
      ),
      onSendProgress: onSendProgress,
    );
  }
}
