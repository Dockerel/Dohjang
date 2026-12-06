import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:kakao_flutter_sdk_user/kakao_flutter_sdk_user.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';
import '../../core/network/api_client.dart';
import '../../core/storage/token_store.dart';
import '../../models/user_model.dart';

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(
    apiClient: ref.watch(apiClientProvider),
    tokenStore: ref.watch(tokenStoreProvider),
  );
});

class AuthRepository {
  final ApiClient apiClient;
  final TokenStore tokenStore;

  AuthRepository({
    required this.apiClient,
    required this.tokenStore,
  });

  Future<UserModel?> restoreSession() async {
    final token = await tokenStore.getAccessToken();
    if (token == null || token.isEmpty) return null;
    try {
      final res = await apiClient.dio.get<Map<String, dynamic>>('/users/me');
      if (res.data == null) return null;
      return UserModel.fromJson(res.data!);
    } catch (_) {
      return null;
    }
  }

  Future<UserModel> signInWithGoogle() async {
    final googleSignIn = GoogleSignIn(scopes: ['email', 'profile']);
    final account = await googleSignIn.signIn();
    if (account == null) {
      throw Exception('Google 로그인이 취소되었습니다.');
    }
    final auth = await account.authentication;
    final idToken = auth.idToken;
    if (idToken == null) {
      throw Exception('Google ID 토큰을 가져오지 못했습니다.');
    }
    return _exchangeSocialToken('/auth/social/google', idToken);
  }

  Future<UserModel> signInWithKakao() async {
    OAuthToken token;
    if (await isKakaoTalkInstalled()) {
      token = await UserApi.instance.loginWithKakaoTalk();
    } else {
      token = await UserApi.instance.loginWithKakaoAccount();
    }
    return _exchangeSocialToken('/auth/social/kakao', token.accessToken);
  }

  Future<UserModel> signInWithApple() async {
    final credential = await SignInWithApple.getAppleIDCredential(
      scopes: [
        AppleIDAuthorizationScopes.email,
        AppleIDAuthorizationScopes.fullName,
      ],
    );
    final identityToken = credential.identityToken;
    if (identityToken == null) {
      throw Exception('Apple 인증 토큰을 가져오지 못했습니다.');
    }
    final fullName = [credential.familyName, credential.givenName]
        .whereType<String>()
        .where((s) => s.isNotEmpty)
        .join();
    return _exchangeSocialToken(
      '/auth/social/apple',
      identityToken,
      nickname: fullName.isNotEmpty ? fullName : null,
    );
  }

  Future<UserModel> devLogin({
    required String identifier,
    required String nickname,
  }) async {
    final res = await apiClient.dio.post<Map<String, dynamic>>(
      '/auth/dev-login',
      data: {'identifier': identifier, 'nickname': nickname},
    );
    return _persistAuthResponse(res.data!);
  }

  Future<void> logout() async {
    final refreshToken = await tokenStore.getRefreshToken();
    if (refreshToken != null && refreshToken.isNotEmpty) {
      try {
        await apiClient.dio.post<void>(
          '/auth/logout',
          data: {'refreshToken': refreshToken},
        );
      } catch (_) {}
    }
    await tokenStore.clear();
  }

  Future<UserModel> _exchangeSocialToken(
    String path,
    String token, {
    String? nickname,
  }) async {
    final res = await apiClient.dio.post<Map<String, dynamic>>(
      path,
      data: {
        'token': token,
        if (nickname != null) 'nickname': nickname,
      },
    );
    return _persistAuthResponse(res.data!);
  }

  Future<UserModel> _persistAuthResponse(Map<String, dynamic> data) async {
    await tokenStore.saveTokens(
      accessToken: data['accessToken'] as String,
      refreshToken: data['refreshToken'] as String,
    );
    return UserModel.fromJson(data['user'] as Map<String, dynamic>);
  }
}
