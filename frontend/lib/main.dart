import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:kakao_flutter_sdk_user/kakao_flutter_sdk_user.dart';
import 'app.dart';
import 'core/config/env.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  if (AppEnv.kakaoNativeAppKey.isNotEmpty) {
    KakaoSdk.init(nativeAppKey: AppEnv.kakaoNativeAppKey);
  }
  runApp(const ProviderScope(child: DohjangApp()));
}
