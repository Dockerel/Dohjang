import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'groups_repository.dart';

class InviteJoinScreen extends ConsumerStatefulWidget {
  final String token;

  const InviteJoinScreen({super.key, required this.token});

  @override
  ConsumerState<InviteJoinScreen> createState() => _InviteJoinScreenState();
}

class _InviteJoinScreenState extends ConsumerState<InviteJoinScreen> {
  bool _joining = false;

  Future<void> _join() async {
    setState(() => _joining = true);
    try {
      final groupId =
          await ref.read(groupsRepositoryProvider).joinByInvite(widget.token);
      ref.invalidate(myGroupsProvider);
      if (mounted) {
        context.go('/groups/$groupId');
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('그룹 참여 실패: $e')));
      }
    } finally {
      if (mounted) setState(() => _joining = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(groupsRepositoryProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('여행 그룹 초대')),
      body: FutureBuilder<Map<String, dynamic>>(
        future: repo.previewInvite(widget.token),
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError || !snapshot.hasData) {
            return const Center(child: Text('유효하지 않거나 만료된 초대 링크입니다.'));
          }

          final group = snapshot.data!['group'] as Map<String, dynamic>;
          return Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Icon(
                  Icons.card_travel_rounded,
                  size: 64,
                  color: Color(0xFFD9483B),
                ),
                const SizedBox(height: 16),
                Text(
                  group['name'] as String,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                ),
                const SizedBox(height: 8),
                Text(
                  '멤버 ${group['memberCount']}명 · 공유 사진 ${group['mediaCount']}개 · 공유 핀 ${group['pinCount']}개',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.grey.shade700),
                ),
                const SizedBox(height: 24),
                FilledButton(
                  onPressed: _joining ? null : _join,
                  child: Text(_joining ? '참여 중...' : '이 여행 그룹에 참여하기'),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
