import 'dart:async';
import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/login_screen.dart';
import 'features/groups/group_detail_screen.dart';
import 'features/groups/groups_list_screen.dart';
import 'features/groups/invite_join_screen.dart';
import 'features/profile/profile_screen.dart';
import 'features/world_map/world_map_screen.dart';

class DohjangApp extends ConsumerStatefulWidget {
  const DohjangApp({super.key});

  @override
  ConsumerState<DohjangApp> createState() => _DohjangAppState();
}

class _DohjangAppState extends ConsumerState<DohjangApp> {
  final _appLinks = AppLinks();
  StreamSubscription<Uri>? _linkSub;

  @override
  void initState() {
    super.initState();
    _initDeepLinks();
  }

  Future<void> _initDeepLinks() async {
    try {
      final initialUri = await _appLinks.getInitialLink();
      if (initialUri != null) _handleUri(initialUri);
      _linkSub = _appLinks.uriLinkStream.listen(_handleUri);
    } catch (_) {}
  }

  void _handleUri(Uri uri) {
    if (uri.scheme == 'dohjang' && uri.host == 'invite') {
      final token = uri.pathSegments.isNotEmpty ? uri.pathSegments.first : null;
      if (token != null && token.isNotEmpty) {
        ref
            .read(authControllerProvider.notifier)
            .setPendingInviteToken(token);
      }
    }
  }

  @override
  void dispose() {
    _linkSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);

    final router = GoRouter(
      initialLocation: '/map',
      redirect: (context, state) {
        if (!auth.initialized) return null;
        final isLogin = state.matchedLocation == '/login';
        if (!auth.isAuthenticated && !isLogin) {
          if (state.matchedLocation.startsWith('/invite/')) {
            final token = state.pathParameters['token'];
            if (token != null) {
              ref
                  .read(authControllerProvider.notifier)
                  .setPendingInviteToken(token);
            }
          }
          return '/login';
        }
        if (auth.isAuthenticated && isLogin) {
          final pending = auth.pendingInviteToken;
          if (pending != null) {
            ref
                .read(authControllerProvider.notifier)
                .setPendingInviteToken(null);
            return '/invite/$pending';
          }
          return '/map';
        }
        return null;
      },
      routes: [
        GoRoute(
          path: '/login',
          builder: (_, __) => const LoginScreen(),
        ),
        GoRoute(
          path: '/invite/:token',
          builder: (_, state) =>
              InviteJoinScreen(token: state.pathParameters['token']!),
        ),
        GoRoute(
          path: '/groups/:groupId',
          builder: (_, state) =>
              GroupDetailScreen(groupId: state.pathParameters['groupId']!),
        ),
        StatefulShellRoute.indexedStack(
          builder: (_, __, navigationShell) =>
              _MainShell(navigationShell: navigationShell),
          branches: [
            StatefulShellBranch(
              routes: [
                GoRoute(
                  path: '/map',
                  builder: (_, __) => const WorldMapScreen(),
                ),
              ],
            ),
            StatefulShellBranch(
              routes: [
                GoRoute(
                  path: '/groups',
                  builder: (_, __) => const GroupsListScreen(),
                ),
              ],
            ),
            StatefulShellBranch(
              routes: [
                GoRoute(
                  path: '/profile',
                  builder: (_, __) => const ProfileScreen(),
                ),
              ],
            ),
          ],
        ),
      ],
    );

    return MaterialApp.router(
      title: '도장 · Dohjang',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: const Color(0xFFD9483B),
      ),
      routerConfig: router,
    );
  }
}

class _MainShell extends StatelessWidget {
  final StatefulNavigationShell navigationShell;

  const _MainShell({required this.navigationShell});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: navigationShell.currentIndex,
        onDestinationSelected: (idx) => navigationShell.goBranch(
          idx,
          initialLocation: idx == navigationShell.currentIndex,
        ),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.public_outlined),
            selectedIcon: Icon(Icons.public_rounded),
            label: '세계지도',
          ),
          NavigationDestination(
            icon: Icon(Icons.folder_shared_outlined),
            selectedIcon: Icon(Icons.folder_shared_rounded),
            label: '여행 그룹',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            selectedIcon: Icon(Icons.person_rounded),
            label: '내 정보',
          ),
        ],
      ),
    );
  }
}
