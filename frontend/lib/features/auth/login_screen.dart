import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/config/env.dart';
import 'auth_controller.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _devNameController = TextEditingController(text: '여행자');

  @override
  void dispose() {
    _devNameController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);
    final controller = ref.read(authControllerProvider.notifier);

    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Spacer(),
              Container(
                width: 72,
                height: 72,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: const Color(0xFFD9483B),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: const Icon(
                  Icons.push_pin_rounded,
                  size: 38,
                  color: Colors.white,
                ),
              ),
              const SizedBox(height: 20),
              Text(
                '도장 · Dohjang',
                style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
              ),
              const SizedBox(height: 8),
              Text(
                '도착한 장소마다 핀을 찍고,\n여행 멤버와 사진·영상을 폴더별로 공유하세요.',
                style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                      color: Colors.grey.shade700,
                      height: 1.45,
                    ),
              ),
              const Spacer(),
              if (auth.error != null) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.red.shade50,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    auth.error!,
                    style: TextStyle(color: Colors.red.shade800),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              _SocialButton(
                label: '카카오로 시작하기',
                backgroundColor: const Color(0xFFFEE500),
                foregroundColor: const Color(0xFF191919),
                icon: Icons.chat_bubble_rounded,
                onPressed: auth.loading ? null : controller.loginWithKakao,
              ),
              const SizedBox(height: 10),
              _SocialButton(
                label: 'Google로 시작하기',
                backgroundColor: Colors.white,
                foregroundColor: Colors.black87,
                borderColor: Colors.grey.shade300,
                icon: Icons.g_mobiledata_rounded,
                onPressed: auth.loading ? null : controller.loginWithGoogle,
              ),
              const SizedBox(height: 10),
              _SocialButton(
                label: 'Apple로 시작하기',
                backgroundColor: Colors.black,
                foregroundColor: Colors.white,
                icon: Icons.apple,
                onPressed: auth.loading ? null : controller.loginWithApple,
              ),
              if (AppEnv.allowDevLogin) ...[
                const SizedBox(height: 20),
                const Divider(),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _devNameController,
                        decoration: const InputDecoration(
                          isDense: true,
                          labelText: '개발용 닉네임',
                          border: OutlineInputBorder(),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton.tonal(
                      onPressed: auth.loading
                          ? null
                          : () {
                              final nick = _devNameController.text.trim();
                              controller.devLogin(
                                'dev_${nick.isEmpty ? 'user' : nick}',
                                nick.isEmpty ? '여행자' : nick,
                              );
                            },
                      child: const Text('개발 로그인'),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _SocialButton extends StatelessWidget {
  final String label;
  final Color backgroundColor;
  final Color foregroundColor;
  final Color? borderColor;
  final IconData icon;
  final VoidCallback? onPressed;

  const _SocialButton({
    required this.label,
    required this.backgroundColor,
    required this.foregroundColor,
    required this.icon,
    this.borderColor,
    this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 50,
      child: ElevatedButton.icon(
        onPressed: onPressed,
        icon: Icon(icon, size: 22),
        label: Text(
          label,
          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
        ),
        style: ElevatedButton.styleFrom(
          elevation: 0,
          backgroundColor: backgroundColor,
          foregroundColor: foregroundColor,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
            side: borderColor != null
                ? BorderSide(color: borderColor!)
                : BorderSide.none,
          ),
        ),
      ),
    );
  }
}
