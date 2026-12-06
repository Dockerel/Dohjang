import 'package:dohjang/features/groups/group_detail_screen.dart';
import 'package:dohjang/features/groups/groups_repository.dart';
import 'package:dohjang/models/group_model.dart';
import 'package:dohjang/models/media_model.dart';
import 'package:dohjang/models/pin_model.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets(
    'GroupDetailScreen defaults to Photo Folder (no map) and splits Shared Pins into second tab',
    (tester) async {
      const groupId = 'group-1';
      final fakeDetail = TripGroupDetail(
        id: groupId,
        name: '도쿄 가을 여행',
        totalMediaCount: 2,
        totalPinCount: 1,
        memberDirectories: const [
          MemberDirectoryModel(
            userId: 'u1',
            nickname: '민수',
            role: 'OWNER',
            mediaCount: 1,
          ),
          MemberDirectoryModel(
            userId: 'u2',
            nickname: '지영',
            role: 'MEMBER',
            mediaCount: 1,
          ),
        ],
      );

      final fakeMedia = [
        MediaItemModel(
          id: 'm1',
          uploaderId: 'u1',
          uploaderNickname: '민수',
          groupId: groupId,
          mediaType: MediaItemType.photo,
          mimeType: 'image/jpeg',
          sizeBytes: 1024,
          latitude: 35.6595,
          longitude: 139.7004,
          createdAt: DateTime(2026, 10, 2),
          thumbnailUrl: 'https://example.com/t1.jpg',
          originalUrl: 'https://example.com/o1.jpg',
        ),
      ];

      final fakePins = [
        PinSummaryModel(
          id: 'p1',
          latitude: 35.6595,
          longitude: 139.7004,
          description: '시부야 스카이',
          photoCount: 3,
          authorId: 'u1',
          authorNickname: '민수',
          groupId: groupId,
          groupName: '도쿄 가을 여행',
          createdAt: DateTime(2026, 10, 2),
        ),
      ];

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            groupDetailProvider(groupId)
                .overrideWith((ref) async => fakeDetail),
            groupMediaProvider(
              (groupId: groupId, uploaderId: null, mediaType: null),
            ).overrideWith((ref) async => fakeMedia),
            groupMediaProvider(
              (groupId: groupId, uploaderId: 'u1', mediaType: null),
            ).overrideWith((ref) async => fakeMedia),
            groupSharedPinsProvider(groupId)
                .overrideWith((ref) async => fakePins),
          ],
          child: const MaterialApp(
            home: GroupDetailScreen(groupId: groupId),
          ),
        ),
      );

      await tester.pumpAndSettle();

      // Default tab is '사진 폴더' (member directories visible, NO FlutterMap shown)
      expect(find.text('사진 폴더 (2)'), findsOneWidget);
      expect(find.text('공유 핀 (1)'), findsOneWidget);
      expect(find.text('민수 (1)'), findsOneWidget);
      expect(find.text('지영 (1)'), findsOneWidget);
      expect(find.byType(FlutterMap), findsNothing);

      // Filter by member directory
      await tester.tap(find.text('민수 (1)'));
      await tester.pumpAndSettle();
      expect(find.byType(FlutterMap), findsNothing);

      // Switch to second tab '공유 핀' -> group world map appears
      await tester.tap(find.text('공유 핀 (1)'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.byType(FlutterMap), findsOneWidget);
    },
  );
}
