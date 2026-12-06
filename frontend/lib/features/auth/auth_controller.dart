import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../models/user_model.dart';
import 'auth_repository.dart';

class AuthState {
  final bool initialized;
  final bool loading;
  final UserModel? user;
  final String? error;
  final String? pendingInviteToken;

  const AuthState({
    this.initialized = false,
    this.loading = false,
    this.user,
    this.error,
    this.pendingInviteToken,
  });

  bool get isAuthenticated => user != null;

  AuthState copyWith({
    bool? initialized,
    bool? loading,
    UserModel? user,
    bool clearUser = false,
    String? error,
    bool clearError = false,
    String? pendingInviteToken,
    bool clearPendingInvite = false,
  }) {
    return AuthState(
      initialized: initialized ?? this.initialized,
      loading: loading ?? this.loading,
      user: clearUser ? null : (user ?? this.user),
      error: clearError ? null : (error ?? this.error),
      pendingInviteToken: clearPendingInvite
          ? null
          : (pendingInviteToken ?? this.pendingInviteToken),
    );
  }
}

final authControllerProvider =
    StateNotifierProvider<AuthController, AuthState>((ref) {
  return AuthController(ref.watch(authRepositoryProvider))..initialize();
});

class AuthController extends StateNotifier<AuthState> {
  final AuthRepository _repo;

  AuthController(this._repo) : super(const AuthState());

  Future<void> initialize() async {
    final user = await _repo.restoreSession();
    state = state.copyWith(initialized: true, user: user);
  }

  void setPendingInviteToken(String? token) {
    state = state.copyWith(
      pendingInviteToken: token,
      clearPendingInvite: token == null,
    );
  }

  Future<void> loginWithGoogle() => _runLogin(_repo.signInWithGoogle);
  Future<void> loginWithKakao() => _runLogin(_repo.signInWithKakao);
  Future<void> loginWithApple() => _runLogin(_repo.signInWithApple);

  Future<void> devLogin(String identifier, String nickname) => _runLogin(
        () => _repo.devLogin(identifier: identifier, nickname: nickname),
      );

  Future<void> logout() async {
    await _repo.logout();
    state = state.copyWith(clearUser: true, clearError: true);
  }

  Future<void> _runLogin(Future<UserModel> Function() action) async {
    state = state.copyWith(loading: true, clearError: true);
    try {
      final user = await action();
      state = state.copyWith(loading: false, user: user);
    } catch (e) {
      state = state.copyWith(
        loading: false,
        error: e.toString().replaceFirst('Exception: ', ''),
      );
    }
  }
}
